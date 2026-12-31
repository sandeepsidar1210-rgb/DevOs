import { useState } from "react";
import { Linking, Pressable, Text, View } from "react-native";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { Problem } from "../../../shared/daily";
import {
  exampleFile, fileHint, parseFile, practiceChange, profileLink, resolutionHint, resolutions,
  sourceHint, stages, type Metrics, type PracticeChange, type Tracking,
} from "../../../shared/practice";
import { me } from "../lib/session";
import { request } from "../lib/daily";
import { label } from "../lib/calendar";
import { Action, colors, ui } from "../ui";
import { Choices, Field, LinkButton, Sheet, s } from "./daily";

function usePracticeSave() {
  const client = useQueryClient();
  const user = useQuery(me).data?.id ?? "";
  return useMutation({
    retry: false,
    mutationFn: async (data: PracticeChange) => {
      const parsed = practiceChange.safeParse(data);
      if (!parsed.success) throw new Error("Check your username or submission details.");
      await request(client, user, "practice", parsed.data);
    },
    onSettled: async () => {
      await Promise.all(["practice", "today"].map(name =>
        client.invalidateQueries({ queryKey: ["daily", user, name] })));
    },
  });
}

export function Notebook({ problem }: { problem: Problem }) {
  const [before, baseline] = useState({ learning: problem.learning, notes: problem.notes });
  const [editing, edit] = useState(before);
  const save = usePracticeSave();
  const changed = editing.notes !== before.notes || before.learning !== editing.learning;
  return <View style={ui.panel}>
    <Text style={s.kicker}>{problem.imported ? "Imported" : "Manual"}{problem.externalProblemId && " · #" + problem.externalProblemId}</Text>
    <Choices title="Learning status" values={stages} selected={editing.learning}
      pick={learning => edit({ ...editing, learning })}/>
    <Field title="Private notes" multiline maxLength={2000} value={editing.notes}
      onChangeText={notes => edit({ ...editing, notes })} placeholder="What would you try next time?"/>
    {save.error && <Text style={ui.error}>{save.error.message}</Text>}
    {save.isSuccess && !changed && <Text style={s.meta}>Saved</Text>}
    {changed && <Action title="Save notes and status" busy={save.isPending}
      onPress={() => save.mutate({ op: "journal", before, id: problem.id, data: editing }, {onSuccess:()=>baseline(editing)})}/>}
  </View>;
}

function Sources({ state, close, timeZone }: { state: Tracking; close: () => void; timeZone: string }) {
  const { profile, sources } = state;
  const [name, setName] = useState("");
  const [repo, setRepo] = useState("");
  const [raw, setRaw] = useState("");
  const [issue, setIssue] = useState("");
  const [format, show] = useState(false);
  const [confirm, ask] = useState(false);
  const [mode, resolve] = useState<(typeof resolutions)[number]>("Review");
  const save = usePracticeSave();
  const find = (value: string) => sources.find(r => r.name.toLowerCase() === value.trim().toLowerCase());
  function connect() {
    setIssue("");
    if (repo.trim() && !find(repo)) return setIssue("Choose one of your synced GitHub repositories.");
    save.mutate({op:"connect", username:name.trim(), repositoryId:find(repo)?.id ?? null});
  }
  function sync(remote: boolean) {
    if (!profile || save.isPending) return;
    setIssue("");
    try {
      const file = remote ? undefined : parseFile(raw);
      save.mutate({op:"sync", profileId:profile.id, resolution:mode, file}, {
        onSuccess: () => { setRaw(""); resolve("Review"); },
      });
    } catch (error) { setIssue((error as Error).message); }
  }
  const when = (iso:string) => new Date(iso).toLocaleString("en-US",{timeZone});
  return <Sheet title="LeetCode" close={close} busy={save.isPending}>
    <Text style={ui.caption}>{sourceHint}</Text>
    {!profile ? <>
      <Field title="LeetCode username" value={name} onChangeText={setName} autoCapitalize="none" autoCorrect={false} maxLength={40}/>
      <Text style={s.meta}>{fileHint}</Text>
      {sources.length ? <>
        <Field title="Repository (optional)" value={repo} onChangeText={setRepo} autoCapitalize="none" placeholder="Search your public repositories"/>
        {repo.length > 0 && !find(repo) && sources.filter(r => r.name.toLowerCase().includes(repo.toLowerCase())).slice(0,4)
          .map(r => <LinkButton key={r.id} title={r.name} onPress={() => setRepo(r.name)}/>)}
      </> : <Text style={s.meta}>Sync GitHub in Account to enable the repository option. Pasting works independently.</Text>}
      <Action title="Connect profile" busy={save.isPending} onPress={connect}/>
    </> : <>
      <View style={ui.panel}>
        <LinkButton title={"@" + profile.username + " ↗"} onPress={() => Linking.openURL(profileLink(profile.username))}/>
        <Text style={s.meta}>{profile.lastSuccess ? "Last successful sync · " + when(profile.lastSuccess) + " " + timeZone : "No successful imports yet."}</Text>
        {profile.repositoryId && <Text style={s.meta}>{sources.find(r=>r.id===profile.repositoryId)?.name ?? "Source unavailable"} / devos/leetcode.json</Text>}
      </View>
      <Choices title="Possible manual duplicates" values={resolutions} selected={mode} pick={resolve}/>
      <Text style={s.meta}>{resolutionHint[mode]}</Text>
      {profile.repositoryId && <Action title="Sync from GitHub" onPress={() => sync(true)} busy={save.isPending}/>}
      <View style={s.split}><Text style={s.heading}>Personal records</Text>
        <LinkButton title={format ? "Hide format" : "Show format"} onPress={()=>show(!format)}/></View>
      {format && <><Text style={s.meta}>Replace the example with your data. Use Accepted or Rejected, an ISO timestamp with zone and up to 50 submissions per batch. Minutes and language are optional.</Text>
        <Text selectable style={s.meta}>{exampleFile(profile.username)}</Text></>}
      <Field title="Paste JSON · no credentials or code" multiline autoCapitalize="none" autoCorrect={false} value={raw} onChangeText={setRaw} placeholder="Your submission document"/>
      <Action title="Sync pasted records" busy={save.isPending} onPress={() => sync(false)}/>
      {confirm ? <>
        <Text style={ui.caption}>Disconnect this source? Your problems, attempts and notes will stay.</Text>
        <Action title="Confirm disconnect" busy={save.isPending} onPress={() => save.mutate({op:"disconnect",profileId:profile.id},{onSuccess:()=>{ask(false);setRaw("");setRepo("");setIssue("");}})}/>
        <LinkButton title="Cancel" onPress={()=>ask(false)}/>
      </> : <LinkButton title="Disconnect profile" onPress={()=>ask(true)} disabled={save.isPending}/>}
    </>}
    {(issue || save.error) && <Text accessibilityRole="alert" style={ui.error}>{issue || save.error?.message}</Text>}
    <Text style={s.heading}>Sync history</Text>
    {!state.history.length && <Text style={s.meta}>Successful imports and errors will appear here.</Text>}
    {state.history.map(event=><View key={event.id} style={[s.hair,s.gap]}>
      <Text style={event.success?s.body:ui.error}>{event.message}</Text>
      <Text style={s.meta}>{when(event.at)} · {timeZone}</Text>
    </View>)}
  </Sheet>;
}

