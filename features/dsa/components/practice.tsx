"use client";

import { useState, useTransition } from "react";
import { BookOpen, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SectionCard } from "@/components/shared/section-card";
import {
  exampleFile,
  fileHint,
  parseFile,
  profileLink,
  resolutionHint,
  resolutions,
  sourceHint,
  stages,
  type Metrics,
  type PracticeChange,
  type Tracking,
} from "@/shared/practice";
import { RepositoryReview } from "./repository-review";
import { savePractice } from "../practice-actions";
import type { UserProblem } from "../types";

const control = "min-h-10 min-w-0 rounded-lg border bg-background px-3 py-2 text-sm";
const subdued = "text-xs leading-relaxed text-muted-foreground";

function useChange() {
  const [busy, start] = useTransition();
  const [error, setError] = useState("");
  function send(input: PracticeChange, done?: () => void) {
    if (busy) return;
    setError("");
    start(async () => {
      try {
        const result = await savePractice(input);
        if (!result.ok) setError(result.message ?? "Refresh the page and try again.");
        else done?.();
      } catch {
        setError("Check the connection and try again.");
      }
    });
  }
  return { busy, error, setError, send };
}

export function Journal({ problem }: { problem: UserProblem }) {
  const { busy, error, send } = useChange();
  const [before, baseline] = useState({ learning: problem.learning ?? "Learning", notes: problem.notes ?? "" });
  const [data, edit] = useState(before);
  const [saved, mark] = useState(false);
  const same = before.learning === data.learning && before.notes === data.notes;
  return (
    <div className="mb-3 grid gap-2 pt-2">
      <div className="flex flex-wrap items-center gap-3">
        <BookOpen className="size-4 text-primary" />
        <strong className="text-xs">Private notebook</strong>
        <select
          className={control}
          aria-label="Learning status"
          value={data.learning}
          onChange={(e) => edit({ ...data, learning: e.target.value as typeof data.learning })}
        >
          {stages.map((v) => (
            <option key={v}>{v}</option>
          ))}
        </select>
        <Button
          variant="outline"
          size="sm"
          disabled={busy || same}
          onClick={() =>
            send({ op: "journal", id: problem.id, before, data }, () => {
              baseline(data);
              mark(true);
            })
          }
        >
          {busy ? "Saving…" : saved && same ? "Saved" : "Save notes and status"}
        </Button>
      </div>
      <textarea
        maxLength={2000}
        rows={2}
        value={data.notes}
        aria-label="Private notes"
        placeholder="Patterns, mistakes and what to try next time"
        className={control}
        onChange={(e) => edit({ ...data, notes: e.target.value })}
      />
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}

function Connection({ state, timeZone }: { state: Tracking; timeZone: string }) {
  const { profile, sources, history } = state;
  const [username, name] = useState("");
  const [repositoryId, repo] = useState("");
  const [raw, paste] = useState("");
  const [confirm, ask] = useState(false);
  const [mode, resolve] = useState<(typeof resolutions)[number]>("Review");
  const { busy, error, setError, send } = useChange();
  const when = (iso: string) =>
    new Date(iso).toLocaleString("en-US", {
      timeZone,
      month: "short",
      day: "numeric",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  function sync(remote: boolean) {
    if (!profile) return;
    try {
      const file = remote ? undefined : parseFile(raw);
      send({ op: "sync", profileId: profile.id, resolution: mode, file }, () => {
        if (!remote) paste("");
        resolve("Review");
      });
    } catch (err) {
      setError((err as Error).message);
    }
  }
  return (
    <SectionCard title="LeetCode" description={sourceHint}>
      <div className="grid gap-3">
        {!profile ? (
          <form
            className="grid gap-3"
            onSubmit={(e) => {
              e.preventDefault();
              send({ op: "connect", username, repositoryId: repositoryId || null });
            }}
          >
            <label className="grid gap-1 text-sm">
              Username
              <input
                required
                pattern={"[A-Za-z0-9_\\-]{1,40}"}
                maxLength={40}
                className={control}
                value={username}
                autoComplete="off"
                onChange={(e) => name(e.target.value)}
              />
            </label>
            <label className="grid gap-1 text-sm">
              Source
              <select className={control} value={repositoryId} onChange={(e) => repo(e.target.value)}>
                <option value="">Paste personal records</option>
                {sources.map((s) => (
                  <option value={s.id} key={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </label>
            <p className={subdued}>
              {fileHint} {sources.length === 0 && "Sync GitHub in Settings to choose a repository."}
            </p>
            <Button type="submit" disabled={busy}>
              {busy ? "Connecting…" : "Connect profile"}
            </Button>
          </form>
        ) : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <a
                href={profileLink(profile.username)}
                target="_blank"
                rel="noopener noreferrer"
                className="text-sm font-medium text-primary hover:underline"
              >
                @{profile.username} ↗
              </a>
              <Button variant="outline" size="sm" disabled={busy} onClick={() => ask(!confirm)}>
                {confirm ? "Cancel" : "Disconnect"}
              </Button>
            </div>
            {confirm && (
              <div className="grid gap-2 rounded-lg border p-3">
                <p className={subdued}>Disconnect this source? Your notes, attempts and problems stay in DevOS.</p>
                <Button
                  disabled={busy}
                  variant="destructive"
                  onClick={() =>
                    send({ op: "disconnect", profileId: profile.id }, () => {
                      ask(false);
                      repo("");
                      paste("");
                      resolve("Review");
                    })
                  }
                >
                  Confirm disconnect
                </Button>
              </div>
            )}
            <p className={subdued}>
              {profile.lastSuccess
                ? "Last successful sync · " + when(profile.lastSuccess) + " " + timeZone
                : "No successful imports yet"}
            </p>
            <label className="grid gap-1 text-sm">
              Possible manual duplicates
              <select className={control} value={mode} onChange={(e) => resolve(e.target.value as typeof mode)}>
                {resolutions.map((m) => (
                  <option key={m}>{m}</option>
                ))}
              </select>
            </label>
            <p className={subdued}>{resolutionHint[mode]}</p>
            {profile.repositoryId && (
              <>
                <p className={subdued}>
                  {sources.find((s) => s.id === profile.repositoryId)?.name ?? "Source unavailable"} /
                  devos/leetcode.json
                </p>
                <Button disabled={busy} onClick={() => sync(true)}>
                  <RefreshCw className={busy ? "animate-spin" : ""} />
                  Sync from GitHub
                </Button>
              </>
            )}
            <details className={subdued}>
              <summary className="cursor-pointer text-primary">Personal file format</summary>
              <p className="my-2">
                Replace the example values with your data. Use Accepted or Rejected and timestamps with a zone. Minutes
                and language are optional. Up to 50 submissions per batch.
              </p>
              <pre className="overflow-auto rounded-md bg-muted p-3 whitespace-pre-wrap">
                {exampleFile(profile.username)}
              </pre>
            </details>
            <textarea
              rows={4}
              className={control + " font-mono"}
              aria-label="Submission JSON"
              autoComplete="off"
              spellCheck={false}
              placeholder="Paste JSON without credentials or solution code"
              value={raw}
              onChange={(e) => paste(e.target.value)}
            />
            <Button disabled={busy || !raw.trim()} onClick={() => sync(false)}>
              {busy ? "Working…" : "Sync pasted records"}
            </Button>
          </>
        )}
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        {busy && (
          <p className={subdued} role="status">
            Updating your log…
          </p>
        )}
        {history.length > 0 && (
          <div aria-live="polite" className="space-y-2">
            <strong className="text-xs">Sync history</strong>
            {history.map((row) => (
              <div key={row.id} className="border-t pt-2">
                <p className={row.success ? "text-sm" : "text-sm text-destructive"}>{row.message}</p>
                <p className={subdued}>
                  {when(row.at)} · {timeZone}
                </p>
              </div>
            ))}
          </div>
        )}
      </div>
    </SectionCard>
  );
}

export function Practice({ stats, state, timeZone }: { stats: Metrics; state: Tracking; timeZone: string }) {
  const peak = Math.max(...stats.days.map((d) => d.count), 1);
  return (
    <div className="grid items-start gap-4 xl:grid-cols-2">
      <SectionCard title="Solving activity" description={stats.insight}>
        <div className="space-y-5">
          <div className="flex justify-between gap-2">
            {[
              [stats.today, "Solved today"],
              [stats.streak, "Day streak"],
              [stats.best, "Best streak"],
            ].map(([value, title]) => (
              <div key={title}>
                <strong className="text-2xl tabular-nums">{value}</strong>
                <div className={subdued}>{title}</div>
              </div>
            ))}
          </div>
          <div className="grid grid-cols-7 gap-2 text-center text-xs">
            {stats.days.map((d) => (
              <div key={d.date} className="space-y-2" title={d.date}>
                <span>{d.count}</span>
                <div className="flex h-20 items-end rounded-md bg-muted">
                  <div className="w-full rounded-md bg-primary" style={{ height: (100 * d.count) / peak + "%" }} />
                </div>
                <p className={subdued}>{d.date.slice(5)}</p>
                <b>{d.total}</b>
              </div>
            ))}
          </div>
          <p className={subdued}>
            Daily distinct solves · bottom row shows cumulative problems solved through each day.
          </p>
          {!!stats.repositoryActivity?.length && <div className="space-y-2">
            <h3 className="text-sm font-medium">Recent GitHub solves</h3>
            {stats.repositoryActivity.map(item => <p key={item.id} className={subdued}>{item.date} / {item.title}</p>)}
          </div>}
          <h3 className="text-sm font-medium">Recent imported submissions</h3>
          {!stats.recent.length && (
            <p className={subdued}>Import a personal record to see its original verdict and submission time.</p>
          )}
          <ul className="max-h-64 divide-y overflow-y-auto">
            {stats.recent.map((r) => (
              <li key={r.externalId} className="py-2">
                <p className="text-sm">
                  {r.title} ·{" "}
                  <span className={r.accepted ? "text-success" : "text-destructive"}>
                    {r.accepted ? "Accepted" : "Rejected"}
                  </span>
                </p>
                <p className={subdued}>
                  #{r.externalId} · {r.language && r.language + " · "}
                  {new Date(r.submittedAt).toLocaleString("en-US", { timeZone })} {timeZone}
                </p>
              </li>
            ))}
          </ul>
        </div>
      </SectionCard>
      <div className="grid gap-4">
        <RepositoryReview />
        <Connection state={state} timeZone={timeZone} />
      </div>
    </div>
  );
}
