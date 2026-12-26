import { useRouter } from "expo-router";
import { Text, View } from "react-native";
import { Bars, EntryRow, GoalList, LinkButton, Meter, Page, s } from "../../components/daily";
import { duration, label, sum } from "../../lib/calendar";
import { useDaily } from "../../lib/daily";
import { colors, ui } from "../../ui";

export default function Today() {
  const query = useDaily("today");
  const router = useRouter();
  return <Page title="Today" query={query}>
    {day => {
      const minutes = sum(day.week);
      const target = day.targetCodingMinutes;
      return <>
        <View style={[ui.panel, s.highlight]}>
          <Text style={s.kicker}>{label(day.today, "day")}   /   {label(day.today)}</Text>
          <View style={s.row}>
            <View style={s.flex}>
              <Text style={s.meta}>Coding today</Text>
              <Text style={ui.title}>{duration(day.week.at(-1)?.minutes ?? 0)}</Text>
            </View>
            <View style={s.flex}>
              <Text style={s.meta}>DSA solved</Text>
              <Text style={ui.title}>{day.solved}</Text>
            </View>
          </View>
          <Bars days={day.week}/>
          <View style={[s.split, s.hair]}>
            <Text style={ui.label}>Last 7 days</Text>
            <Text style={ui.label}>{duration(minutes)}{target > 0 ? " / " + duration(target) : ""}</Text>
          </View>
          {target > 0 && <Meter value={minutes} target={target}/>}
          <View style={s.split}>
            <Text style={ui.label}>Problems solved</Text>
            <Text style={ui.label}>{day.solvedThisWeek}{day.targetDsaProblems > 0 ? " / " + day.targetDsaProblems : ""}</Text>
          </View>
          {day.targetDsaProblems > 0 && <Meter value={day.solvedThisWeek} target={day.targetDsaProblems} color={colors.success}/>}
        </View>
        <View>
          <GoalList goals={day.goals}/>
          <LinkButton title={day.goals.length ? "Manage goals →" : "Plan your day →"} onPress={() => router.navigate("/goals")}/>
        </View>
        <View style={ui.panel}>
          <View style={s.split}>
            <Text style={[s.heading, s.flex]}>Recent activity</Text>
            <LinkButton title="History →" onPress={() => router.navigate("/activity")}/>
          </View>
          {day.recent.length ? day.recent.map(entry => <EntryRow key={entry.id} entry={entry}/>) :
            <Text style={ui.caption}>Log your first coding session in Activity to start your weekly chart.</Text>}
        </View>
      </>;
    }}
  </Page>;
}
