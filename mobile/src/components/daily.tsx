import { useState, type ReactNode } from "react";
import { Skeleton } from "./skeleton";
import { KeyboardAvoidingView, Modal, Platform, Pressable, RefreshControl,
  ScrollView, StyleSheet, Text, TextInput, View, type TextInputProps } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import type { UseQueryResult } from "@tanstack/react-query";
import { Action, colors as c, ui } from "../ui";
import { duration, label, shift } from "../lib/calendar";
import type { Goal, TimeEntry } from "../../../shared/daily";
import { useWrite } from "../lib/daily";

export const s = StyleSheet.create({
  wrap: { paddingHorizontal: 18, paddingTop: 18, paddingBottom: 34, gap: 15, maxWidth: 660, width: "100%", alignSelf: "center", flexGrow: 1 },
  row: { flexDirection: "row", alignItems: "center", gap: 10 },
  split: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  flex: { flex: 1 }, gap: { gap: 10 },
  kicker: { fontWeight: "700", fontSize: 11, color: "#B2A8FF", letterSpacing: 1.6, textTransform: "uppercase" },
  heading: { fontWeight: "700", color: c.ink, fontSize: 19, letterSpacing: -0.45 },
  number: { fontWeight: "700", fontSize: 25, color: c.ink, letterSpacing: -0.8, fontVariant: ["tabular-nums"] },
  meta: { fontSize: 13, lineHeight: 19, color: c.quiet },
  body: { fontSize: 16, lineHeight: 22, fontWeight: "500", color: c.ink },
  hair: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: "#33394A", paddingTop: 10 },
  highlight: { backgroundColor: "#181B32", borderColor: "#343859" },
  small: { paddingHorizontal: 12, minHeight: 44, minWidth: 44, borderRadius: 14, alignItems: "center", justifyContent: "center" },
  option: { borderRadius: 12, minHeight: 44, justifyContent: "center", paddingHorizontal: 12, backgroundColor: "#181F2E", borderWidth: 1, borderColor: c.line },
  active: { backgroundColor: "#2D2950", borderColor: c.accent },
  muted: { opacity: 0.55 },
  track: { backgroundColor: "#303248", height: 6, borderRadius: 6, overflow: "hidden" },
  check: { width: 25, height: 25, borderWidth: 1.5, borderRadius: 9, borderColor: "#747F98", alignItems: "center", justifyContent: "center" },
  checked: { borderColor: c.success, backgroundColor: c.success },
  center: { flexGrow: 1, justifyContent: "center", gap: 16, alignItems: "stretch" },
  sheet: { paddingBottom: 60, gap: 20 },
});

export function LinkButton({ title, onPress, disabled, hint }: {
  title: string; onPress: () => void; disabled?: boolean; hint?: string;
}) {
  return <Pressable accessibilityRole="button" accessibilityLabel={hint ?? title} onPress={onPress} disabled={disabled}
    style={({ pressed }) => [s.small, (pressed || disabled) && s.muted]}>
    <Text style={[ui.label, { color: "#B4ABFF" }]}>{title}</Text>
  </Pressable>;
}

export function Page<T extends { timeZone: string; today: string }>({ title, query, children, action }: {
  title: string; query: UseQueryResult<T>; children: (data: T) => ReactNode; action?: ReactNode;
}) {
  const [pulling, setPulling] = useState(false);
  async function refresh() {
    setPulling(true);
    try { await query.refetch(); } finally { setPulling(false); }
  }
  return <SafeAreaView edges={["top", "left", "right"]} style={ui.page}>
    <ScrollView contentContainerStyle={s.wrap} keyboardShouldPersistTaps="handled"
      refreshControl={<RefreshControl refreshing={pulling} onRefresh={refresh} tintColor={c.accent} colors={[c.accent]}/>}>
      <View style={s.split}>
        <View style={[s.flex, { gap: 5 }]}>
          <Text style={s.kicker}>DevOS   /   {query.data?.timeZone ?? "Workspace"}</Text>
          <Text accessibilityRole="header" style={ui.title}>{title}</Text>
        </View>
        {query.data && action}
      </View>
      {query.isError && <View style={ui.panel}>
        <Text accessibilityRole="alert" style={ui.error}>{query.data ? "Showing your last update." : "Couldn’t load " + title + "."} Check your connection.</Text>
        <Action title="Retry" busy={query.isFetching} onPress={refresh}/>
      </View>}
      {query.data ? children(query.data) : query.isPending ?
        <Skeleton/> : null}
    </ScrollView>
  </SafeAreaView>;
}

export function Sheet({ title, close, busy, children }: {
  title: string; close: () => void; busy?: boolean; children: ReactNode;
}) {
  return <Modal visible transparent={false} animationType="slide" onRequestClose={() => { if (!busy) close(); }}>
    <SafeAreaView style={ui.page}>
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : "height"} style={s.flex}>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={[s.wrap, s.sheet]}>
          <View style={s.split}>
            <Text accessibilityRole="header" style={[s.heading, s.flex]}>{title}</Text>
            <LinkButton title="Close" disabled={busy} onPress={close}/>
          </View>
          {children}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  </Modal>;
}

export function Field({ title, ...props }: TextInputProps & { title: string }) {
  return <View style={s.gap}>
    <Text style={ui.label}>{title}</Text>
    <TextInput accessibilityLabel={title} placeholderTextColor="#848EA4" selectionColor={c.accent}
      style={ui.input} {...props}/>
  </View>;
}

