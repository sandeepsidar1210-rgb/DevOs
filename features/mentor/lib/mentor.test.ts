import { describe, expect, it } from "vitest";
import { chatSchema, conversationTitle, HISTORY_CHARS, HISTORY_MESSAGES, MESSAGE_MAX, parseEvents, recentHistory, usageDay, type ChatMessage } from "./mentor";

describe("recentHistory", () => {
  const talk = (n: number, size = 1): ChatMessage[] => Array.from({ length: n }, (_, i) => ({ role: i % 2 ? "assistant" : "user", content: "x".repeat(size) }));
  it("keeps the newest messages and starts with the user", () => {
    const kept = recentHistory(talk(41));
    expect(kept.length).toBeLessThanOrEqual(HISTORY_MESSAGES);
    expect(kept[0].role).toBe("user");
    expect(kept.at(-1)!.role).toBe("user");
  });
  it("stops at the size limit but always keeps the newest", () => {
    const kept = recentHistory(talk(9, HISTORY_CHARS / 2));
    expect(kept).toHaveLength(1);
  });
});

describe("parseEvents", () => {
  it("keeps an unfinished line for later", () => {
    expect(parseEvents('{"type":"text","text":"a\\nb"}\n{"type":"do')).toEqual({ events: [{ type: "text", text: "a\nb" }], rest: '{"type":"do' });
  });
});

it("validates chat input", () => {
  expect(chatSchema.safeParse({ conversationId: null, message: "  " }).success).toBe(false);
  expect(chatSchema.safeParse({ conversationId: null, message: "x".repeat(MESSAGE_MAX + 1) }).success).toBe(false);
  expect(chatSchema.safeParse({ conversationId: 5, message: "hi" }).success).toBe(false);
  expect(chatSchema.parse({ conversationId: null, message: " hi " }).message).toBe("hi");
});

it("shortens titles and counts usage by UTC day", () => {
  expect(conversationTitle("a\n b")).toBe("a b");
  expect(conversationTitle("x".repeat(99))).toHaveLength(60);
  expect(usageDay(new Date("2026-12-11T23:30:00-05:00")).toISOString()).toBe("2026-12-12T00:00:00.000Z");
});
