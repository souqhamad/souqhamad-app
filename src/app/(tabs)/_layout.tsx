import { Tabs, usePathname } from "expo-router";
import { View } from "react-native";
import { BottomNavigation } from "../../features/navigation/bottom-navigation";
import { HamadBubble } from "../../features/navigation/hamad-bubble";
import { useTheme } from "../../ui/theme-context";
export default function TabLayout() {
  const { colors } = useTheme();
  const pathname = usePathname();
  return <View style={{ flex: 1, direction: "ltr", backgroundColor: colors.background }}>
    <Tabs
      screenLayout={({ children }) => <View style={{ flex: 1 }}>{children}</View>}
      tabBar={props => <BottomNavigation {...props} />}
      screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: colors.background }, tabBarStyle: { position: "absolute" } }}
    >
      <Tabs.Screen name="listings" options={{ title: "إعلاناتي" }} />
      <Tabs.Screen name="messages" options={{ title: "محادثاتي" }} />
      <Tabs.Screen name="index" options={{ title: "الرئيسية" }} />
      <Tabs.Screen name="favorites" options={{ title: "المفضلة" }} />
      <Tabs.Screen name="account" options={{ title: "حسابي" }} />
    </Tabs>
    <HamadBubble visible={pathname === "/"} />
  </View>;
}
