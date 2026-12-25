import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";

export const colors = {
  background: "#090B10", surface: "#11141C", line: "#262B38", ink: "#F3F5FA",
  quiet: "#A0A9BC", accent: "#9285FF", success: "#42D6A4", error: "#F47792",
};
export const ui = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.background },
  content: { flexGrow: 1, padding: 24, gap: 20, justifyContent: "center", width: "100%", maxWidth: 510, alignSelf: "center" },
  title: { color: colors.ink, fontSize: 32, fontWeight: "700", letterSpacing: -1 },
  label: { color: colors.ink, fontSize: 15, fontWeight: "600" },
  caption: { color: colors.quiet, fontSize: 16, lineHeight: 24 },
  panel: { backgroundColor: colors.surface, borderColor: colors.line, borderWidth: 1, borderRadius: 22, padding: 20, gap: 16 },
  input: { minHeight: 54, backgroundColor: colors.background, borderRadius: 14, borderWidth: 1, borderColor: colors.line, color: colors.ink, fontSize: 16, paddingHorizontal: 14 },
  action: { backgroundColor: colors.accent, borderRadius: 16, minHeight: 54, justifyContent: "center", alignItems: "center" },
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
