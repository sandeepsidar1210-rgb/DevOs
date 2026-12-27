import { useState } from "react";
import { Text, View } from "react-native";
import { ACTIVITY_CATEGORIES } from "../../../../shared/options";
import type { Daily, TimeEntry } from "../../../../shared/daily";
import { Bars, categoryName, Choices, DateNav, EntryRow, Field, LinkButton, Page, Sheet, s } from "../../components/daily";
import { formKey, useDaily, useWrite } from "../../lib/daily";
import { duration, label, shift, totals, weeks } from "../../lib/calendar";
import { Action, colors, ui } from "../../ui";

type Draft = { date: string; entry?: TimeEntry; projects: Daily["activity"]["projects"] };
function Editor({ draft: { date, entry, projects }, close }: { draft: Draft; close: () => void }) {
  const [requestId] = useState(formKey);
  const [when, setWhen] = useState(entry?.date ?? date);
  const [minutes, setMinutes] = useState(entry?.minutes.toString() ?? "");
  const [note, setNote] = useState(entry?.note ?? "");
  const [project, setProject] = useState(entry?.project?.id ?? "");
  const [category, setCategory] = useState<TimeEntry["category"]>(entry?.category ?? "projects");
  const write = useWrite("activity");
  function submit() {
    const data = { date: when.trim(), minutes: Number(minutes), note, category, projectId: project || null };
    if (!entry) return write.save({ op: "create", data, requestId }, close);
    const before = { date: entry.date, minutes: entry.minutes, note: entry.note, category: entry.category, projectId: entry.project?.id ?? null };
    return write.save({ op: "edit", id: entry.id, data, before }, close);
  }
  return <Sheet title={entry ? "Edit session" : "Log coding time"} close={close} busy={write.busy}>
    <Field title="Date (YYYY-MM-DD)" value={when} onChangeText={setWhen}/>
    <Field title="Minutes" value={minutes} placeholder="45" keyboardType="number-pad" onChangeText={setMinutes}/>
    <Choices title="Category" selected={category} values={ACTIVITY_CATEGORIES} pick={setCategory} display={categoryName}/>
    <Field title="Note (optional)" value={note} onChangeText={setNote} placeholder="What did you work on?"/>
    {projects.length > 0 && <Choices title="Project (optional)" selected={project} pick={setProject}
      values={["", ...projects.map(p => p.id)]} display={id => projects.find(p => p.id === id)?.name ?? "None"}/>}
    {write.error && <Text accessibilityRole="alert" style={ui.error}>{write.error}</Text>}
    <Action title={entry ? "Save changes" : "Log time"} busy={write.busy} onPress={submit}/>
  </Sheet>;
}

const ramp = ["#262A3C", "#433D78", "#6960B5", "#9A8BFF", "#51DBB4"];
function Heatmap({ days }: { days: Daily["activity"]["days"] }) {
  const active = days.filter(d => d.minutes > 0).length;
  return <View style={ui.panel}>
    <View style={s.split}><Text style={s.heading}>Consistency</Text><Text style={s.meta}>13 weeks</Text></View>
    <View style={s.row}>
      <Text style={s.number}>{active} / {days.length}</Text>
      <Text style={[s.meta, s.flex]}>active {active === 1 ? "day" : "days"} since {label(days[0].date)}</Text>
    </View>
    <View style={{ flexDirection: "row", gap: 4 }} accessible accessibilityLabel={active + " active days in the last 13 weeks"}>
      <View style={{ justifyContent: "space-between" }}>
        {["M", "W", "F", "S"].map(day => <Text style={[s.meta, { fontSize: 11 }]} key={day}>{day}</Text>)}
      </View>
      {weeks(days).map((column, i) => <View key={i} style={[s.flex, { gap: 5 }]}>
        {column.map((day, j) => {
          const m = day?.minutes ?? 0;
          const shade = m >= 120 ? 4 : m >= 60 ? 3 : m >= 30 ? 2 : m > 0 ? 1 : 0;
          return <View key={j} style={{ aspectRatio: 1, width: "100%", borderRadius: 4, backgroundColor: day ? ramp[shade] : "transparent" }}/>;
        })}
      </View>)}
    </View>
    <View style={s.row}>
      <Text style={s.meta}>0m</Text>
      {ramp.map(color => <View key={color} style={{ width: 13, height: 13, borderRadius: 3, backgroundColor: color }}/>)}
      <Text style={s.meta}>2h+</Text>
    </View>
  </View>;
}

export default function Activity() {
  const [day, setDay] = useState<string>();
  const [draft, setDraft] = useState<Draft>();
  const query = useDaily("activity", day);
  return <>
    <Page title="Activity" query={query} action={<LinkButton title="+ Log time" onPress={() => {
      if (query.data) setDraft({ date: query.data.date, projects: query.data.projects });
    }}/>}>
      {data => {
        const { daily, weekly, monthly } = totals(data.days);
        const change = (value: string) => setDay(value >= data.today ? undefined : value);
        return <>
          <DateNav date={data.date} today={data.today} change={change}/>
          <View style={[ui.panel, s.highlight]}>
            <Text style={s.kicker}>Coding time  /  {label(data.date, "day")}</Text>
            <Text style={ui.title}>{duration(daily)}</Text>
            <View style={s.row}>
              <View style={s.flex}><Text style={s.meta}>Last 7 days</Text><Text style={s.heading}>{duration(weekly)}</Text></View>
              <View style={s.flex}><Text style={s.meta}>{label(data.date, "month")} to date</Text><Text style={s.heading}>{duration(monthly)}</Text></View>
            </View>
            <Bars days={data.days.slice(-7)}/>
          </View>
          <Heatmap days={data.days}/>
          <View style={ui.panel}>
            <Text style={s.heading}>Session history</Text>
            <Text style={s.meta}>{label(shift(data.date, -6))} – {label(data.date)}</Text>
            {data.entries.length === 0 && <Text style={ui.caption}>No sessions this week. Log coding time or look back a week.</Text>}
            {data.entries.map(entry => <EntryRow key={entry.id} entry={entry}
              edit={() => setDraft({ entry, date: entry.date, projects: data.projects })}/>)}
            <View style={s.split}>
              <LinkButton title="← Earlier" disabled={data.date < "2000-01-08"} onPress={() => change(shift(data.date, -7))}/>
              <Text style={[s.meta, { color: colors.success }]}>{data.entries.length} {data.entries.length === 1 ? "log" : "logs"}</Text>
              <LinkButton title="Later →" disabled={data.date >= data.today} onPress={() => change(shift(data.date, 7))}/>
            </View>
          </View>
        </>;
      }}
    </Page>
    {draft && <Editor draft={draft} close={() => setDraft(undefined)}/>}
  </>;
}