export function Insights({ data, tracking, timeZone }: {data:Metrics;tracking:Tracking;timeZone:string}) {
  const [open, toggle] = useState(false);
  const [source, manage] = useState(false);
  const peak = Math.max(1,...data.days.map(d=>d.count));
  return <>
    <View style={[ui.panel,s.highlight]}>
      <View style={s.split}><Text style={s.kicker}>Your log · 7 days</Text>
        <LinkButton title={tracking.profile?"LeetCode →":"Connect LeetCode"} onPress={()=>manage(true)}/></View>
      <View style={s.row}>
        {[[data.today,"Today"],[data.weekly,"7 days"],[data.streak,"Day streak"]].map(([value,title])=>
          <View key={title} style={s.flex}><Text style={s.number}>{value}</Text><Text style={s.meta}>{title}</Text></View>)}
      </View>
      <Text style={s.meta}>{data.insight}</Text>
      <View style={s.row}>{Object.entries(data.difficulty).map(([key,v],i)=>
        <Text key={key} style={[s.meta,s.flex,{color:[colors.success,"#FBBF79","#FF8EA3",colors.quiet][i]}]}>{key} · {v}</Text>)}</View>
      <Pressable accessibilityRole="button" accessibilityState={{expanded:open}} onPress={()=>toggle(!open)} style={s.small}>
        <Text style={ui.label}>{open?"Hide breakdown ↑":"Activity, topics & submissions ↓"}</Text>
      </Pressable>
    </View>
    {open && <View style={ui.panel}>
      <Text style={s.heading}>Solving activity</Text>
      <Text style={s.meta}>Daily distinct solves · best streak {data.best} days</Text>
      <View style={s.row}>{data.days.map(d=><View key={d.date} style={[s.flex,s.gap,{alignItems:"center"}]}>
        <Text style={s.meta}>{d.count}</Text>
        <View style={{height:56,width:"70%",justifyContent:"flex-end",backgroundColor:"#293047",borderRadius:5}}>
          <View style={{height:56*d.count/peak,backgroundColor:colors.success,borderRadius:5}}/>
        </View>
        <Text style={s.meta}>{label(d.date,"day").slice(0,2)}</Text><Text style={ui.label}>{d.total}</Text>
      </View>)}</View>
      <Text style={s.meta}>Bottom row · all-time solved through each day</Text>
      <Text style={s.heading}>Topics</Text>
      <Text style={ui.caption}>{data.topics.map(t=>t.topic+" · "+t.count).join("     ")||"Solve a tagged problem to see coverage."}</Text>
      {!!data.repositoryActivity?.length && <>
        <Text style={s.heading}>Recent GitHub solves</Text>
        {data.repositoryActivity.map(item => <Text key={item.id} style={s.meta}>{item.date} / {item.title}</Text>)}
      </>}
      <Text style={s.heading}>Imported submissions</Text>
      {!data.recent.length && <Text style={s.meta}>No submissions imported yet.</Text>}
      {data.recent.map(item=><View key={item.externalId} style={s.hair}>
        <Text style={s.body}>{item.title}</Text>
        <Text style={s.meta}>{item.accepted?"Accepted":"Rejected"} · {item.language && item.language+" · "}{new Date(item.submittedAt).toLocaleString("en-US",{timeZone})}</Text>
      </View>)}
    </View>}
    {source && <Sources state={tracking} timeZone={timeZone} close={()=>manage(false)}/>}
  </>;
}