export function Choices<T extends string>({ values, selected, pick, title, display }: {
  values: readonly T[]; selected: T; pick: (value: T) => void; title: string; display?: (value: T) => string;
}) {
  return <View style={s.gap}>
    <Text style={ui.label}>{title}</Text>
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 7 }}>
      {values.map(value => <Pressable accessibilityRole="radio" accessibilityState={{ checked: value === selected }}
        key={value} onPress={() => pick(value)} style={({ pressed }) => [s.option, value === selected && s.active, pressed && s.muted]}>
        <Text style={[ui.label, { fontSize: 14, color: value === selected ? "#D8D3FF" : "#C3CADD" }]}>
          {display ? display(value) : value}
        </Text>
      </Pressable>)}
    </View>
  </View>;
}

export function DateNav({ date, today, change, future = false }: {
  date: string; today: string; change: (day: string) => void; future?: boolean;
}) {
  return <View style={[s.split, { borderRadius: 16, backgroundColor: c.surface, padding: 4 }]}>
    <LinkButton title="←" hint="Previous day" disabled={date <= "2000-01-01"} onPress={() => change(shift(date, -1))}/>
    <Pressable accessibilityLabel="Return to today" accessibilityRole="button" onPress={() => change(today)}
      style={{ alignItems: "center", justifyContent: "center", minHeight: 48, flex: 1 }}>
      <Text style={ui.label}>{label(date, "day")}, {label(date)}</Text>
      <Text style={s.meta}>{today === date ? "Today" : "Back to today"}</Text>
    </Pressable>
    <LinkButton title="→" hint="Next day" disabled={!future && date >= today} onPress={() => change(shift(date, 1))}/>
  </View>;
}

export function Meter({ value, target, color = c.accent }: { value: number; target: number; color?: string }) {
  const percent = target ? Math.min(100, Math.round(100 * value / target)) : 0;
  return <View accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: percent }} style={s.track}>
    <View style={{ width: `${percent}%`, height: "100%", backgroundColor: color, borderRadius: 6 }}/>
  </View>;
}

export function GoalList({ goals, edit, open }: { goals: Goal[]; open?: () => void; edit?: (goal: Goal) => void }) {
  const write = useWrite("goals");
  const count = goals.filter(goal => goal.completed).length;
  return <View style={ui.panel}>
    <View style={s.split}><Text style={s.heading}>Daily goals</Text>{open ? <LinkButton title={goals.length ? "Manage →" : "Plan →"} onPress={open}/> : <Text style={ui.label}>{count} / {goals.length}</Text>}</View>
    {goals.length ? <Meter value={count} target={goals.length} color={c.success}/> :
      <Text style={ui.caption}>Plan one small win for the day.</Text>}
    {goals.map(goal => <View key={goal.id} style={[s.row, s.hair]}>
      <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: goal.completed, disabled: write.busy }}
        accessibilityLabel={goal.title} disabled={write.busy}
        style={({ pressed }) => [s.row, s.flex, { minHeight: 48 }, (pressed || write.busy) && s.muted]}
        onPress={() => write.save({ op: "complete", id: goal.id, completed: !goal.completed })}>
        <View style={[s.check, goal.completed && s.checked]}>{goal.completed && <Text style={{ color: c.background }}>✓</Text>}</View>
        <View style={s.flex}><Text style={[s.body, goal.completed && { textDecorationLine: "line-through", color: c.quiet }]}>{goal.title}</Text>
          <Text style={[s.meta, { color: ({ DSA: "#83BAFF", Career: "#FFBE81", Learning: "#62DCC0", Project: "#B7A9FF" })[goal.category] }]}>{goal.category}</Text></View>
      </Pressable>
      {edit && <LinkButton title="Edit" hint={"Edit " + goal.title} disabled={write.busy} onPress={() => edit(goal)}/>}
    </View>)}
    {write.error && <Text accessibilityRole="alert" style={ui.error}>{write.error}</Text>}
  </View>;
}

export const categoryName = (key: TimeEntry["category"]) => ({ learning: "Learning", projects: "Projects", dsa: "DSA" })[key];
export function EntryRow({ entry, edit }: { entry: TimeEntry; edit?: () => void }) {
  return <View style={[s.row, s.hair]}>
    <View style={s.flex}>
      <Text style={ui.label}>{categoryName(entry.category)}{entry.project ? " · " + entry.project.name : ""}</Text>
      <Text style={s.meta}>{label(entry.date)}{entry.editable ? "" : " · GitHub"}</Text>
      {!!entry.note && <Text style={s.meta}>{entry.note}</Text>}
    </View>
    <Text style={[ui.label, { color: c.success }]}>{duration(entry.minutes)}</Text>
    {edit && entry.editable && <LinkButton title="Edit" hint={"Edit " + duration(entry.minutes) + " on " + entry.date} onPress={edit}/>}
  </View>;
}

export function Bars({ days }: { days: { date: string; minutes: number }[] }) {
  const max = Math.max(1, ...days.map(day => day.minutes));
  return <View style={{ flexDirection: "row", gap: 7 }}>
    {days.map((day, i) => <View key={day.date} accessible accessibilityLabel={label(day.date) + ", " + duration(day.minutes)}
      style={[s.flex, { alignItems: "center", gap: 7 }]}>
      <Text numberOfLines={1} adjustsFontSizeToFit style={[s.meta, { fontSize: 11, fontVariant: ["tabular-nums"] }]}>{day.minutes ? duration(day.minutes) : "–"}</Text>
      <View style={{ height: 84, backgroundColor: "#252A40", width: "62%", justifyContent: "flex-end", borderRadius: 7 }}>
        {!!day.minutes && <View style={{ height: Math.max(4, 84 * day.minutes / max), backgroundColor: i === days.length - 1 ? c.success : c.accent, borderRadius: 7 }}/>}
      </View>
      <Text style={[s.meta, { color: i === days.length - 1 ? c.success : c.quiet }]}>{label(day.date, "day").slice(0, 2)}</Text>
    </View>)}
  </View>;
}
