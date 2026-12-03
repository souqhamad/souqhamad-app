import { NavigationBar } from "expo-navigation-bar";
import { useEffect, useState } from "react";
import { Keyboard, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

export function AndroidNavigationArea({ backgroundColor, iconStyle }: {
  backgroundColor: string;
  iconStyle: "light" | "dark";
}) {
  const { bottom } = useSafeAreaInsets();
  const [keyboardVisible, setKeyboardVisible] = useState(() => Keyboard.isVisible());

  useEffect(() => {
    NavigationBar.setStyle(iconStyle);
  }, [iconStyle]);

  useEffect(() => {
    const show = Keyboard.addListener("keyboardDidShow", () => setKeyboardVisible(true));
    const hide = Keyboard.addListener("keyboardDidHide", () => setKeyboardVisible(false));
    return () => { show.remove(); hide.remove(); };
  }, []);

  if (keyboardVisible || bottom === 0) return null;

  // Android draws its navigation controls above this part of our edge-to-edge window.
  return <View pointerEvents="none" style={[styles.area, { height: bottom, backgroundColor }]} />;
}

const styles = StyleSheet.create({
  area: { position: "absolute", bottom: 0, left: 0, right: 0, zIndex: 100 },
});
