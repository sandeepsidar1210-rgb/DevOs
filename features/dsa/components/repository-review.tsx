"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { GitBranch } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SectionCard } from "@/components/shared/section-card";
import { syncFeedback, completion, levels, repositoryView, reviewDraft, type Candidate, type Queue, type RepositoryChange } from "@/shared/repository";

const control = "min-h-10 min-w-0 rounded-lg border bg-background px-3 py-2 text-sm";
type Send = (input: RepositoryChange) => void;

function Review({ item, version, send, busy }: { item: Candidate; version: string; send: Send; busy: boolean }) {
  const [draft, edit] = useState(() => reviewDraft(item));
  return <form className="grid gap-3 rounded-xl border bg-muted/20 p-4" onSubmit={event => {
    event.preventDefault();
    const input = completion(version, item, draft);
    if (input.success) send(input.data);
  }}>
    <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-primary">
      <GitBranch className="size-4" />{item.match} · {item.languages.join(" + ")}
      {item.solved && <span>Already solved</span>}
    </div>
    <div className="break-all text-xs text-muted-foreground">{item.paths.join(" · ")}</div>
    {item.match === "Ambiguous" && <p className="text-sm">Possible duplicate or conflicting names. Check the title against your problem log before confirming.</p>}
    <div className="grid gap-3 text-sm sm:grid-cols-2">
      <label className="grid gap-1">Problem title
        <input className={control} required maxLength={200} value={draft.title} onChange={e => edit({ ...draft, title: e.target.value })}/>
      </label>
      <label className="grid gap-1">Difficulty
        <select required className={control} value={draft.difficulty ?? ""} onChange={e =>
          edit({ ...draft, difficulty: levels.find(d => d === e.target.value) ?? null })}>
          <option value="">Choose difficulty</option>{levels.map(level => <option key={level}>{level}</option>)}
        </select>
      </label>
      <label className="grid gap-1">Solve date
        <input className={control} type="date" min="2000-01-01" required value={draft.date} onChange={e => edit({ ...draft, date: e.target.value })}/>
      </label>
      <label className="grid gap-1">Minutes tracked
        <input className={control} type="number" min="0" max="1440" step="1" required placeholder="0 if none tracked" value={draft.minutes} onChange={e => edit({ ...draft, minutes: e.target.value })}/>
      </label>
    </div>
    <div className="flex flex-wrap gap-2">
      <Button disabled={busy || !completion(version, item, draft).success} type="submit">Confirm solved</Button>
      <Button type="button" variant="outline" disabled={busy} onClick={() => send({ op: "skip", key: item.key, version })}>
        {item.solved ? "Keep existing solve" : "Skip without logging"}
      </Button>
    </div>
  </form>;
}

const endpoint = "/api/v1/repository";
async function load(signal?: AbortSignal) {
  const response = await fetch(endpoint, { cache: "no-store", signal });
  if (!response.ok) throw new Error();
  const state = repositoryView.parse(await response.json());
  return state.available ? state : null;
}
export function RepositoryReview() {
  const router = useRouter();
  const [state, setState] = useState<Queue | null>(null);
  const [busy, start] = useTransition();
  const [error, warn] = useState("");
  const [selected, select] = useState("");
  const [confirm, ask] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    load(controller.signal).then(setState).catch(() => {
      if (!controller.signal.aborted) warn("Could not load the repository review.");
    });
    return () => controller.abort();
  }, []);
  useEffect(() => {
    if (!state?.version || !state.automation || state.automation === "off" || busy) return;
    const controller = new AbortController();
    const timer = setInterval(async () => {
      if (document.hidden) return;
      try {
        const latest = await load(controller.signal);
        if (controller.signal.aborted) return;
        if (latest?.version !== state.version) router.refresh();
        setState(latest);
      } catch {
        if (!controller.signal.aborted) warn("Could not refresh repository status.");
      }
    }, state.automation === "processing" ? 5000 : 60000);
    return () => { clearInterval(timer); controller.abort(); };
  }, [busy, router, state?.automation, state?.version]);
  function run(input?: RepositoryChange) {
    if (busy) return;
    warn("");
    start(async () => {
      try {
        if (input) {
          const response = await fetch(endpoint, {
            method: "POST", headers: { "Content-Type": "application/json", "X-DevOS-Client": "web" },
            body: JSON.stringify(input),
          });
          if (!response.ok) warn((await response.json()).error?.message ?? "Refresh and try again.");
          else { select(""); ask(false); }
        }
        setState(await load());
        router.refresh();
      } catch {
        warn("Connection interrupted. Refresh to check the latest review status.");
      }
    });
  }
  if (!state && !error && !busy) return null;
  const item = state?.pending.find(g => g.key === selected) ?? state?.pending[0];
  return <SectionCard title="Private repository" description="GitHub solutions are tracked separately from verified LeetCode submissions.">
    <div className="grid gap-3" aria-busy={busy}>
      {state && <>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-sm font-semibold">{state.name}</div>
          <Button variant="outline" disabled={busy} onClick={() => run({ op: "scan", version: state.version })}>
            {state.version ? "Sync changes" : "Scan repository"}
          </Button>
        </div>
        <p role="status" className="text-sm">{syncFeedback(state.automation)}</p>
        {state.lastSync && <div className="text-xs leading-relaxed text-muted-foreground">
          Last sync {new Date(state.lastSync).toLocaleString()} · {state.head}<br/>{state.summary}
        </div>}
        {state.version && <>
          <p className="text-sm">{state.pending.length} to review · {state.reviewed} reviewed</p>
          {item ? <>
            <select className={control} aria-label="Choose solution" disabled={busy} value={item.key} onChange={e => select(e.target.value)}>
              {state.pending.map(g => <option key={g.key} value={g.key}>{g.title} · {g.match}</option>)}
            </select>
            <Review key={state.version + item.key} item={item} version={state.version} busy={busy} send={run}/>
          </> : <p className="text-sm text-muted-foreground">No new solutions to review.</p>}
          <div className="flex flex-wrap items-center gap-2 text-xs">
            {confirm && <span>Remove the queue and checkpoint? Your DSA log stays intact.</span>}
            <Button variant="ghost" size="sm" disabled={busy} onClick={() => confirm
              ? run({ op: "disconnect", version: state.version! }) : ask(true)}>{confirm ? "Remove queue" : "Disconnect"}</Button>
            {confirm && <Button variant="outline" size="sm" onClick={() => ask(false)}>Cancel</Button>}
          </div>
        </>}
      </>}
      {busy && <p role="status" className="text-sm">Updating review…</p>}
      {error && <p role="alert" className="text-sm text-destructive">{error} <button className="underline" disabled={busy} onClick={() => run()}>Refresh</button></p>}
    </div>
  </SectionCard>;
}
