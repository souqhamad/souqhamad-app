import {
  ActivityIndicator,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
  type TextInputProps,
  type TextProps,
  type ViewProps,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import { useRef, type ComponentProps, type ReactNode } from "react";
import Ionicons from "@expo/vector-icons/Ionicons";
import { Image } from "expo-image";
import { SafeAreaView } from "react-native-safe-area-context";
import { router } from "expo-router";
import { assetUrl } from "../core/api";
import { formatArabicNumber, formatRelativeListingTime } from "../core/presentation";
import { canShowListingCardPhoto, getCardThumbnail, getListingCardImageSources, getListingCover } from "../core/listing-image-sources";
import type { Listing } from "../core/types";
import { fonts, radius } from "./theme";
import { createThemedStyles, useTheme } from "./theme-context";
import { FeedbackHost } from "./feedback";
import { ListingCardImage } from "./listing-card-image";
import { ListingNoPhoto, ListingPhotoPlaceholder } from "./listing-no-photo";
export { colors, fonts, radius, spacing } from "./theme";
export { createThemedStyles, useTheme } from "./theme-context";
export type IconName = ComponentProps<typeof Ionicons>["name"];
export function Icon({
  name,
  size = 22,
  color,
}: {
  name: IconName;
  size?: number;
  color?: string;
}) {
  const { colors } = useTheme();
  return <Ionicons name={name} size={size} color={color ?? colors.text} />;
}
export function AppText({
  variant = "body",
  color,
  style,
  ...props
}: TextProps & {
  variant?: "title" | "heading" | "body" | "caption" | "label";
  color?: string;
}) {
  const s = useStyles();
  return (
    <Text
      {...props}
      style={[s.text, s[variant], color ? { color } : undefined, style]}
    />
  );
}
export function Screen({
  children,
  scroll = false,
  style,
  feedbackModal = false,
}: {
  children: ReactNode;
  scroll?: boolean;
  style?: StyleProp<ViewStyle>;
  feedbackModal?: boolean;
}) {
  const s = useStyles();
  return (
    <SafeAreaView edges={["top", "left", "right"]} style={[s.screen, style]}>
      {scroll ? (
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={s.content}
        >
          {children}
        </ScrollView>
      ) : (
        children
      )}
      <FeedbackHost modal={feedbackModal} />
    </SafeAreaView>
  );
}
export function Card({ style, ...props }: ViewProps) {
  const s = useStyles();
  return <View {...props} style={[s.card, style]} />;
}
export function Button({
  title,
  onPress,
  variant = "primary",
  loading,
  disabled,
  icon,
  style,
}: {
  title: string;
  onPress: () => void;
  variant?: "primary" | "secondary" | "ghost" | "danger";
  loading?: boolean;
  disabled?: boolean;
  icon?: IconName;
  style?: StyleProp<ViewStyle>;
}) {
  const { colors } = useTheme();
  const s = useStyles();
  const dark = variant === "primary" || variant === "danger";
  const color = dark
    ? colors.onPrimary
    : variant === "ghost"
      ? colors.muted
      : colors.primary;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityState={{ disabled: !!(disabled || loading), busy: !!loading }}
      disabled={disabled || loading}
      onPress={onPress}
      style={({ pressed }) => [
        s.button,
        variant === "primary"
          ? s.primary
          : variant === "danger"
            ? s.danger
            : variant === "secondary"
              ? s.secondary
              : s.ghost,
        disabled || loading ? s.disabled : undefined,
        pressed ? { opacity: 0.82, transform: [{ scale: 0.985 }] } : undefined,
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={color} />
      ) : (
        <>
          {icon ? <Icon name={icon} color={color} size={19} /> : null}
          <AppText variant="label" color={color}>
            {title}
          </AppText>
        </>
      )}
    </Pressable>
  );
}
export function Field({
  label,
  style,
  ...props
}: TextInputProps & { label?: string }) {
  const { colors, scheme } = useTheme();
  const s = useStyles();
  return (
    <View style={s.fieldWrap}>
      {label ? <AppText variant="label">{label}</AppText> : null}
      <TextInput
        placeholderTextColor={colors.muted}
        selectionColor={colors.primary}
        keyboardAppearance={scheme}
        {...props}
        style={[
          s.field,
          props.multiline
            ? { minHeight: 112, textAlignVertical: "top" }
            : undefined,
          style,
        ]}
      />
    </View>
  );
}
export function Chip({
  label,
  active,
  onPress,
}: {
  label: string;
  active?: boolean;
  onPress?: () => void;
}) {
  const { colors } = useTheme();
  const s = useStyles();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: !!active }}
      onPress={onPress}
      style={[s.chip, active ? s.activeChip : undefined]}
    >
      <AppText
        variant="caption"
        color={active ? colors.onPrimary : colors.muted}
        style={active ? { fontFamily: fonts.bold } : undefined}
      >
        {label}
      </AppText>
    </Pressable>
  );
}
export function PageHeader({
  title,
  titleColor,
  subtitle,
  back,
  compact,
  right,
}: {
  title: string;
  titleColor?: string;
  subtitle?: string;
  back?: boolean;
  compact?: boolean;
  right?: ReactNode;
}) {
  const s = useStyles();
  return (
    <View style={[s.pageHeader, compact && s.compactPageHeader]}>
      <View style={[s.headerTitle, compact && s.compactHeaderTitle]}>
        {back ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="رجوع"
            onPress={() =>
              router.canGoBack() ? router.back() : router.replace("/")
            }
            style={s.iconButton}
          >
            <Icon name="arrow-forward" />
          </Pressable>
        ) : null}
        <View style={{ flex: 1, minWidth: 0 }}>
          <AppText variant="heading" color={titleColor} numberOfLines={compact ? 2 : 1} style={[s.pageTitle, compact && s.compactPageTitle]}>{title}</AppText>
          {subtitle ? <AppText variant="caption">{subtitle}</AppText> : null}
        </View>
      </View>
      {right}
    </View>
  );
}
export function EmptyState({
  title,
  message,
  icon = "file-tray-outline",
  action,
}: {
  title: string;
  message?: string;
  icon?: IconName;
  action?: ReactNode;
}) {
  const { colors } = useTheme();
  const s = useStyles();
  return (
    <View style={s.empty}>
      <View style={s.emptyIcon}>
        <Icon name={icon} size={24} color={colors.primary} />
      </View>
      <AppText variant="label" style={{ textAlign: "center" }}>{title}</AppText>
      {message ? (
        <AppText
          variant="caption"
          color={colors.muted}
          style={{ textAlign: "center", maxWidth: 330 }}
        >
          {message}
        </AppText>
      ) : null}
      {action ? (
        <View style={{ marginTop: 2, alignSelf: "stretch" }}>{action}</View>
      ) : null}
    </View>
  );
}
export function LoadingState() {
  const { colors } = useTheme();
  const s = useStyles();
  return (
    <View style={s.loading}>
      <ActivityIndicator color={colors.primary} />
      <AppText variant="caption">جارٍ التحميل…</AppText>
    </View>
  );
}
export function InlineNotice({
  message,
  onRetry,
  busy = false,
}: {
  message: string;
  onRetry?: () => void;
  busy?: boolean;
}) {
  const { colors } = useTheme();
  const s = useStyles();
  return <View style={s.inlineNotice} accessibilityLiveRegion="polite">
    <Icon name="information-circle-outline" size={18} color={colors.primary} />
    <AppText variant="caption" style={{ flex: 1, minWidth: 0 }}>{message}</AppText>
    {onRetry ? <Pressable
      accessibilityRole="button"
      accessibilityLabel="إعادة المحاولة"
      accessibilityState={{ disabled: busy, busy }}
      disabled={busy}
      onPress={onRetry}
      style={s.inlineRetry}
    >{busy ? <ActivityIndicator size="small" color={colors.primary} /> : <Icon name="refresh-outline" size={19} color={colors.primary} />}</Pressable> : null}
  </View>;
}
export type ActionMenuItem = {
  label: string;
  icon?: IconName;
  destructive?: boolean;
  disabled?: boolean;
  onPress: () => void;
};
export function ActionMenu({
  visible,
  title,
  items,
  onClose,
}: {
  visible: boolean;
  title: string;
  items: ActionMenuItem[];
  onClose: () => void;
}) {
  const { colors } = useTheme();
  const s = useStyles();
  // Present iOS confirmation alerts after the native modal has dismissed.
  const pendingAction = useRef<(() => void) | undefined>(undefined);
  const finishDismissal = () => {
    const action = pendingAction.current;
    pendingAction.current = undefined;
    action?.();
  };
  return <Modal transparent visible={visible} animationType="fade" onRequestClose={onClose} onDismiss={finishDismissal}>
    <View style={s.menuOverlay}>
      <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityRole="button" accessibilityLabel="إغلاق الخيارات" />
      <SafeAreaView edges={["bottom", "left", "right"]} style={s.menuSheet} accessibilityViewIsModal>
        <View style={s.menuHeading}>
          <AppText variant="label" numberOfLines={2} style={{ flex: 1, minWidth: 0 }}>{title}</AppText>
          <Pressable accessibilityRole="button" accessibilityLabel="إغلاق الخيارات" onPress={onClose} style={s.inlineRetry}><Icon name="close" size={21} /></Pressable>
        </View>
        <ScrollView bounces={false} style={{ flexGrow: 0 }}>
          {items.map(item => <Pressable
            key={item.label}
            accessibilityRole="button"
            accessibilityLabel={item.label}
            accessibilityState={{ disabled: !!item.disabled }}
            disabled={item.disabled}
            style={({ pressed }) => [s.menuItem, item.disabled && s.disabled, pressed && { opacity: 0.7 }]}
            onPress={() => {
              if (Platform.OS === "ios") pendingAction.current = item.onPress;
              onClose();
              if (Platform.OS !== "ios") item.onPress();
            }}
          >
            {item.icon ? <Icon name={item.icon} size={21} color={item.destructive ? colors.danger : colors.text} /> : null}
            <AppText color={item.destructive ? colors.danger : colors.text} style={{ flexShrink: 1 }}>{item.label}</AppText>
          </Pressable>)}
        </ScrollView>
      </SafeAreaView>
    </View>
  </Modal>;
}
export function SaudiRiyalAmount({ amount, size, color, variant = "label", note, style, textStyle, numberOfLines }: {
  amount: number | string;
  size: number;
  color?: string;
  variant?: ComponentProps<typeof AppText>["variant"];
  note?: string;
  style?: StyleProp<ViewStyle>;
  textStyle?: TextProps["style"];
  numberOfLines?: number;
}) {
  const { colors } = useTheme();
  const { fontScale } = useWindowDimensions();
  const s = useStyles();
  const foreground = color ?? colors.text;
  const number = typeof amount === "number" ? formatArabicNumber(amount) : amount;
  const height = size * fontScale * 0.8;
  return <View style={[s.riyalAmount, style]} accessible accessibilityLabel={[`${number} ريال سعودي`, note].filter(Boolean).join("، ")}>
    <View style={s.riyalNumber}>
      <Image
        source={require("../../assets/saudi-riyal-symbol.png")}
        style={{ width: height * 0.895, height }}
        contentFit="contain"
        tintColor={foreground}
        accessible={false}
      />
      <AppText variant={variant} color={foreground} numberOfLines={numberOfLines} style={[{ fontSize: size }, textStyle, s.riyalDigits]}>{number}</AppText>
    </View>
    {note ? <AppText variant="caption" style={s.riyalNote}>{note}</AppText> : null}
  </View>;
}

