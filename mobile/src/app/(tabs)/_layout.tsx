import { Tabs } from "expo-router";
import { View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { colors } from "../../ui";

const tabs = [
  ["index", "Today"], ["goals", "Goals"], ["activity", "Activity"],
  ["dsa", "DSA"], ["account", "Account"],
] as const;

// Draw at device resolution without depending on a system symbol font.
function TabMark({ name, color }: { name: string; color: string }) {
  const block = (x: number, y: number, w: number, h: number, round = 2, stroke = false, degrees = 0) =>
    <View style={{ position: "absolute", left: x, top: y, width: w, height: h, borderRadius: round,
      backgroundColor: stroke ? "transparent" : color, borderColor: color, borderWidth: stroke ? 1.8 : 0,
      transform: [{ rotate: degrees + "deg" }] }}/>;
  return <View accessible={false} style={{ width: 24, height: 24 }}>
    {name === "index" && <>{block(2,2,9,11)}{block(13,2,9,7)}{block(2,15,9,7)}{block(13,11,9,11)}</>}
    {name === "activity" && <>{block(2,12,4,9)}{block(10,3,4,18)}{block(18,7,4,14)}</>}
    {name === "goals" && <>{block(2,2,20,20,10,true)}{block(7,7,10,10,5,true)}{block(10,10,4,4)}</>}
    {name === "dsa" && <>{block(0,8,10,2,2,false,-45)}{block(0,14,10,2,2,false,45)}
      {block(14,8,10,2,2,false,45)}{block(14,14,10,2,2,false,-45)}{block(11,3,2,18,2,false,14)}</>}
    {name === "account" && <>{block(8,2,8,8,4,true)}{block(3,13,18,9,5,true)}</>}
  </View>;
}

export default function Navigation() {
  const { bottom } = useSafeAreaInsets();
  return <Tabs screenOptions={{
    headerShown: false, tabBarHideOnKeyboard: true, animation: "fade",
    tabBarActiveTintColor: "#B7AEFF", tabBarInactiveTintColor: "#929DB5",
    tabBarLabelStyle: { fontSize: 11, fontWeight: "600", marginTop: 3 },
    // Expo Router treats a custom height as inclusive of the system navigation bar.
    tabBarStyle: { backgroundColor: "#0E121D", borderTopColor: colors.line,
      height: 68 + bottom, paddingTop: 5, paddingBottom: bottom + 5 },
    sceneStyle: { backgroundColor: colors.background },
  }}>
    {tabs.map(([name, title]) => <Tabs.Screen name={name} key={name} options={{
      title, tabBarAccessibilityLabel: title,
      tabBarIcon: ({ color, focused }) => <View style={{ backgroundColor: focused ? "#292445" : "transparent",
        width: 46, height: 32, borderRadius: 13, alignItems: "center", justifyContent: "center" }}>
        <TabMark name={name} color={typeof color === "string" ? color : colors.quiet}/>
      </View>,
    }}/>)}
  </Tabs>;
}
