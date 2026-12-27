import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";

export const colors = {
  background: "#090D15", surface: "#121926", line: "#273244", ink: "#F3F5FA",
  quiet: "#A4B0C6", accent: "#A69AFF", success: "#42D6A4", error: "#F47792",
};
export const ui = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.background },
  content: { flexGrow: 1, padding: 24, gap: 20, justifyContent: "center", width: "100%", maxWidth: 510, alignSelf: "center" },
  title: { color: colors.ink, fontSize: 31, fontWeight: "700", letterSpacing: -0.85 },
  label: { color: colors.ink, fontSize: 15, fontWeight: "600" },
  caption: { color: colors.quiet, fontSize: 15, lineHeight: 22 },
  panel: { backgroundColor: colors.surface, borderColor: colors.line, borderWidth: 1, borderRadius: 20, padding: 17, gap: 13 },
  input: { minHeight: 54, backgroundColor: colors.background, borderRadius: 14, borderWidth: 1, borderColor: colors.line, color: colors.ink, fontSize: 16, paddingHorizontal: 14 },
  action: { backgroundColor: colors.accent, borderRadius: 14, minHeight: 50, justifyContent: "center", alignItems: "center" },
  error: { color: colors.error, fontSize: 15 },
  brand: { flexDirection: "row", alignItems: "center", gap: 12, marginBottom: 24 },
  symbol: { backgroundColor: colors.accent, color: colors.background, padding: 10, borderRadius: 12, fontSize: 19, fontWeight: "900" },
});
export function Brand() {
  return <View style={ui.brand}><Text style={ui.symbol}>&gt;_</Text><Text style={[ui.label, { fontSize: 22 }]}>DevOS</Text></View>;
}
export function Action({ title, busy, onPress }: { title: string; busy?: boolean; onPress: () => void }) {
  return <Pressable accessibilityRole="button" accessibilityLabel={title} disabled={busy} onPress={onPress}
    style={({ pressed }) => [ui.action, { opacity: pressed || busy ? 0.72 : 1 }]}>
    {busy ? <ActivityIndicator color={colors.background}/> : <Text style={[ui.label, { color: colors.background }]}>{title}</Text>}
  </Pressable>;
}
