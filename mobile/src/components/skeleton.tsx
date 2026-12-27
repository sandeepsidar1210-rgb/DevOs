import { useEffect, useRef } from "react";
import { AccessibilityInfo, Animated, View } from "react-native";
import { ui } from "../ui";

export function Skeleton({ compact = false }: { compact?: boolean }) {
  const opacity = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    const pulse = Animated.loop(Animated.sequence([
      Animated.timing(opacity, { toValue: 0.46, duration: 760, useNativeDriver: true }),
      Animated.timing(opacity, { toValue: 1, duration: 760, useNativeDriver: true }),
    ]));
    let active = true;
    const update = (reduce: boolean) => {
      if (!active) return;
      pulse.stop();
      opacity.setValue(1);
      if (!reduce) pulse.start();
    };
    const subscription = AccessibilityInfo.addEventListener("reduceMotionChanged", update);
    void AccessibilityInfo.isReduceMotionEnabled().then(update);
    return () => { active = false; pulse.stop(); subscription.remove(); };
  }, [opacity]);
  return <Animated.View accessible accessibilityLabel="Loading workspace" style={{ opacity, gap: 16 }}>
    {(compact ? [0] : [0, 1, 2]).map(i => <View key={i} style={ui.panel}>
      <View style={{ width: "40%", height: 13, backgroundColor: "#34374C", borderRadius: 7 }}/>
      <View style={{ width: "72%", height: compact ? 14 : 24, backgroundColor: "#272D3F", borderRadius: 9 }}/>
      {!compact && <View style={{ height: 42, backgroundColor: "#1E2433", borderRadius: 12 }}/>}
    </View>)}
  </Animated.View>;
}
