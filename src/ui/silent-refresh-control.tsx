import { Platform, RefreshControl, type RefreshControlProps } from "react-native";

type Props = Pick<RefreshControlProps, "onRefresh" | "refreshing" | "style" | "children">;

export function SilentRefreshControl({ onRefresh, refreshing, ...scrollViewProps }: Props) {
  return (
    <RefreshControl
      {...scrollViewProps}
      refreshing={false}
      onRefresh={refreshing ? undefined : onRefresh}
      tintColor="transparent"
      colors={["transparent"]}
      progressBackgroundColor="transparent"
      // Keep Android's elevated indicator above the scroll area even during a pull.
      progressViewOffset={Platform.OS === "android" ? -160 : undefined}
    />
  );
}
