import { useState } from "react";
import { useRouter } from "expo-router";
import { Alert, Linking, Pressable, ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import type { GitHubData, Repository } from "../../../shared/github";
import { filterRepositories, repoFilters, repositoryLanguages } from "../../../shared/repositories";
import { Action, ui } from "../ui";
import { Choices, Field, LinkButton, Meter, Sheet, s } from "../components/daily";
import { Skeleton } from "../components/skeleton";
import { useFeed, useGitHubActions } from "../lib/github";
import { label, weeks } from "../lib/calendar";

function timestamp(value: string, timeZone: string) {
  return new Date(value).toLocaleString("en-US", { timeZone, month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
}

function Languages({ items }: { items: GitHubData["languages"] }) {
  return <View style={ui.panel}>
    <Text style={s.heading}>Languages</Text>
    {items.length === 0 && <Text style={s.meta}>No language data reported yet.</Text>}
    {items.map(({ name, percent }, i) => <View key={name} style={s.gap}>
      <View style={s.split}><Text style={ui.label}>{name}</Text><Text style={s.meta}>{percent}%</Text></View>
      <Meter value={percent} target={100} color={["#A89AFF", "#48D9B1", "#6EA8FF", "#F7B771"][i % 4]}/>
    </View>)}
  </View>;
}

function History({ data }: { data: GitHubData }) {
  const [offset, setOffset] = useState(0);
  const period = data.months[data.months.length - 1 - offset];
  const max = Math.max(...data.days.map(d => d.count), 1);
  const cells = weeks(data.days);
  return <View style={ui.panel}>
    <Text style={s.kicker}>Past 365 days</Text>
    <Text style={s.number}>{data.year} contributions</Text>
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ transform: [{ scaleX: -1 }] }}>
      <View style={{ flexDirection: "row", gap: 3, transform: [{ scaleX: -1 }] }} accessible accessibilityLabel={data.year + " contributions this year"}>
        {cells.map((week, i) => <View key={i} style={{ gap: 3 }}>{week.map((day, j) =>
          <View key={j} style={{ width: 10, height: 10, borderRadius: 3,
            backgroundColor: day ? ["#242C3D", "#295A58", "#308873", "#42C69A", "#8BFDD7"][Math.ceil(day.count / max * 4)] : "transparent" }}/>)}</View>)}
      </View>
    </ScrollView>
    <Text style={s.meta}>Scroll for earlier weeks · {data.streak} day streak · Best {data.best}</Text>
    {period && <>
      <View style={[s.split, s.hair]}>
        <LinkButton title="←" hint="Previous month" disabled={offset >= data.months.length - 1} onPress={() => setOffset(offset + 1)}/>
        <Text style={ui.label}>{label(period.month, "month")} {period.month.slice(0, 4)}</Text>
        <LinkButton title="→" hint="Next month" disabled={!offset} onPress={() => setOffset(offset - 1)}/>
      </View>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 12 }}>
        {Object.entries({ Commits: period.commits, "Pull requests": period.pullRequests, Issues: period.issues, Reviews: period.reviews })
          .map(([name, count]) => <View key={name} style={{ width: "45%" }}><Text style={s.heading}>{count}</Text><Text style={s.meta}>{name}</Text></View>)}
      </View>
    </>}
  </View>;
}

type FeedProps = { link: string; syncedAt: string | null; timeZone: string; repositoryId?: string };
function Feed({ timeZone, link, syncedAt, repositoryId }: FeedProps) {
  const query = useFeed(link, syncedAt, repositoryId);
  const [filter, setFilter] = useState("All");
  const [limit, setLimit] = useState(6);
  const items = query.data?.filter(row => filter === "All" || filter === row.kind) ?? [];
  return <View style={ui.panel}>
    <View style={s.split}>
      <Text style={[s.heading, s.flex]}>Recent activity</Text>
      <LinkButton title={query.isError ? "Retry" : "Refresh"} disabled={query.isFetching} onPress={() => query.refetch()}/>
    </View>
    <Text style={s.meta}>{repositoryId ? "Default branch commits and public discussions" :
      "Your public issues and pull requests, plus commits from recently pushed repositories."}</Text>
    {query.isPending ? <Skeleton compact/> : query.isError ?
      <Text accessibilityRole="alert" style={ui.error}>{query.error.message}</Text> : <>
      <Choices title="Show" selected={filter} values={["All", "Commit", "Pull request", "Issue"]} pick={setFilter}/>
      {!items.length && <Text style={s.meta}>No recent matches.</Text>}
      {items.slice(0, limit).map(item => <Pressable accessibilityRole="link" key={item.url}
        onPress={() => Linking.openURL(item.url)} style={[s.hair, s.gap]}>
        <Text style={s.kicker}>{item.kind} · {item.state}</Text>
        <Text style={s.body} numberOfLines={3}>{item.title}</Text>
        <Text style={s.meta}>{item.repository} · {timestamp(item.at, timeZone)}</Text>
      </Pressable>)}
      {items.length > limit && <LinkButton title="Show more" onPress={() => setLimit(limit + 10)}/>}
    </>}
  </View>;
}

