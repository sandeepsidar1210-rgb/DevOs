import { RepositoryReview } from "../../components/repository-review";
import { ProgressSummary } from "../../components/progress";
import { Insights, Notebook } from "../../components/practice";
import { sourceName } from "../../../../shared/practice";
import { useState } from "react";
import { Linking, Pressable, Text, View } from "react-native";
import type { Attempt, Problem } from "../../../../shared/daily";
import { attemptOutcomes, difficulties, matchesProblem, platforms, problemStatuses } from "../../../../shared/options";
import { Choices, Field, LinkButton, Page, Sheet, s } from "../../components/daily";
import { formKey, useDaily, useWrite } from "../../lib/daily";
import { label } from "../../lib/calendar";
import { Action, colors, ui } from "../../ui";

type Draft = { date: string; problem?: Problem; attempt?: Attempt };
function Editor({ draft, close }: { draft: Draft; close: () => void }) {
  const { problem, attempt } = draft;
  const write = useWrite("dsa");
  const [requestId] = useState(formKey);
  const [title, setTitle] = useState("");
  const [platform, setPlatform] = useState<Problem["platform"]>("LeetCode");
  const [difficulty, setDifficulty] = useState<(typeof difficulties)[number]>("Easy");
  const [topics, setTopics] = useState("");
  const [url, setUrl] = useState("");
  const [date, setDate] = useState(attempt?.date ?? draft.date);
  const [time, setTime] = useState(attempt?.timeMinutes.toString() ?? "");
  const [outcome, setOutcome] = useState<Attempt["outcome"]>(attempt?.outcome ?? "Not solved");

  function submit() {
    const data = { date: date.trim(), outcome, timeMinutes: time.trim() ? Number(time) : 0 };
    if (attempt) {
      const before = { date: attempt.date, outcome: attempt.outcome, timeMinutes: attempt.timeMinutes };
      return write.save({ op: "edit", id: attempt.id, before, data }, close);
    }
    if (problem) return write.save({ op: "attempt", id: problem.id, requestId, data }, close);
    return write.save({ op: "log", requestId, data: { ...data, title, platform, difficulty, topics: topics.split(","), url } }, close);
  }
  const heading = attempt ? "Edit attempt" : problem ? "New attempt" : "Log a problem";
  return <Sheet title={heading} close={close} busy={write.busy}>
    {problem ? <Text style={s.heading}>{problem.title}</Text> : <>
      <Field title="Problem title" value={title} onChangeText={setTitle} placeholder="Two Sum"/>
      <Choices title="Platform" selected={platform} values={platforms} pick={setPlatform}/>
      <Choices title="Difficulty" selected={difficulty} values={difficulties} pick={setDifficulty}/>
      <Field title="Topics (comma-separated)" value={topics} onChangeText={setTopics} placeholder="Arrays, Hash table"/>
      <Field title="Problem URL (optional)" autoCapitalize="none" keyboardType="url" value={url} onChangeText={setUrl}/>
    </>}
    <Choices title="Outcome" selected={outcome} values={attemptOutcomes} pick={setOutcome}/>
    <Field title="Date (YYYY-MM-DD)" value={date} onChangeText={setDate}/>
    <Field title="Time in minutes" value={time} onChangeText={setTime} keyboardType="number-pad" placeholder="0"/>
    {write.error && <Text accessibilityRole="alert" style={ui.error}>{write.error}</Text>}
    <Action title={attempt ? "Save changes" : "Record attempt"} busy={write.busy} onPress={submit}/>
  </Sheet>;
}

function Status({ problem }: { problem: Problem }) {
  const color = problem.status === "Solved" ? colors.success : problem.revisit ? "#FFBF80" : colors.quiet;
  return <View style={{ borderRadius: 10, paddingHorizontal: 9, paddingVertical: 5, backgroundColor: color + "1F" }}>
    <Text style={[s.meta, { color, fontWeight: "600" }]}>{problem.status}</Text>
  </View>;
}

