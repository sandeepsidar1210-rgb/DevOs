import { GitHubCard } from "../../components/github-card";
import { s } from "../../components/daily";
import { useState } from "react";
import { ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { auth, me } from "../../lib/session";
import { Action, colors, ui } from "../../ui";

export default function Profile() {
  const client = useQueryClient();
  const { data } = useQuery(me);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  async function signOut() {
    setBusy(true);
    try {
      await client.cancelQueries();
      const result = await auth.signOut();
      if (result.error) throw new Error("Sign out failed");
      client.setQueryData(me.queryKey, null);
      client.removeQueries({ predicate: q => q.queryKey[0] !== "me" });
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }
  if (!data) return null;
  return <SafeAreaView edges={["top","left","right"]} style={ui.page}>
    <ScrollView contentContainerStyle={s.wrap}>
      <Text style={s.kicker}>DevOS   /   Settings</Text>
      <Text style={ui.title}>Your account</Text>
      <View style={ui.panel}>
        <View style={s.row}>
          <View style={{ width: 50, height: 50, borderRadius: 17, backgroundColor: "#2F2950", alignItems: "center", justifyContent: "center" }}>
            <Text style={[s.heading, { color: "#C9C0FF" }]}>{data.name.slice(0, 1).toUpperCase()}</Text>
          </View>
          <View style={s.flex}>
            <Text style={s.heading}>{data.name}</Text>
            <Text style={[s.meta, { color: colors.success }]}>Signed in</Text>
          </View>
        </View>
        <Text selectable style={ui.caption}>{data.email}</Text>
      </View>
      <Text style={s.kicker}>Integrations</Text>
      <GitHubCard account/>
      {error ? <Text accessibilityRole="alert" style={ui.error}>Could not confirm sign-out. Check your connection and retry.</Text> : null}
      <Action title="Sign out" busy={busy} onPress={signOut}/>
    </ScrollView>
  </SafeAreaView>;
}
