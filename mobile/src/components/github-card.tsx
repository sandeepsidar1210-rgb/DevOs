import { useRouter } from "expo-router";
import { Pressable, Text, View } from "react-native";
import { useGitHub } from "../lib/github";
import { colors, ui } from "../ui";
import { s } from "./daily";
import { Skeleton } from "./skeleton";

export function GitHubCard({ account = false }: { account?: boolean }) {
  const router = useRouter();
  const query = useGitHub();
  const info = query.data?.data;
  if (query.isPending) return <Skeleton compact/>;
  return <Pressable accessibilityRole="button" accessibilityLabel="Open GitHub dashboard"
    onPress={() => router.push("/github")} style={({ pressed }) => [ui.panel, pressed && s.muted]}>
    <View style={s.split}>
      <View style={s.row}>
        <View style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: query.data?.accountId ? colors.success : colors.quiet }}/>
        <Text style={s.heading}>GitHub</Text>
      </View>
      <Text style={{ color: "#BCB3FF", fontWeight: "600" }}>{account ? "Manage" : "Open"}  →</Text>
    </View>
    <Text style={s.meta}>{info ? "@" + info.login + "   ·   " + info.repositories.length + " public repos" :
      query.isError ? "Connection status unavailable. Open to retry." : query.data?.accountId ? "Connected · Ready to sync" :
        query.data?.enabled ? "Connect to see commits and contributions." : "GitHub is unavailable on this server."}</Text>
    {!account && info && <View style={s.split}>
      <Text style={ui.label}>{info.week} contributions · 7d</Text>
      <Text style={[s.meta, { color: colors.success }]}>{info.streak}d streak</Text>
    </View>}
  </Pressable>;
}