function Details({ problem, edit, close }: {
  problem: Problem; edit: (attempt?: Attempt) => void; close: () => void;
}) {
  const write = useWrite("dsa");
  return <Sheet title="Problem details" close={close} busy={write.busy}>
    <View style={[ui.panel, s.highlight]}>
      <View style={s.split}><Text style={s.kicker}>{problem.platform}</Text><Status problem={problem}/></View>
      <Text style={s.heading}>{problem.title}</Text>
      <Text style={ui.caption}>{[problem.difficulty, ...problem.topics].join(" · ")}</Text>
      {problem.url?.startsWith("https://") && <LinkButton title={"Open on " + problem.platform + " ↗"} onPress={() => Linking.openURL(problem.url!)}/>}
      <View style={[s.row, s.hair]}>
        <View style={s.flex}><Text style={s.meta}>Total practice</Text>
          <Text style={s.heading}>{problem.attempts.some(a=>a.submission?.minutesKnown!==false && (!a.repository || a.timeMinutes > 0)) ? problem.attempts.reduce((sum, attempt) => sum + attempt.timeMinutes, 0)+" min" : "—"}</Text></View>
        <View style={s.flex}><Text style={s.meta}>Last attempt</Text>
          <Text style={ui.label}>{problem.attempts.length ? label(problem.attempts[0].date) : "None"}</Text></View>
      </View>
      <LinkButton title={problem.revisit ? "Clear revisit flag" : "Mark for revisit"} disabled={write.busy}
        onPress={() => write.save({ op: "revisit", id: problem.id, revisit: !problem.revisit })}/>
      {write.error && <Text accessibilityRole="alert" style={ui.error}>{write.error}</Text>}
    </View>
    <Action title="Add attempt" onPress={() => edit()} busy={write.busy}/>
    <Notebook key={problem.id} problem={problem}/>
    <Text style={s.heading}>Attempts · {problem.attempts.length}</Text>
    {problem.attempts.map(attempt => <View key={attempt.id} style={[s.row, s.hair]}>
      <View style={s.flex}>
        <Text style={s.body}>{attempt.outcome}</Text>
        <Text style={s.meta}>{attempt.repository ? "GitHub solution / " : ""}{label(attempt.date)} · {(attempt.repository && !attempt.timeMinutes) || attempt.submission?.minutesKnown===false?"No duration":attempt.timeMinutes+" min"}</Text>
        {attempt.submission && <Text style={s.meta}>{sourceName(attempt.submission.origin)} · #{attempt.submission.externalId} · {attempt.submission.accepted?"Accepted":"Rejected"}</Text>}
      </View>
      <LinkButton title="Edit" hint={"Edit " + attempt.outcome + " on " + attempt.date}
        disabled={write.busy} onPress={() => edit(attempt)}/>
    </View>)}
  </Sheet>;
}

export default function Dsa() {
  const query = useDaily("practice");
  const [selected, select] = useState<string>();
  const [draft, setDraft] = useState<Draft>();
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("All");
  const [difficulty, setDifficulty] = useState("All");
  const [platform, setPlatform] = useState("All");
  const [filters, toggle] = useState(false);
  const [limit, setLimit] = useState(30);
  const data = query.data;
  const active = data?.problems.find(p => p.id === selected);
  const visible = data?.problems.filter(p => matchesProblem(p, p.status, { query: search, status, difficulty, platform })) ?? [];
  return <>
    <Page title="DSA" query={query} action={<LinkButton title="+ Problem" onPress={() => data && setDraft({ date: data.today })}/>}>
      {snapshot => <>
        <Insights data={snapshot.metrics} tracking={snapshot.tracking} timeZone={snapshot.timeZone}/>
        <RepositoryReview/>
        <ProgressSummary label="Problem progress" caption="solved" value={snapshot.solved} total={snapshot.problems.length}/>
        {snapshot.problems.length === 0 ? <Text style={ui.caption}>Add a problem with your first attempt. You can keep practicing it here.</Text> : <>
          <Field title="Search problems" value={search} onChangeText={setSearch} placeholder="Title or topic" autoCorrect={false}/>
          <View style={s.split}>
            <Text style={s.meta}>{visible.length} results</Text>
            <LinkButton title={filters ? "Hide filters" : "Filters · " + [status, difficulty, platform].filter(f => f !== "All").length}
              onPress={() => toggle(!filters)}/>
          </View>
          {[status, difficulty, platform].some(value => value !== "All") && <View style={s.split}>
            <Text style={[s.meta, s.flex]}>{[status, difficulty, platform].filter(value => value !== "All").join("  ·  ")}</Text>
            <LinkButton title="Reset" onPress={() => { setDifficulty("All"); setStatus("All"); setPlatform("All"); }}/>
          </View>}
          {filters && <View style={ui.panel}>
            <Choices title="Status" values={["All", ...problemStatuses]} selected={status} pick={setStatus}/>
            <Choices title="Difficulty" values={["All", ...difficulties, "Unknown"]} selected={difficulty} pick={setDifficulty}/>
            <Choices title="Platform" values={["All", ...platforms]} selected={platform} pick={setPlatform}/>
          </View>}
          {visible.length === 0 && <Text style={ui.caption}>Try a different title, topic or filter.</Text>}
          {visible.slice(0, limit).map(problem => <Pressable key={problem.id} accessibilityRole="button"
            onPress={() => select(problem.id)} style={({ pressed }) => [ui.panel, pressed && s.muted]}>
            <View style={s.split}>
              <Text style={[s.body, s.flex]}>{problem.title}</Text>
              <Status problem={problem}/>
            </View>
            <Text style={s.meta}>{problem.platform} · {problem.difficulty} · {problem.attempts.length} {problem.attempts.length === 1 ? "attempt" : "attempts"}</Text>
            <Text style={s.meta}>{problem.learning} · {problem.imported?"Imported":"Manual"}{problem.externalProblemId && " · #"+problem.externalProblemId}</Text>
            {problem.topics.length > 0 && <Text style={[s.meta, { color: "#BBB1FA" }]} numberOfLines={1}>{problem.topics.slice(0, 4).join("   /   ")}</Text>}
          </Pressable>)}
          {visible.length > limit && <LinkButton title="Show more" onPress={() => setLimit(limit + 30)}/>}
        </>}
      </>}
    </Page>
    {draft ? <Editor draft={draft} close={() => setDraft(undefined)}/> :
      active && data && <Details problem={active} close={() => select(undefined)}
        edit={attempt => setDraft({ date: data.today, problem: active, attempt })}/>}
  </>;
}
