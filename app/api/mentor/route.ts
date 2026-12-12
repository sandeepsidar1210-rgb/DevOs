import { after } from "next/server";
import { askClaude, isMentorConfigured, MentorError } from "@/features/mentor/data/claude";
import { getConversation } from "@/features/mentor/data/queries";
import { getMentorSummary } from "@/features/mentor/data/summary";
import { recordUsage, reserveRequest } from "@/features/mentor/data/usage";
import { CHAT_PROMPT, chatSchema, conversationTitle, MAX_CONVERSATIONS, recentHistory, type ChatEvent } from "@/features/mentor/lib/mentor";
import { getCurrentUser } from "@/lib/server/current-user";
import { getDb } from "@/lib/server/db";
import { reportError } from "@/lib/server/monitoring";
import { consumeRateLimit } from "@/lib/server/rate-limit";
import { rateLimitedMessage } from "@/lib/security/rate-limit-rules";

const refuse = (status: number, message: string) => Response.json({ message }, { status });

/** Only this site's own pages may post here (the cookie alone isn't proof of that). */
function sameOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  return origin !== null && URL.canParse(origin) && new URL(origin).host === request.headers.get("host");
}

/**
 * One chat message in, the mentor's answer streamed out (one JSON event per
 * line, see `ChatEvent`). proxy.ts lets POSTs through, so the session is
 * checked here.
 */
export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return refuse(401, "Sign in again to continue.");
  if (!sameOrigin(request) || !request.headers.get("content-type")?.startsWith("application/json")) return refuse(403, "The request was refused.");
  const parsed = chatSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return refuse(400, parsed.error.issues[0]?.message ?? "The request was invalid.");
  if (!isMentorConfigured()) return refuse(503, "The mentor isn't set up yet.");
  const limit = await consumeRateLimit("mentor", user.id);
  if (!limit.allowed) {
    return Response.json({ message: rateLimitedMessage(limit.retryAfter) }, { status: 429, headers: { "retry-after": String(limit.retryAfter) } });
  }

  const userId = user.id;
  const { conversationId, message } = parsed.data;
  const db = getDb();
  let id = conversationId;
  let history: Awaited<ReturnType<typeof getConversation>> = null;
  if (id) {
    history = await getConversation(userId, id);
    if (!history) return refuse(404, "That conversation no longer exists.");
  } else if ((await db.mentorConversation.count({ where: { userId } })) >= MAX_CONVERSATIONS) {
    return refuse(409, `You have ${MAX_CONVERSATIONS} conversations. Delete one to start another.`);
  }

  const summary = await getMentorSummary(userId);
  const reserved = await reserveRequest(userId);
  if (!reserved) return refuse(429, "You've reached today's AI limit. It resets at midnight UTC.");

  if (id) {
    await db.mentorConversation.update({ where: { id }, data: { updatedAt: new Date(), messages: { create: { role: "USER", content: message } } } });
  } else {
    id = (await db.mentorConversation.create({ data: { userId, title: conversationTitle(message), messages: { create: { role: "USER", content: message } } } })).id;
  }
  const conversation = id;
  const messages = recentHistory([...(history?.messages ?? []), { role: "user", content: message }]);

  const abort = new AbortController();
  request.signal.addEventListener("abort", () => abort.abort());
  const encoder = new TextEncoder();
  let finish = () => {};
  const finished = new Promise<void>((resolve) => (finish = resolve));

  const body = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (event: ChatEvent) => {
        if (!abort.signal.aborted) controller.enqueue(encoder.encode(`${JSON.stringify(event)}\n`));
      };
      let answer = "";
      try {
        send({ type: "start", conversationId: conversation });
        await askClaude(
          {
            system: `${CHAT_PROMPT}\n\nSummary of the user's DevOS data:\n${summary}`,
            messages,
            effort: "low",
            signal: abort.signal,
            onText: (text) => {
              answer += text;
              send({ type: "text", text });
            },
          },
          (usage) => recordUsage(userId, reserved.date, usage),
        );
        send({ type: "done" });
      } catch (error) {
        if (!(error instanceof MentorError) && !abort.signal.aborted) await reportError(error, { source: "route:/api/mentor", method: "POST", path: "/api/mentor" });
        send({ type: "error", message: error instanceof MentorError ? error.userMessage : "The mentor stopped unexpectedly. Try again." });
      } finally {
        // Keep whatever was answered, unless the conversation was deleted meanwhile.
        if (answer.trim()) {
          await db.mentorMessage
            .create({ data: { role: "ASSISTANT", content: answer, conversation: { connect: { id: conversation } } } })
            .catch((error) => reportError(error, { source: "route:/api/mentor:save-answer" }));
        }
        if (!abort.signal.aborted) controller.close();
        finish();
      }
    },
    cancel: () => abort.abort(),
  });

  after(() => finished); // keep running long enough to save a cut-off answer
  return new Response(body, { headers: { "content-type": "application/x-ndjson; charset=utf-8", "cache-control": "private, no-store", "x-content-type-options": "nosniff" } });
}
