"use client";

import { useEffect, useState } from "react";
import { ChevronDown, ExternalLink, Star } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { githubFeed, type FeedItem, type Repository } from "@/shared/github";
import { filterRepositories, repoFilters, repositoryLanguages } from "@/shared/repositories";

const control = "h-9 min-w-0 rounded-md border bg-background px-3 text-sm";

function ActivityList({ id, timeZone }: { id?: string; timeZone: string }) {
  const [items, setItems] = useState<FeedItem[]>();
  const [error, setError] = useState("");
  const [kind, setKind] = useState("All");
  const [version, refresh] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const response = await fetch("/api/v1/github/recent" + (id ? "?repositoryId=" + encodeURIComponent(id) : ""),
          { signal: controller.signal, cache: "no-store", redirect: "error" });
        const json = await response.json();
        if (controller.signal.aborted) return;
        if (!response.ok) setError(json.error?.message || "Could not load GitHub activity.");
        else setItems(githubFeed.parse(json));
      } catch {
        if (!controller.signal.aborted) setError("GitHub is unavailable. Try again.");
      }
    }
    void load();
    return () => controller.abort();
  }, [version, id]);
  const shown = items?.filter(item => kind === "All" || item.kind === kind);
  return <div className="space-y-3">
    <div className="flex flex-wrap items-center gap-2">
      <select aria-label="Type of GitHub activity" className={control} value={kind} onChange={e => setKind(e.target.value)}>
        {["All", "Commit", "Pull request", "Issue"].map(value => <option key={value}>{value}</option>)}
      </select>
      <Button variant="outline" size="sm" disabled={!items && !error}
        onClick={() => { setItems(undefined); setError(""); refresh(v => v + 1); }}>{error ? "Retry" : "Refresh"}</Button>
    </div>
    {error ? <p role="alert" className="text-sm text-destructive">{error}</p> :
      !shown ? <p role="status" className="text-sm text-muted-foreground">Loading activity…</p> :
      !shown.length ? <p className="text-sm text-muted-foreground">No recent matches.</p> :
      <ul className="max-h-80 divide-y overflow-y-auto">{shown.map(row => <li className="space-y-1 py-3" key={row.url}>
        <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
          <Badge variant="outline">{row.kind}</Badge>{row.state} · {row.repository} · {new Date(row.at).toLocaleDateString("en-US", { timeZone })}
        </div>
        <a className="text-sm font-medium break-words hover:underline" target="_blank" rel="noopener noreferrer" href={row.url}>{row.title}</a>
      </li>)}</ul>}
  </div>;
}

export function RecentWork({ timeZone }: { timeZone: string }) {
  return <ActivityList timeZone={timeZone}/>;
}

export function Explorer({ repos, timeZone }: { repos: Repository[]; timeZone: string }) {
  const [search, setSearch] = useState("");
  const [type, setType] = useState("All");
  const [language, setLanguage] = useState("");
  const [selected, select] = useState("");
  const visible = filterRepositories(repos, search, type, language);
  return <div className="space-y-3">
    <div className="flex flex-wrap gap-2">
      <input className={control + " flex-1 basis-52"} type="search" placeholder="Search repositories" aria-label="Search repositories"
        value={search} onChange={e => setSearch(e.target.value)}/>
      <select className={control} aria-label="Repository type" value={type} onChange={e => setType(e.target.value)}>
        {repoFilters.map(filter => <option key={filter}>{filter}</option>)}
      </select>
      <select className={control} aria-label="Primary language" value={language} onChange={e => setLanguage(e.target.value)}>
        <option value="">All languages</option>
        {repositoryLanguages(repos).map(lang => <option key={lang}>{lang}</option>)}
      </select>
    </div>
    <p role="status" className="text-xs text-muted-foreground">{visible.length} matching repositories</p>
    <ul className="max-h-[32rem] divide-y overflow-y-auto">
      {visible.map(repo => <li key={repo.id}>
        <button type="button" aria-expanded={selected === repo.id} onClick={() => select(selected === repo.id ? "" : repo.id)}
          className="flex w-full flex-wrap items-center gap-3 py-3 text-left text-sm hover:text-primary">
          <span className="min-w-0 flex-1 truncate font-medium">{repo.name}</span>
          {repo.isFork && <Badge variant="outline">Fork</Badge>}{repo.isArchived && <Badge variant="outline">Archived</Badge>}
          <span className="text-xs text-muted-foreground">{repo.primaryLanguage}</span>
          <span className="flex items-center gap-1 font-mono text-xs"><Star className="size-3" aria-label="Stars"/>{repo.stars}</span>
          <ChevronDown className={selected === repo.id ? "size-4 rotate-180" : "size-4"}/>
        </button>
        {selected === repo.id && <div className="space-y-3 rounded-lg border bg-muted/20 p-4">
          <a href={repo.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 text-sm hover:underline">
            {repo.fullName} <ExternalLink className="size-3"/>
          </a>
          {repo.description && <p className="text-sm">{repo.description}</p>}
          {repo.pushedAt && <p className="text-xs text-muted-foreground">Last push {new Date(repo.pushedAt).toLocaleString("en-US", { timeZone })}</p>}
          <div className="flex flex-wrap gap-1">{repo.languages.map(l => <Badge key={l.name} variant="outline">{l.name} {l.percent}%</Badge>)}</div>
          <ActivityList id={repo.id} timeZone={timeZone}/>
        </div>}
      </li>)}
    </ul>
  </div>;
}