export function ListingPrice({ price, priceMode, size, color, emptyLabel = "السعر لدى المعلن", textStyle }: {
  price: Listing["price"] | null;
  priceMode?: Listing["priceMode"];
  size: number;
  color?: string;
  emptyLabel?: string;
  textStyle?: TextProps["style"];
}) {
  if (typeof price === "number" && Number.isFinite(price)) {
    return <SaudiRiyalAmount amount={price} size={size} color={color} textStyle={textStyle} note={priceMode === "negotiable" ? "(قابل للتفاوض)" : undefined} />;
  }
  const label = price === "bid" ? "على السوم" : price === "negotiable" ? "قابل للتفاوض" : emptyLabel;
  return <AppText variant="label" color={color} style={[{ fontSize: size }, textStyle]}>{label}</AppText>;
}
const listingCardFontSize = 13;

export function ListingCard({
  listing,
  onPress,
  statusLabel,
  onMenuPress,
  localPreviewUri,
  imageAbsenceKnown = false,
  pressFeedback = true,
  showShadow = Platform.OS !== "android",
  thumbnailOnly = false,
  imageVisible = true,
}: {
  listing: Listing;
  onPress?: () => void;
  statusLabel?: string;
  onMenuPress?: () => void;
  localPreviewUri?: string;
  imageAbsenceKnown?: boolean;
  pressFeedback?: boolean;
  showShadow?: boolean;
  thumbnailOnly?: boolean;
  imageVisible?: boolean;
}) {
  const { colors } = useTheme();
  const s = useStyles();
  const cardStyle = showShadow ? [s.listing, s.listingShadow] : s.listing;
  const showPhoto = imageVisible && canShowListingCardPhoto(listing);
  const image = showPhoto ? getListingCover(listing) : undefined;
  const thumbnail = showPhoto && thumbnailOnly ? getCardThumbnail(image, assetUrl) : undefined;
  const imageSources = thumbnailOnly
    ? (thumbnail ? [thumbnail] : [])
    : showPhoto ? getListingCardImageSources(image, assetUrl) : [];
  if (showPhoto && localPreviewUri && /^(file:|content:|blob:|data:image\/)/i.test(localPreviewUri))
    imageSources.unshift(localPreviewUri);
  const noPhoto = imageAbsenceKnown && Array.isArray(listing.images) &&
    listing.images.length === 0 && !localPreviewUri;
  const { price, views, messageCount } = listing;
  const amount = typeof price === "number" && Number.isFinite(price) && price >= 0 ? formatArabicNumber(price) : undefined;
  const viewCount = typeof views === "number" ? formatArabicNumber(views) : undefined;
  const messages = typeof messageCount === "number" ? formatArabicNumber(messageCount) : undefined;
  const date = listing.createdAt || listing.updatedAt;
  const details = [
    amount && `السعر ${amount} ريال سعودي`,
    viewCount && `عدد المشاهدات ${viewCount}`,
    messages && `عدد الرسائل ${messages}`,
  ].filter(Boolean).join("، ");
  return (
    <View style={s.listingWrap}>
    <Pressable
      onPress={
        onPress ||
        (() => router.push(`/listings/${encodeURIComponent(listing.id)}`))
      }
      accessibilityRole="button"
      accessibilityLabel={listing.title || "تفاصيل الإعلان"}
      accessibilityHint={details || undefined}
      style={pressFeedback ? ({ pressed }) => [
        cardStyle,
        pressed ? { opacity: 0.9 } : undefined,
      ] : cardStyle}
    >
      <View style={s.listingImage}>
        {noPhoto ? <ListingNoPhoto /> : showPhoto ? <ListingCardImage
          sources={imageSources}
          managed={thumbnailOnly}
          fallback={<ListingPhotoPlaceholder
            accessibilityLabel={image || imageSources.length ? "تعذّر تحميل الصورة" : "صورة الإعلان غير متاحة"}
            message={image || imageSources.length ? "تعذّر تحميل الصورة" : "صورة الإعلان غير متاحة"}
          />}
        /> : null}
        {statusLabel ? <View style={[s.listingStatus, listing.status === "published" && s.listingStatusPublished]}><AppText variant="caption" style={[s.listingStatusText, listing.status === "published" && s.listingStatusTextPublished]}>{statusLabel}</AppText></View> : null}
      </View>
      <View style={[s.listingBody, onMenuPress && s.listingBodyWithMenu]}>
        <AppText
          numberOfLines={2}
          variant="label"
          style={s.listingTitle}
        >
          {listing.title || "مسودة إعلان"}
        </AppText>
        <View style={s.listingInfoRow}>
          <View style={s.listingMeta}>
            <View style={s.listingMetaItem}>
              <Icon name="location-outline" size={listingCardFontSize} color={colors.muted} />
              <AppText numberOfLines={1} style={s.listingMetaText}>{listing.city || "السعودية"}</AppText>
            </View>
            <View style={s.listingMetaItem}>
              <Icon name="time-outline" size={listingCardFontSize} color={colors.muted} />
              <AppText numberOfLines={1} style={s.listingMetaText}>{date ? formatRelativeListingTime(date) : "وقت غير محدد"}</AppText>
            </View>
          </View>
          {amount ? <SaudiRiyalAmount amount={amount} size={listingCardFontSize} numberOfLines={1} textStyle={s.listingPriceText} style={s.listingPriceRow} /> : null}
        </View>
        {viewCount || messages ? <View style={s.listingMeta}>
          {viewCount ? <View style={s.listingMetaItem}>
            <Icon name="eye-outline" size={listingCardFontSize} color={colors.muted} />
            <AppText numberOfLines={1} style={s.listingMetaText}>{viewCount}</AppText>
          </View> : null}
          {messages ? <View style={s.listingMetaItem}>
            <Icon name="chatbubbles-outline" size={listingCardFontSize} color={colors.muted} />
            <AppText numberOfLines={1} style={s.listingMetaText}>{messages}</AppText>
          </View> : null}
        </View> : null}
      </View>
    </Pressable>
    {onMenuPress ? <Pressable
      accessibilityRole="button"
      accessibilityLabel={`خيارات الإعلان: ${listing.title || "مسودة إعلان"}`}
      onPress={onMenuPress}
      style={s.listingMenu}
    ><Icon name="ellipsis-horizontal" size={21} color={colors.muted} /></Pressable> : null}
    </View>
  );
}
const useStyles = createThemedStyles((colors) => StyleSheet.create({
  // Rows already express the Arabic design explicitly with row-reverse.
  // Keep Yoga's coordinate direction stable across device locales; text keeps
  // its own RTL writing direction below.
  screen: { flex: 1, backgroundColor: colors.background, direction: "ltr" },
  content: { padding: 12, gap: 12, paddingBottom: 24 },
  text: {
    fontFamily: fonts.regular,
    color: colors.text,
    textAlign: "right",
    writingDirection: "rtl",
    fontSize: 14,
    lineHeight: 23,
  },
  title: { fontSize: 30, lineHeight: 44, fontFamily: fonts.bold },
  heading: { fontSize: 20, lineHeight: 30, fontFamily: fonts.bold },
  body: { fontSize: 14, lineHeight: 24 },
  caption: { fontSize: 12, lineHeight: 20, color: colors.muted },
  label: { fontSize: 14, lineHeight: 23, fontFamily: fonts.bold },
  card: {
    padding: 12,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    gap: 10,
  },
  button: {
    minHeight: 44,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: radius.md,
    flexDirection: "row-reverse",
    gap: 9,
    alignItems: "center",
    justifyContent: "center",
  },
  primary: { backgroundColor: colors.primaryFill },
  danger: { backgroundColor: colors.dangerFill },
  secondary: { backgroundColor: colors.primarySoft },
  ghost: { backgroundColor: "transparent" },
  disabled: { opacity: 0.5 },
  fieldWrap: { gap: 8 },
  field: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: 16,
    paddingVertical: 13,
    minHeight: 50,
    fontFamily: fonts.regular,
    color: colors.text,
    textAlign: "right",
    writingDirection: "rtl",
    fontSize: 14,
  },
  chip: {
    minHeight: 44,
    justifyContent: "center",
    paddingVertical: 8,
    paddingHorizontal: 13,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  activeChip: { backgroundColor: colors.primaryFill, borderColor: colors.primaryFill },
  pageHeader: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    flexDirection: "row-reverse",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  pageTitle: { fontSize: 18, lineHeight: 28 },
  compactPageHeader: { paddingHorizontal: 8, gap: 6 },
  compactPageTitle: { fontSize: 16, lineHeight: 21 },
  headerTitle: {
    flex: 1,
    flexDirection: "row-reverse",
    alignItems: "center",
    gap: 12,
  },
  compactHeaderTitle: { gap: 6 },
  iconButton: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: colors.surface,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: colors.border,
  },
  empty: {
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 16,
    paddingVertical: 20,
    gap: 8,
  },
  emptyIcon: {
    height: 44,
    width: 44,
    borderRadius: 14,
    backgroundColor: colors.primarySoft,
    alignItems: "center",
    justifyContent: "center",
  },
  loading: {
    minHeight: 104,
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  inlineNotice: { flexDirection: "row-reverse", alignItems: "center", gap: 8, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8, backgroundColor: colors.primarySoft },
  inlineRetry: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  menuOverlay: { flex: 1, justifyContent: "flex-end", backgroundColor: colors.overlay, direction: "ltr" },
  menuSheet: { maxHeight: "75%", paddingHorizontal: 12, paddingBottom: 8, borderTopLeftRadius: 16, borderTopRightRadius: 16, backgroundColor: colors.surface },
  menuHeading: { flexDirection: "row-reverse", alignItems: "center", gap: 8, paddingTop: 6 },
  menuItem: { minHeight: 48, paddingHorizontal: 8, paddingVertical: 10, flexDirection: "row-reverse", alignItems: "center", gap: 10, borderTopWidth: StyleSheet.hairlineWidth, borderColor: colors.border },
  listingWrap: { position: "relative" },
  listingMenu: { position: "absolute", left: 0, top: 0, width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  listingBodyWithMenu: { paddingLeft: 44 },
  listingStatus: { position: "absolute", bottom: 4, right: 4, left: 4, paddingHorizontal: 4, paddingVertical: 1, borderRadius: 4, backgroundColor: colors.surface },
  listingStatusPublished: { backgroundColor: colors.primaryFill },
  listingStatusText: { fontSize: 10, lineHeight: 18, color: colors.text, textAlign: "center" },
  listingStatusTextPublished: { color: colors.onPrimary },
  listing: {
    width: "100%",
    minHeight: 100,
    // Keep the explicitly reversed Arabic row stable inside any RTL parent.
    direction: "ltr",
    flexDirection: "row-reverse",
    backgroundColor: colors.surface,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: "hidden",
    minWidth: 0,
  },
  listingShadow: { boxShadow: `0px 3px 10px ${colors.shadow}14` },
  listingImage: {
    width: 100,
    minHeight: 100,
    alignSelf: "stretch",
    backgroundColor: colors.imageBackground,
    alignItems: "center",
    justifyContent: "center",
  },
  listingBody: { flex: 1, minWidth: 0, paddingHorizontal: 8, paddingVertical: 6, gap: 2, justifyContent: "space-between" },
  listingTitle: { color: colors.primary, fontSize: listingCardFontSize, lineHeight: 22, fontFamily: fonts.bold },
  listingInfoRow: { flexDirection: "row-reverse", flexWrap: "wrap", columnGap: 8, alignItems: "center" },
  riyalAmount: { direction: "ltr", flexDirection: "row-reverse", alignItems: "baseline", flexWrap: "wrap", columnGap: 6 },
  riyalNumber: { flexDirection: "row", alignItems: "center", gap: 4, flexShrink: 1 },
  riyalDigits: { writingDirection: "ltr", flexShrink: 1 },
  riyalNote: { flexShrink: 1, fontFamily: fonts.medium },
  listingPriceRow: { maxWidth: "100%", marginRight: "auto" },
  listingPriceText: { lineHeight: 22 },
  listingMeta: { flexDirection: "row-reverse", flexWrap: "wrap", columnGap: 8, alignItems: "center", maxWidth: "100%" },
  listingMetaItem: { flexDirection: "row-reverse", gap: 3, alignItems: "center", flexShrink: 1, minWidth: 0 },
  listingMetaText: { color: colors.muted, fontFamily: fonts.medium, fontSize: listingCardFontSize, lineHeight: 22, flexShrink: 1 },
}));
