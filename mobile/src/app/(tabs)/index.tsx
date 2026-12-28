import { useRouter } from "expo-router";
import { Text, View } from "react-native";
import { Bars, EntryRow, GoalList, LinkButton, Meter, Page, s } from "../../components/daily";
import { GitHubCard } from "../../components/github-card";
import { duration, label, sum } from "../../lib/calendar";
import { useDaily } from "../../lib/daily";
import { colors, ui } from "../../ui";

export default function Today() {
  const query = useDaily("today");
  const router = useRouter();
  return <Page title="Today" query={query} action={query.data &&
    <Text style={s.meta}>{label(query.data.today, "day")} · {label(query.data.today)}</Text>}>
    {day => {
      const minutes = sum(day.week);
      const target = day.targetCodingMinutes;
      const done = day.goals.filter(goal => goal.completed).length;
      return <>
        <View style={[ui.panel, s.highlight]}>
          <View style={s.split}>
            <Text style={s.kicker}>Coding today</Text>
            <LinkButton title="Activity →" onPress={() => router.navigate("/activity")}/>
          </View>
          <View style={[s.row, { alignItems: "flex-end", flexWrap: "wrap" }]}>
            <Text style={[ui.title, { fontSize: 41, fontVariant: ["tabular-nums"] }]}>{duration(day.week.at(-1)?.minutes ?? 0)}</Text>
            <Text style={[s.meta, { paddingBottom: 5 }]}>{duration(minutes)} in 7 days</Text>
          </View>
          <Bars days={day.week}/>
          {target > 0 && <View style={s.gap}>
            <View style={s.split}><Text style={s.meta}>7-day target · {duration(target)}</Text>
              <Text style={ui.label}>{Math.round(minutes / target * 100)}%</Text></View>
            <Meter value={minutes} target={target}/>
          </View>}
        </View>
        <View style={[s.row, { alignItems: "stretch" }]}>
          <View style={[ui.panel, s.flex, { padding: 15 }]}>
            <Text style={s.kicker}>Goals</Text>
            <Text style={s.number}>{done} / {day.goals.length}</Text>
            <Text style={s.meta}>Done today</Text>
            <Meter value={done} target={day.goals.length} color={colors.success}/>
          </View>
          <View style={[ui.panel, s.flex, { padding: 15 }]}>
            <LinkButton title="DSA · 7 days →" onPress={() => router.navigate("/dsa")}/>
            <Text style={s.number}>{day.solvedThisWeek}{day.targetDsaProblems > 0 ? " / " + day.targetDsaProblems : ""}</Text>
            <Text style={s.meta}>{day.solved} solved overall</Text>
            {day.targetDsaProblems > 0 && <Meter value={day.solvedThisWeek} target={day.targetDsaProblems} color="#76B5FF"/>}
          </View>
        </View>
        <GoalList goals={day.goals} open={() => router.navigate("/goals")}/>
        <GitHubCard/>
        <View style={ui.panel}>
          <View style={s.split}>
            <Text style={[s.heading, s.flex]}>Recent activity</Text>
            <LinkButton title="History →" onPress={() => router.navigate("/activity")}/>
          </View>
          {day.recent.length ? day.recent.map(entry => <EntryRow key={entry.id} entry={entry}/>) :
            <Text style={ui.caption}>Log a coding session in Activity to start your weekly chart.</Text>}
        </View>
      </>;
    }}
  </Page>;
}