function Repositories({ repos, ...feed }: FeedProps & { repos: Repository[] }) {
  const [term, search] = useState("");
  const [filter, pick] = useState("All");
  const [language, choose] = useState("");
  const [limit, setLimit] = useState(12);
  const [selected, select] = useState<string>();
  const matches = filterRepositories(repos, term, filter, language);
  const repo = repos.find(row => row.id === selected);
  return <>
    <View style={ui.panel}>
      <Field title={"Public repositories · " + matches.length} value={term} onChangeText={search} autoCapitalize="none"
        autoCorrect={false} placeholder="Search name, language or description"/>
      <Choices title="Type" values={repoFilters} selected={filter} pick={pick}/>
      <Choices title="Language" values={["", ...repositoryLanguages(repos)]} selected={language}
        display={name => name || "Any"} pick={choose}/>
      {!matches.length && <Text style={s.meta}>{repos.length ? "Try fewer filters." : "No public repositories synced."}</Text>}
      {matches.slice(0, limit).map(row => <Pressable key={row.id} accessibilityRole="button"
        style={({ pressed }) => [s.hair, s.gap, pressed && s.muted]} onPress={() => select(row.id)}>
        <Text style={s.body}>{row.name}  →</Text>
        <Text style={s.meta}>{[row.primaryLanguage, row.isFork && "Fork", row.isArchived && "Archived", row.stars + " stars"].filter(Boolean).join(" · ")}</Text>
      </Pressable>)}
      {matches.length > limit && <LinkButton title="Show more" onPress={() => setLimit(limit + 20)}/>}
    </View>
    {repo && <Sheet title={repo.fullName} close={() => select(undefined)}>
      <Text style={s.kicker}>{repo.primaryLanguage ?? "No primary language"} · {repo.stars} stars</Text>
      {repo.description && <Text style={ui.caption}>{repo.description}</Text>}
      {repo.pushedAt && <Text style={s.meta}>Last push · {timestamp(repo.pushedAt, feed.timeZone)}</Text>}
      <LinkButton title="View on GitHub ↗" onPress={() => Linking.openURL(repo.url)}/>
      <Languages items={repo.languages}/>
      <Feed {...feed} repositoryId={repo.id}/>
    </Sheet>}
  </>;
}

export default function GitHub() {
  const router = useRouter();
  const { github, busy, error, run } = useGitHubActions();
  const state = github.data;
  const data = state?.data;
  const [section, setSection] = useState("Overview");
  function disconnect() {
    Alert.alert("Disconnect GitHub?", "Remove synced GitHub data and repository links. Your projects stay in DevOS.", [
      { text: "Cancel", style: "cancel" }, { text: "Disconnect", style: "destructive", onPress: () => run("disconnect") },
    ]);
  }
  return <SafeAreaView style={ui.page}>
    <ScrollView contentContainerStyle={s.wrap} keyboardShouldPersistTaps="handled">
      <View style={s.split}>
        <Text style={ui.title}>GitHub</Text>
        <LinkButton title="Done" disabled={busy} onPress={() => router.canGoBack() ? router.back() : router.replace("/")}/>
      </View>
      {github.isPending && <Skeleton/>}
      {github.isError && <View style={ui.panel}>
        <Text style={ui.error}>Unable to check your connection.</Text>
        <Action title="Retry" onPress={() => github.refetch()} busy={github.isFetching}/>
      </View>}
      {error && <Text accessibilityRole="alert" style={ui.error}>{error}</Text>}
      {state && (state.accountId ? <>
        <View style={[ui.panel, s.highlight]}>
          <Text style={s.kicker}>Connected   /   Read only</Text>
          <Text style={s.heading}>{data ? "@" + data.login + " · " + data.stars + " stars" : "Ready for your first sync"}</Text>
          <Text style={s.meta}>{data?.lastSyncedAt ? "Synced " + timestamp(data.lastSyncedAt, state.timeZone) + " · " + state.timeZone : "Sync to load repositories and history."}</Text>
          {state.enabled ? <Action title="Sync now" busy={busy} onPress={() => run("sync")}/> :
            <Text style={s.meta}>GitHub sync is disabled on this server.</Text>}
          {state.canDisconnect ? <LinkButton title="Disconnect GitHub" onPress={disconnect} disabled={busy}/> :
            <Text style={s.meta}>Keep your last sign-in method connected.</Text>}
        </View>
        {data && <>
          <Choices title="Explore" values={["Overview", "Repositories", "Activity"]} selected={section} pick={setSection}/>
          {section === "Overview" && <><History data={data}/><Languages items={data.languages}/></>}
          {section === "Activity" && <Feed link={state.accountId} timeZone={state.timeZone} syncedAt={data.lastSyncedAt}/>}
          {section === "Repositories" && <Repositories repos={data.repositories} link={state.accountId} timeZone={state.timeZone} syncedAt={data.lastSyncedAt}/>}
        </>}
      </> : <View style={ui.panel}>
        <Text style={s.heading}>Bring your work into Today</Text>
        <Text style={ui.caption}>See public repositories, contributions, pull requests and issues. Connect with the verified email you use for DevOS.</Text>
        <Text style={s.meta}>Read-only profile and email access. No private repository or write permission requested.</Text>
        {state.enabled ? <Action title="Connect GitHub" busy={busy} onPress={() => run("link")}/> :
          <Text style={s.meta}>GitHub is disabled on this server.</Text>}
      </View>)}
    </ScrollView>
  </SafeAreaView>;
}
