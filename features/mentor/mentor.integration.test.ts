/** AI mentor against the TEST database. Claude itself is faked; no request leaves the machine. */
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { getDb } from "@/lib/server/db";
import { clearRateLimits, createTestUser, deleteTestUsers, resolveTestDatabaseUrl, useTestDatabase } from "@/lib/testing/test-database";
import { POST } from "@/app/api/mentor/route";
import { deleteConversationAction, generateInsightAction } from "./actions";
import { getConversation, getConversations } from "./data/queries";
import { getMentorSummary } from "./data/summary";
import { getRemainingRequests, reserveRequest } from "./data/usage";
import { RATE_RULES } from "@/lib/security/rate-limit-rules";
import { DAILY_OUTPUT_TOKENS, DAILY_REQUESTS, parseEvents } from "./lib/mentor";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ refresh: vi.fn() }));
vi.mock("next/server", () => ({ after: (work: () => unknown) => void work() }));
const session = vi.hoisted(() => ({ userId: "" }));
vi.mock("@/lib/server/current-user", () => ({
  getCurrentUserId: async () => session.userId,
  getCurrentUser: async () => (session.userId ? { id: session.userId } : null),
}));
const claude = vi.hoisted(() => ({ calls: [] as Record<string, unknown>[], texts: ["Hello ", "there"], stop: "end_turn", fail: false }));
vi.mock("@anthropic-ai/sdk", () => {
  class APIError extends Error {
    status = 500;
  }
  class Other extends APIError {}
  class FakeAnthropic {
    static APIError = APIError;
    static AuthenticationError = Other;
    static PermissionDeniedError = Other;
    static RateLimitError = class extends APIError {};
    static NotFoundError = class extends APIError {};
    static BadRequestError = class extends APIError {};
    beta = {
      messages: {
        stream: (params: Record<string, unknown>) => {
          claude.calls.push(params);
          return (async function* () {
            yield { type: "message_start", message: { usage: { input_tokens: 100 } } };
            for (const text of claude.texts) yield { type: "content_block_delta", delta: { type: "text_delta", text } };
            if (claude.fail) throw new FakeAnthropic.RateLimitError("secret detail");
            yield { type: "message_delta", delta: { stop_reason: claude.stop }, usage: { output_tokens: 40 } };
          })();
        },
      },
    };
  }
  return { default: FakeAnthropic };
});
vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });

const testUrl = resolveTestDatabaseUrl();
const SCOPE = "mentor";

