import { Text, View } from "react-native";
import { colors, ui } from "../ui";

export function ProgressSummary({ value, total, label, caption }: {
  value: number; total: number; label: string; caption: string;
}) {
  const percent = total ? Math.round(100 * value / total) : 0;
  return <View style={[ui.panel, { backgroundColor: "#171A30", borderColor: "#303654" }]}>
    <View style={{ flexDirection: "row", alignItems: "center", gap: 16 }}>
      <View style={{ flex: 1, gap: 5 }}>
        <Text style={ui.label}>{label}</Text>
        <Text style={{ color: colors.quiet, fontSize: 14 }}>{value} of {total} {caption}</Text>
      </View>
      <Text style={[ui.title, { color: total && value === total ? colors.success : "#BDB5FF" }]}>{total ? percent + "%" : "—"}</Text>
    </View>
    <View accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: percent }}
      style={{ flexDirection: "row", gap: 4 }}>
      {Array.from({ length: 20 }, (_, i) => <View key={i} style={{ backgroundColor: "#343950", flex: 1, height: 12, borderRadius: 3, overflow: "hidden" }}>
        <View style={{ height: "100%", width: `${Math.max(0, Math.min(100, percent * 20 - i * 100))}%`, backgroundColor: value === total ? colors.success : colors.accent }}/>
      </View>)}
    </View>
  </View>;
}
