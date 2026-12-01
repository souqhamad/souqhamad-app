import type { ComponentRef, ReactNode, RefObject } from "react";
import { StyleSheet, View } from "react-native";
import { BlurTargetView } from "expo-blur";

export type NavigationBlurTarget = RefObject<ComponentRef<typeof View> | null>;

export function NavigationScene({ children, target }: {
  children: ReactNode;
  target: NavigationBlurTarget | null;
}) {
  return target
    ? <BlurTargetView ref={target} style={styles.scene}>{children}</BlurTargetView>
    : <View style={styles.scene}>{children}</View>;
}

const styles = StyleSheet.create({ scene: { flex: 1 } });