describe.skipIf(!testUrl)("AI mentor (integration, test database)", () => {
  let restoreEnv: () => void;
  let alice: string;
  let bob: string;
  const as = (id: string) => (session.userId = id);
  const usage = () => getDb().mentorUsage.findFirst({ where: { userId: alice } });

  const post = (body: unknown, headers: Record<string, string> = {}) =>
    POST(
      new Request("http://localhost:3000/api/mentor", {
        method: "POST",
        headers: { host: "localhost:3000", origin: "http://localhost:3000", "content-type": "application/json", ...headers },
        body: JSON.stringify(body),
      }),
    );
  const ask = async (message: string, conversationId: string | null = null) => {
    const response = await post({ conversationId, message });
    expect(response.status).toBe(200);
    const { events } = parseEvents(await response.text());
    return { events, id: events[0].type === "start" ? events[0].conversationId : "" };
  };

  beforeAll(async () => {
    restoreEnv = useTestDatabase(testUrl!);
    vi.stubEnv("ANTHROPIC_API_KEY", "fake-key");
    vi.stubEnv("DEVOS_MENTOR_MODEL", "");
    await deleteTestUsers(getDb(), SCOPE);
    alice = await createTestUser(getDb(), SCOPE, "alice");
    bob = await createTestUser(getDb(), SCOPE, "bob");
  });
  beforeEach(async () => {
    as(alice);
    Object.assign(claude, { calls: [], texts: ["Hello ", "there"], stop: "end_turn", fail: false });
    await getDb().mentorUsage.deleteMany({ where: { userId: alice } });
    await clearRateLimits(getDb(), [alice, bob]);
  });
  afterAll(async () => {
    vi.unstubAllEnvs();
    await deleteTestUsers(getDb(), SCOPE);
    await getDb().$disconnect();
    restoreEnv();
  });

  it("streams an answer, saves both sides, counts usage, and continues with history", async () => {
    const first = await ask("What next?");
    expect(first.events.slice(1)).toEqual([{ type: "text", text: "Hello " }, { type: "text", text: "there" }, { type: "done" }]);
    expect((await getConversation(alice, first.id))!.messages).toEqual([
      { role: "user", content: "What next?" },
      { role: "assistant", content: "Hello there" },
    ]);
    expect(await usage()).toMatchObject({ requests: 1, inputTokens: 100, outputTokens: 40 });

    await ask("And then?", first.id);
    expect(claude.calls[1]).toMatchObject({ model: "claude-opus-5-5", messages: [{ role: "user" }, { role: "assistant" }, { role: "user", content: "And then?" }] });
  });

  it("refuses: signed out, other sites, bad input, other people's conversations, no key", async () => {
    const mine = (await ask("Mine")).id;
    claude.calls = [];
    as("");
    expect((await post({ conversationId: null, message: "x" })).status).toBe(401);
    as(bob);
    expect((await post({ conversationId: mine, message: "x" })).status).toBe(404);
    expect(await deleteConversationAction(mine)).toMatchObject({ ok: false });
    expect(await getConversation(bob, mine)).toBeNull();
    as(alice);
    expect((await post({ conversationId: null, message: "x" }, { origin: "https://evil.example" })).status).toBe(403);
    expect((await post({ conversationId: null, message: "x" }, { "content-type": "text/plain" })).status).toBe(403);
    expect((await post({ conversationId: null, message: " " })).status).toBe(400);
    vi.stubEnv("ANTHROPIC_API_KEY", "");
    expect((await post({ conversationId: null, message: "x" })).status).toBe(503);
    expect(await generateInsightAction()).toMatchObject({ ok: false });
    vi.stubEnv("ANTHROPIC_API_KEY", "fake-key");
    expect(claude.calls).toHaveLength(0);
  });

  it("enforces the per-minute burst limit across chat and insights (M10)", async () => {
    const { max } = RATE_RULES.mentor;
    const results = await Promise.all(Array.from({ length: max + 4 }, () => post({ conversationId: null, message: "Burst" })));
    const statuses = results.map((r) => r.status);
    expect(statuses.filter((s) => s === 200)).toHaveLength(max);
    const refused = results.find((r) => r.status === 429)!;
    expect(Number(refused.headers.get("retry-after"))).toBeGreaterThan(0);
    expect((await refused.json()).message).toMatch(/Too many requests/);
    await Promise.all(results.filter((r) => r.status === 200).map((r) => r.text()));
    expect(await generateInsightAction()).toMatchObject({ ok: false, message: expect.stringMatching(/Too many requests/) });
    expect(claude.calls).toHaveLength(max); // refused requests never reach Claude
    // Bob has his own budget.
    as(bob);
    expect((await post({ conversationId: null, message: "Mine" })).status).toBe(200);
    await getDb().mentorConversation.deleteMany({ where: { userId: { in: [alice, bob] } } });
  });

  it("enforces the daily limit, in parallel and after deleting conversations", async () => {
    const { id } = await ask("One");
    await getDb().mentorUsage.updateMany({ where: { userId: alice }, data: { requests: DAILY_REQUESTS - 2 } });
    const results = await Promise.all(Array.from({ length: 6 }, () => reserveRequest(alice)));
    expect(results.filter(Boolean)).toHaveLength(2);

    expect(await deleteConversationAction(id)).toEqual({ ok: true });
    expect(await getDb().mentorMessage.count({ where: { conversationId: id } })).toBe(0);
    expect(await getRemainingRequests(alice)).toBe(0);
    claude.calls = [];
    expect((await post({ conversationId: null, message: "more" })).status).toBe(429);
    expect(await generateInsightAction()).toMatchObject({ ok: false });
    expect(claude.calls).toHaveLength(0);

    await getDb().mentorUsage.updateMany({ where: { userId: alice }, data: { requests: 1, outputTokens: DAILY_OUTPUT_TOKENS } });
    expect(await reserveRequest(alice)).toBeNull();
  });

  it("a failing or refused answer is explained, still counted, and leaks no details", async () => {
    claude.fail = true;
    const { events, id } = await ask("Break");
    expect(events.at(-1)).toEqual({ type: "error", message: expect.stringContaining("busy") });
    expect(JSON.stringify(events)).not.toContain("secret detail");
    expect((await getConversation(alice, id))!.messages.at(-1)).toEqual({ role: "assistant", content: "Hello there" });
    expect(await usage()).toMatchObject({ requests: 1, inputTokens: 100, outputTokens: 4 });

    Object.assign(claude, { fail: false, stop: "refusal", texts: [] });
    expect((await ask("No")).events.at(-1)).toMatchObject({ type: "error", message: expect.stringContaining("can't help") });
  });

  it("writes one insight per week and replaces it", async () => {
    expect(await generateInsightAction()).toEqual({ ok: true });
    claude.texts = ["Second"];
    expect(await generateInsightAction()).toEqual({ ok: true });
    expect(await getDb().insight.findMany({ where: { userId: alice }, select: { body: true } })).toEqual([{ body: "Second" }]);
  });

  it("the summary sent to Claude leaves personal details out", async () => {
    const db = getDb();
    await db.project.create({ data: { userId: alice, name: "Visible project", description: "SECRET-desc", stack: ["TS"], tasks: { create: { title: "SECRET-task", position: 0 } } } });
    await db.application.create({ data: { userId: alice, company: "SECRET-co", role: "SECRET-role", location: "SECRET-loc", notes: "SECRET-notes" } });
    const summary = await getMentorSummary(alice);
    expect(JSON.parse(summary)).toMatchObject({ projects: [{ name: "Visible project", tasksTotal: 1 }], internships: { applicationsByStage: expect.any(Object) }, github: null });
    expect(summary).not.toMatch(/SECRET|@|Integration/);
    expect(await getConversations(bob)).toEqual([]);
  });
});
