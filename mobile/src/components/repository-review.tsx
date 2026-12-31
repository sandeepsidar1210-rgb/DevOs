import { useState } from "react";
import { Text, View } from "react-native";
import { syncFeedback, completion, levels, reviewDraft, type Candidate } from "../../../shared/repository";
import { useDaily, useWrite } from "../lib/daily";
import { Action, ui } from "../ui";
import { Choices, Field, LinkButton, Sheet, s } from "./daily";

type Write = ReturnType<typeof useWrite<"repository">>;

function Review({ item, version, write }: { item: Candidate; version: string; write: Write }) {
  const [draft, edit] = useState(() => reviewDraft(item));
  const [invalid, setInvalid] = useState(false);
  function confirm() {
    const input = completion(version, item, draft);
    setInvalid(!input.success);
    if (input.success) void write.save(input.data);
  }
  return <View style={ui.panel}>
    <Text style={s.kicker}>{item.match} · {item.languages.join(" + ")}</Text>
    {item.paths.map(path => <Text key={path} style={s.meta}>{path}</Text>)}
    {item.match === "Ambiguous" && <Text style={ui.caption}>Check for duplicates or conflicting names before confirming.</Text>}
    {item.solved && <Text style={ui.caption}>Already solved. Keep the existing solve or correct the title if this is a different problem.</Text>}
    <Field title="Problem title" maxLength={200} value={draft.title} onChangeText={title => edit({ ...draft, title })}/>
    <Choices title="Difficulty" values={levels} selected={draft.difficulty ?? ""}
      pick={value => edit({ ...draft, difficulty: levels.find(d => d === value) ?? null })}/>
    <Field title="Solve date" placeholder="YYYY-MM-DD" maxLength={10}
      value={draft.date} onChangeText={date => edit({ ...draft, date })}/>
    <Field title="Minutes tracked" keyboardType="number-pad" placeholder="0 if none tracked" maxLength={4}
      value={draft.minutes} onChangeText={minutes => edit({ ...draft, minutes })}/>
    {invalid && <Text accessibilityRole="alert" style={ui.error}>Check the title, difficulty, date and whole minutes.</Text>}
    <Action title="Confirm solved" busy={write.busy} onPress={confirm}/>
    <LinkButton title={item.solved ? "Keep existing solve" : "Skip without logging"} disabled={write.busy}
      onPress={() => write.save({ op: "skip", key: item.key, version })}/>
  </View>;
}

export function RepositoryReview() {
  const query = useDaily("repository");
  const write = useWrite("repository");
  const [open, show] = useState(false);
  const [confirm, ask] = useState(false);
  const [index, select] = useState(0);
  const data = query.data;
  if (query.isError) return <View style={ui.panel}>
    <Text style={ui.caption}>Could not load repository review.</Text>
    <LinkButton title="Retry" onPress={() => query.refetch()}/>
  </View>;
  if (!data?.available) return null;
  const position = Math.min(index, data.pending.length - 1);
  const item = data.pending[position];
  const close = () => { show(false); ask(false); write.reset(); };
  const version = data.version;
  return <>
    <View style={[ui.panel, s.split]}>
      <View style={s.flex}>
        <Text style={s.kicker}>Private GitHub</Text>
        <Text style={s.body}>{data.automation === "failed" ? "Sync needs attention" : data.automation === "processing" ? "Syncing..." : version ? data.pending.length + " to review" : "DSA repository"}</Text>
      </View>
      <LinkButton title={version ? "Review" : "Set up"} onPress={() => show(true)}/>
    </View>
    {open && <Sheet title="Repository review" close={close} busy={write.busy}>
      <Text style={s.body}>{data.name}</Text>
      <Text style={s.meta}>{syncFeedback(data.automation)}</Text>
      {data.lastSync && <Text style={s.meta}>Last sync {new Date(data.lastSync).toLocaleString()} · {data.head}{"\n"}{data.summary}</Text>}
      <Action title={version ? "Sync changes" : "Scan repository"} busy={write.busy}
        onPress={() => write.save({ op: "scan", version }, () => select(0))}/>
      {version && <>
        <View style={s.split}>
          <LinkButton title="Previous" disabled={write.busy || position <= 0} onPress={() => select(position - 1)}/>
          <Text style={s.meta}>{position + 1} of {data.pending.length}</Text>
          <LinkButton title="Next" disabled={write.busy || position + 1 >= data.pending.length} onPress={() => select(position + 1)}/>
        </View>
        {item ? <Review key={version + item.key} item={item} version={version} write={write}/> :
          <Text style={ui.caption}>No new solutions to review.</Text>}
        <Text style={s.meta}>{data.reviewed} reviewed</Text>
      </>}
      {write.error && <Text style={ui.error} accessibilityRole="alert">{write.error}</Text>}
      {version && (confirm ? <>
        <Text style={ui.caption}>Remove the queue and checkpoint? Your DSA log stays intact.</Text>
        <LinkButton title="Remove queue" disabled={write.busy} onPress={() => write.save({ op: "disconnect", version }, close)}/>
        <LinkButton title="Cancel" onPress={() => ask(false)}/>
      </> : <LinkButton title="Disconnect repository" disabled={write.busy} onPress={() => ask(true)}/>)}
    </Sheet>}
  </>;
}
