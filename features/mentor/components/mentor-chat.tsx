"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowUp, Bot, Square } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/shared/empty-state";
import { InlineAlert } from "@/components/shared/inline-alert";
import { cn } from "@/lib/utils";
import { MESSAGE_MAX, parseEvents, type ChatMessage } from "../lib/mentor";

const starters = [
  "What should I focus on this week?",
  "Which DSA topics am I neglecting?",
  "Am I ready for internship interviews?",
  "Review my project progress",
  "Interview practice: ask me a DSA question",
  "Interview practice: ask me a behavioural question",
];

interface MentorChatProps {
  /** Null = a new conversation. */
  conversationId: string | null;
  initialMessages: ChatMessage[];
  configured: boolean;
  remaining: number;
}

export function MentorChat({ conversationId, initialMessages, configured, remaining }: MentorChatProps) {
  const router = useRouter();
  const [messages, setMessages] = useState(initialMessages);
  const [id, setId] = useState(conversationId);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const request = useRef<AbortController | null>(null);
  const end = useRef<HTMLDivElement>(null);
  const disabled = !configured || remaining === 0;

  // Leaving the page stops the answer (what arrived is saved on the server).
  useEffect(() => () => request.current?.abort(), []);
  useEffect(() => {
    if (messages.length > 0) end.current?.scrollIntoView({ block: "nearest" });
  }, [messages]);

  async function send(text: string) {
    const message = text.trim();
    if (!message || busy || disabled) return;
    const abort = new AbortController();
    request.current = abort;
    setBusy(true);
    setError(null);
    setDraft("");
    setMessages((m) => [...m, { role: "user", content: message }]);

    let newId = id;
    let failed: string | null = null;
    let started = false;
    try {
      const response = await fetch("/api/mentor", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ conversationId: id, message }),
        signal: abort.signal,
      });
      if (!response.ok || !response.body) {
        const body = (await response.json().catch(() => null)) as { message?: string } | null;
        failed = body?.message ?? "Couldn't reach the mentor. Try again.";
      } else {
        started = true;
        setMessages((m) => [...m, { role: "assistant", content: "" }]);
        const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
        let rest = "";
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          const parsed = parseEvents(rest + value);
          rest = parsed.rest;
          for (const event of parsed.events) {
            if (event.type === "start") setId((newId = event.conversationId));
            else if (event.type === "error") failed = event.message;
            else if (event.type === "text") {
              setMessages((m) => [...m.slice(0, -1), { role: "assistant", content: (m.at(-1)?.content ?? "") + event.text }]);
            }
          }
        }
      }
    } catch {
      if (!abort.signal.aborted) failed = "The connection was lost. Try again.";
    }

    setBusy(false);
    // Drop an empty answer bubble; a message that was never accepted goes back into the box.
    setMessages((m) => (m.at(-1)?.role === "assistant" && !m.at(-1)?.content ? m.slice(0, -1) : m));
    if (!started && failed) {
      setMessages((m) => m.slice(0, -1));
      setDraft(message);
    }
    if (failed) setError(failed);
    else if (newId && newId !== conversationId) return router.replace(`/mentor?c=${newId}`, { scroll: false });
    router.refresh();
  }

  return (
    <Card className="h-[34rem] gap-0 p-0 shadow-none">
      <div className="min-h-0 flex-1 overflow-y-auto p-4">
        {messages.length === 0 ? (
          <div className="flex min-h-full flex-col justify-center">
            <EmptyState
              icon={Bot}
              title={configured ? "Ask your mentor" : "Your mentor isn't switched on yet"}
              description={configured ? "Answers use a summary of your DevOS data." : "Add ANTHROPIC_API_KEY to .env.local and restart the app to use the mentor."}
            />
            <ul className="mx-auto flex max-w-lg flex-wrap justify-center gap-2 pb-4">
              {starters.map((text) => (
                <li key={text}>
                  <button
                    type="button"
                    disabled={disabled || busy}
                    onClick={() => send(text)}
                    className="rounded-full border bg-muted/40 px-3 py-1 text-xs text-muted-foreground enabled:hover:bg-accent enabled:hover:text-foreground disabled:opacity-60"
                  >
                    {text}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ) : (
          <ol className="space-y-4" aria-label="Conversation" aria-busy={busy}>
            {messages.map((m, i) => (
              <li key={i} className={cn("flex", m.role === "user" && "justify-end")}>
                <div className={cn("max-w-[90%] text-sm break-words whitespace-pre-wrap", m.role === "user" ? "rounded-lg bg-primary/15 px-3 py-2" : "leading-relaxed")}>
                  <span className="sr-only">{m.role === "user" ? "You: " : "Mentor: "}</span>
                  {m.content || <span className="animate-pulse text-muted-foreground">Thinking…</span>}
                </div>
              </li>
            ))}
          </ol>
        )}
        <div ref={end} />
      </div>
      <form
        className="space-y-2 border-t p-3"
        onSubmit={(e) => {
          e.preventDefault();
          void send(draft);
        }}
      >
        <InlineAlert message={error} onDismiss={() => setError(null)} />
        <div className="flex items-end gap-2 rounded-lg border bg-input/20 px-3 py-2 focus-within:border-ring">
          <textarea
            aria-label="Message the AI mentor"
            placeholder={configured ? (remaining === 0 ? "Today's limit is reached" : "Ask your mentor…") : "The mentor isn't set up yet"}
            className="max-h-40 min-h-6 flex-1 resize-none bg-transparent text-sm outline-none [field-sizing:content] placeholder:text-subtle-foreground disabled:cursor-not-allowed"
            rows={1}
            maxLength={MESSAGE_MAX}
            disabled={disabled}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                void send(draft);
              }
            }}
          />
          {busy ? (
            <Button type="button" size="icon-sm" variant="outline" aria-label="Stop" onClick={() => request.current?.abort()}>
              <Square />
            </Button>
          ) : (
            <Button type="submit" size="icon-sm" disabled={disabled || !draft.trim()} aria-label="Send">
              <ArrowUp />
            </Button>
          )}
        </div>
      </form>
    </Card>
  );
}
