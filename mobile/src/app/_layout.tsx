import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { QueryClient, QueryClientProvider, useQuery, focusManager } from "@tanstack/react-query";
import { useEffect } from "react";
import { AppState, ActivityIndicator, Text, View } from "react-native";
import { me } from "../lib/session";
import { Action, colors, ui } from "../ui";

const client = new QueryClient();
function Routes() {
  const profile = useQuery(me);
  useEffect(() => {
    const sub = AppState.addEventListener("change", state => focusManager.setFocused(state === "active"));
    return () => sub.remove();
  }, []);
  if (profile.isPending || (profile.isError && !profile.data)) return <View style={[ui.page, ui.content]}>
    {profile.isError ? <>
      <Text style={ui.title}>Unable to load your profile</Text>
      <Text style={ui.caption}>Check your connection and try again.</Text>
      <Action title="Retry" busy={profile.isFetching} onPress={() => profile.refetch()} />
    </> : <ActivityIndicator color={colors.accent}/>}
  </View>;
  return <Stack screenOptions={{ headerShown: false, contentStyle: ui.page }}>
    <Stack.Protected guard={!!profile.data}><Stack.Screen name="(tabs)" /><Stack.Screen name="github" /></Stack.Protected>
    <Stack.Protected guard={!profile.data}><Stack.Screen name="sign-in" /></Stack.Protected>
  </Stack>;
}

export default function Layout() {
  return <QueryClientProvider client={client}><StatusBar style="light"/><Routes/></QueryClientProvider>;
}
