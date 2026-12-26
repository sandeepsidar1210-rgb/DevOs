import { Tabs } from "expo-router";
import { StyleSheet, Text, View } from "react-native";
import { colors } from "../../ui";

const tabs = [
  ["index", "Today", "◫"], ["goals", "Goals", "✓"], ["activity", "Activity", "▥"],
  ["dsa", "DSA", "‹ ›"], ["account", "Account", "◎"],
] as const;

export default function Navigation() {
  return <Tabs screenOptions={{
    headerShown: false, tabBarHideOnKeyboard: true, animation: "fade",
    tabBarActiveTintColor: colors.accent, tabBarInactiveTintColor: colors.quiet,
    tabBarLabelStyle: styles.caption, tabBarStyle: styles.bar, sceneStyle: { backgroundColor: colors.background },
  }}>
    {tabs.map(([name, title, icon]) => <Tabs.Screen name={name} key={name} options={{
      title, tabBarAccessibilityLabel: title,
      tabBarIcon: ({ color, focused }) => <View style={[styles.icon, focused && styles.selected]}>
        <Text allowFontScaling={false} style={{ color, fontWeight: "700", fontSize: 20 }}>{icon}</Text>
      </View>,
    }}/>)}
  </Tabs>;
}
const styles = StyleSheet.create({
  bar: { backgroundColor: colors.surface, borderTopColor: colors.line },
  caption: { fontSize: 11, fontWeight: "600" },
  icon: { width: 42, height: 28, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  selected: { backgroundColor: "#272340" },
});
