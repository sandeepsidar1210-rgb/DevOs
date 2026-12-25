import { useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useQueryClient } from "@tanstack/react-query";
import { auth, me } from "../lib/session";
import { Action, Brand, colors, ui } from "../ui";

export default function SignIn() {
  const client = useQueryClient();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit() {
    if (busy) return;
    if (!email.trim() || !password) return setError("Enter your email and password.");
    setBusy(true);
    setError("");
    try {
      await client.cancelQueries();
      const result = await auth.signIn.email({ email: email.trim(), password });
      if (result.error) {
        setError(result.error.status === 429 ? "Too many attempts. Please wait before trying again." : "Sign-in failed. Check your email and password.");
        return;
      }
      setPassword("");
      const profile = await client.fetchQuery({ ...me, staleTime: 0 });
      if (!profile) setError("Your session could not be verified. Please sign in again.");
    } catch {
      setError("Could not reach DevOS. Check your connection.");
    } finally {
      setBusy(false);
    }
  }
  return <SafeAreaView style={ui.page}>
    <KeyboardAvoidingView style={ui.page} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <ScrollView contentContainerStyle={ui.content} keyboardShouldPersistTaps="handled">
        <Brand/>
        <Text style={ui.title}>Welcome back</Text>
        <Text style={ui.caption}>Sign in with the email and password you use on DevOS.</Text>
        <View style={ui.panel}>
          <Text style={ui.label}>Email</Text>
          <TextInput accessibilityLabel="Email" value={email} onChangeText={setEmail} keyboardType="email-address"
            autoCapitalize="none" autoCorrect={false} autoComplete="email" style={ui.input}
            placeholder="you@example.com" placeholderTextColor={colors.quiet} editable={!busy}/>
          <Text style={ui.label}>Password</Text>
          <TextInput accessibilityLabel="Password" value={password} onChangeText={setPassword} secureTextEntry
            autoComplete="current-password" returnKeyType="go" onSubmitEditing={submit} style={ui.input} editable={!busy}/>
          {error ? <Text accessibilityRole="alert" style={ui.error}>{error}</Text> : null}
          <Action title="Sign in" busy={busy} onPress={submit}/>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  </SafeAreaView>;
}
