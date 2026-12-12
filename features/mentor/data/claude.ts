import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { reportError } from "@/lib/server/monitoring";
import { ANSWER_MAX_TOKENS, type ChatMessage } from "../lib/mentor";

/** The only place that talks to Claude. The API key stays on the server. */

const MODEL = () => process.env.DEVOS_MENTOR_MODEL?.trim() || "claude-opus-5-5";
const apiKey = () => process.env.ANTHROPIC_API_KEY?.trim() || null;

/** Models whose safety refusals can be retried by Anthropic on another model in the same request. */
const WITH_FALLBACKS = /^claude-(opus-5|sonnet-5-5|fable-5-[12])/;

/** False without an API key: the rest of DevOS works, the mentor says what's missing. */
export const isMentorConfigured = () => apiKey() !== null;

export class MentorError extends Error {
  constructor(readonly userMessage: string) {
    super(userMessage);
  }
}

export interface Usage {
  inputTokens: number;
  outputTokens: number;
}

interface Request {
  system: string;
  messages: ChatMessage[];
  effort: "low" | "medium";
  signal?: AbortSignal;
  onText?: (text: string) => void;
}

/** Ask once, streaming the answer. Reports what was used even when the request fails half-way. */
export async function askClaude({ system, messages, effort, signal, onText }: Request, onUsage: (usage: Usage) => Promise<void>): Promise<string> {
  const client = new Anthropic({ apiKey: apiKey(), maxRetries: 1, timeout: 120_000 });
  const model = MODEL();
  const usage: Usage = { inputTokens: 0, outputTokens: 0 };
  let answer = "";
  let stopReason: string | null = null;
  let failure: unknown;

  try {
    const stream = client.beta.messages.stream(
      {
        model,
        max_tokens: ANSWER_MAX_TOKENS,
        system,
        messages,
        thinking: { type: "adaptive" },
        output_config: { effort },
        ...(WITH_FALLBACKS.test(model) ? { betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" as const } : {}),
      },
      { signal },
    );
    for await (const event of stream) {
      if (event.type === "message_start") {
        usage.inputTokens = event.message.usage.input_tokens;
      } else if (event.type === "content_block_delta" && event.delta.type === "text_delta") {
        answer += event.delta.text;
        onText?.(event.delta.text);
      } else if (event.type === "message_delta") {
        usage.outputTokens = event.usage.output_tokens;
        stopReason = event.delta.stop_reason;
      }
    }
  } catch (error) {
    failure = error;
  }

  // Cut off before the final count arrived: estimate it.
  usage.outputTokens = Math.max(usage.outputTokens, Math.ceil(answer.length / 3));
  await onUsage(usage);

  if (failure) throw signal?.aborted ? failure : explain(failure);
  if (stopReason === "refusal") throw new MentorError("The mentor can't help with that one. Try asking differently.");
  if (!answer.trim()) throw new MentorError("The mentor didn't answer. Try again.");
  return answer;
}

/** Status only in the log: API error details could repeat what was sent. */
function explain(error: unknown): MentorError {
  const detail = error instanceof Anthropic.APIError ? `Claude API error ${error.status ?? "(connection)"}` : "unexpected error";
  void reportError({ name: error instanceof Error ? error.name : "Error", message: detail }, { source: "mentor:claude" });
  if (error instanceof Anthropic.AuthenticationError || error instanceof Anthropic.PermissionDeniedError) return new MentorError("The Anthropic API key isn't accepted. Check ANTHROPIC_API_KEY.");
  if (error instanceof Anthropic.RateLimitError) return new MentorError("Claude is busy or your spending limit was reached. Try again later.");
  if (error instanceof Anthropic.NotFoundError) return new MentorError("The configured Claude model isn't available. Check DEVOS_MENTOR_MODEL.");
  if (error instanceof Anthropic.BadRequestError) return new MentorError("Claude rejected the request. Check your API credit and model settings.");
  return new MentorError("Couldn't reach Claude. Try again in a moment.");
}
