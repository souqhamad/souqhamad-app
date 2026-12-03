import { ListingCardRecoveryProvider } from "../../ui/listing-card-recovery";
import { useActionMutation as useMutation } from "../../ui/action-mutation";
import { useFeedback } from "../../ui/feedback";
import { createThemedStyles, useTheme } from "../../ui/theme-context";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { FlatList, I18nManager, Linking, Modal, Pressable, Share, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useLocalSearchParams, useNavigation, router } from "expo-router";
import { Image } from "expo-image";
import {
  GestureDetector,
  GestureHandlerRootView,
  useNativeGesture,
} from "react-native-gesture-handler";
import { useQueryClient } from "@tanstack/react-query";
import { useScreenActive, useVisibleQuery as useQuery } from "../../core/visible-query";
import * as Crypto from "expo-crypto";
import * as Clipboard from "expo-clipboard";
import { api, assetUrl, getApiBaseUrl } from "../../core/api";
import { useAuth } from "../../core/auth";
import { useBootstrap } from "../../core/bootstrap";
import { userMessage } from "../../core/errors";
import { getListingImageSources } from "../../core/listing-image-sources";
import { ListingPhotoPlaceholder } from "../../ui/listing-no-photo";
import { parseSimilarListings } from "../../core/similar-listings";
import {
  formatAttributeLabel,
  formatAttributeValue,
  isMonetaryListingAttribute,
} from "../../core/presentation";
import type { Listing, ListingImage } from "../../core/types";
import { marketplaceCategoryUsesCondition } from "../../core/listing-condition";
import {
  AppText,
  Button,
  Card,
  EmptyState,
  Field,
  Icon,
  LoadingState,
  ListingCard,
  ListingPrice,
  PageHeader,
  SaudiRiyalAmount,
  Screen,
  fonts,
} from "../../ui";
import { ProgressiveListingImage, ZoomableGalleryImage } from "../../ui/zoomable-gallery-image";
import { resolveGallerySelection } from "../../ui/gallery-geometry";
import { listingPhotoGap, listingPhotoHeight } from "../../ui/listing-photo-window";
import { useListingPhotoWindow } from "../../ui/use-listing-photo-window";
import { useListingThumbnailVisibility } from "./use-listing-thumbnail-visibility";
type SimilarFollowState = {
  status: "ok" | "followed" | "unfollowed";
  isFollowing: boolean;
  canFollow: boolean;
};
const emptySimilarListings: Listing[] = [];

function ListingGallery({
  images,
  initialIndex,
  screenActive,
  onIndexChange,
  onClose,
}: {
  images: ListingImage[];
  initialIndex: number;
  screenActive: boolean;
  onIndexChange: (index: number) => void;
  onClose: () => void;
}) {
  const s = useStyles();
  const insets = useSafeAreaInsets();

  const pager = useRef<FlatList<ListingImage>>(null);
  const scrollGesture = useNativeGesture();
  const [viewport, setViewport] = useState({ width: 0, height: 0 });
  const [selection, setSelection] = useState(() => resolveGallerySelection(images, { index: initialIndex }));
  const selected = resolveGallerySelection(images, selection);
  if (selected !== selection) setSelection(selected);
  const activeIndex = selected.index;
  const currentIndex = useRef(activeIndex);
  const currentImages = useRef(images);
  const needsAlignment = useRef(true);
  const pagerKey = `${viewport.width}:${JSON.stringify(images.map(image => image.id))}`;
  useLayoutEffect(() => {
    currentImages.current = images;
    currentIndex.current = selected.index;
  }, [images, selected]);
  useLayoutEffect(() => { needsAlignment.current = true; }, [pagerKey]);
  const onVisiblePageChanged = useCallback(({ viewableItems }: { viewableItems: { isViewable: boolean; index?: number | null; item?: ListingImage }[] }) => {
    const next = viewableItems.find(item => item.isViewable);
    if (!next || next.index === null || next.index === undefined) return;
    const nextIndex = next.index;
    const photo = currentImages.current[nextIndex];
    if (!photo || (next.item && next.item.id !== photo.id)) return;
    if (needsAlignment.current && nextIndex !== currentIndex.current) return;
    needsAlignment.current = false;
    currentIndex.current = nextIndex;
    setSelection(current => current.id === photo.id && current.index === nextIndex ? current : { id: photo.id, index: nextIndex });
    onIndexChange(nextIndex);
  }, [onIndexChange]);
  const [viewabilityConfig] = useState(() => ({ itemVisiblePercentThreshold: 60 }));

  return <View style={[s.gallery, {
    paddingTop: insets.top + 60,
    paddingBottom: insets.bottom + 76,
    paddingLeft: insets.left,
    paddingRight: insets.right,
  }]}>
    <View style={{ flex: 1 }} onLayout={({ nativeEvent: { layout } }) => {
      if (layout.width !== viewport.width || layout.height !== viewport.height) {
        // A height-only modal/inset update does not change horizontal pages.
        // Re-arming here would wait for a content-size event that may not recur.
        if (layout.width !== viewport.width) needsAlignment.current = true;
        setViewport({ width: layout.width, height: layout.height });
      }
    }}>
      {viewport.width > 0 && viewport.height > 0 ? <GestureDetector gesture={scrollGesture}>
        <FlatList
          key={pagerKey}
          ref={pager}
          data={images}
          keyExtractor={(photo) => photo.id}
          extraData={activeIndex}
          onViewableItemsChanged={onVisiblePageChanged}
          viewabilityConfig={viewabilityConfig}
          onScrollBeginDrag={() => { needsAlignment.current = false; }}
          horizontal
          pagingEnabled
          directionalLockEnabled
          decelerationRate="fast"
          bounces={false}
          showsHorizontalScrollIndicator={false}
          style={{ direction: I18nManager.isRTL ? "rtl" : "ltr" }}
          contentContainerStyle={{ direction: I18nManager.isRTL ? "rtl" : "ltr" }}
          initialScrollIndex={activeIndex}
          getItemLayout={(_, i) => ({ length: viewport.width, offset: viewport.width * i, index: i })}
          initialNumToRender={Math.min(3, images.length)}
          maxToRenderPerBatch={3}
          windowSize={3}
          removeClippedSubviews={false}
          onContentSizeChange={() => {
            if (!needsAlignment.current) return;
            pager.current?.scrollToOffset({ offset: viewport.width * currentIndex.current, animated: false });
            needsAlignment.current = false;
          }}
          onScrollToIndexFailed={() => {
            pager.current?.scrollToOffset({ offset: viewport.width * currentIndex.current, animated: false });
          }}
          renderItem={({ item: photo, index: i }) => <ZoomableGalleryImage
            {...getListingImageSources(photo, assetUrl)}
            width={viewport.width}
            height={viewport.height}
            active={screenActive && i === activeIndex}
            scrollGesture={scrollGesture}
            accessibilityLabel={`صورة الإعلان ${i + 1} من ${images.length}`}
          />}
        />
      </GestureDetector> : null}
    </View>
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="إغلاق الصور"
      style={[s.close, { top: insets.top + 10, right: insets.right + 16 }]}
      onPress={onClose}
    ><Icon name="close" color="white" size={28} /></Pressable>
    <View style={[s.galleryFooter, { bottom: insets.bottom + 12 }]} pointerEvents="none">
      <AppText style={s.galleryCounter}>{`${activeIndex + 1} من ${images.length}`}</AppText>
      <AppText style={s.galleryHint}>اسحب بين الصور · قرّب إصبعين أو انقر مرتين للتكبير</AppText>
    </View>
  </View>;
}

export default function ListingScreen() {
  const screenActive = useScreenActive();
  const feedback = useFeedback();
  const { colors } = useTheme();
  const s = useStyles();
  const { listingId } = useLocalSearchParams<{ listingId: string }>();
  const navigation = useNavigation();
  const { user } = useAuth();
  const bootstrap = useBootstrap();
  const insets = useSafeAreaInsets();
  const qc = useQueryClient();
  const [index, setIndex] = useState(0);
  const [gallery, setGallery] = useState(false);
  const [report, setReport] = useState(false);
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const [copiedListingId, setCopiedListingId] = useState("");
  useEffect(() => {
    if (!copiedListingId) return;
    const timer = setTimeout(() => setCopiedListingId(""), 1500);
    return () => clearTimeout(timer);
  }, [copiedListingId]);
  const copyListingNumber = async (id: string) => {
    try {
      if (!(await Clipboard.setStringAsync(id))) throw new Error("Clipboard write failed.");
      setCopiedListingId(id);
    } catch {
      feedback.error(undefined, "تعذّر نسخ رقم الإعلان.");
    }
  };
  const followScope = `${user?.id || "guest"}:${listingId}`;
  const currentFollowScope = useRef(followScope);
  useLayoutEffect(() => {
    currentFollowScope.current = followScope;
  }, [followScope]);
  const path = `/api/marketplace/listings/${encodeURIComponent(listingId || "")}`;
  const [visitId] = useState(() => Crypto.randomUUID());
  const listing = useQuery({
    queryKey: ["listing", listingId, visitId],
    queryFn: ({ signal }) => api.get<{ listing: Listing }>(path, { visit: visitId }, { signal }),
    enabled: !!listingId,
  });
  const similar = useQuery({
    queryKey: ["listing", listingId, "similar"],
    queryFn: async ({ signal }) => parseSimilarListings(
      await api.get<unknown>(path, { view: "similar" }, { signal }),
      listingId,
    ),
    enabled: !!listingId && listing.data?.listing.status === "published",
  });
  const images = (listing.data?.listing.images || []).filter(photo => photo.status === "approved");
  const photoWindow = useListingPhotoWindow(images.length, listingId);
  const detailVisible = screenActive && !gallery && !report;
  const similarPhotos = useListingThumbnailVisibility(similar.data ?? emptySimilarListings, detailVisible);
  const saved = useQuery({
    queryKey: ["favorite", user?.id, listingId],
    queryFn: ({ signal }) =>
      api.get<{
        favorited?: boolean;
        favorite?: boolean;
        isFavorite?: boolean;
      }>(`${path}/favorite`, undefined, { signal }),
    enabled: !!user,
  });
  const similarFollow = useQuery({
    queryKey: ["account", user?.id, "similar-follow", listingId],
    queryFn: ({ signal }) =>
      api.get<SimilarFollowState>(`${path}/similar-follow`, undefined, { signal }),
    enabled:
      !!user &&
      !!listingId &&
      listing.data?.listing.status === "published" &&
      listing.data.listing.sellerId !== user.id,
  });
  const follow = useMutation({
    mutationFn: (input: { userId: string; listingId: string }) =>
      api.post<SimilarFollowState>(
        `/api/marketplace/listings/${encodeURIComponent(input.listingId)}/similar-follow`,
        undefined,
        { idempotencyKey: Crypto.randomUUID() },
      ),
    onSuccess: (result, input) => {
      const scope = `${input.userId}:${input.listingId}`;
      if (scope !== currentFollowScope.current) return;
      qc.setQueryData(
        ["account", input.userId, "similar-follow", input.listingId],
        result,
      );
      void qc.invalidateQueries({
        queryKey: ["account", input.userId, "follows"],
      });
      feedback.success(result.isFollowing
        ? "سيصلك تنبيه عند نشر إعلان مشابه بدرجة قوية."
        : "تم إيقاف متابعة الإعلانات المشابهة.");
    },
    onError: (_error, input) => {
      const scope = `${input.userId}:${input.listingId}`;
      if (scope !== currentFollowScope.current) return;
      feedback.error(undefined, "تعذر تحديث متابعة الإعلانات المشابهة الآن.");
      // A disconnected response may still have changed the server state.
      void similarFollow.refetch();
    },
  });
  const seller = useQuery({
    queryKey: ["seller", listing.data?.listing.sellerId, "summary"],
    queryFn: ({ signal }) =>
      api.get<{
        seller: {
          id: string;
          name: string;
          picture?: string;
          ratingAverage: number;
          ratingCount: number;
          followerCount: number;
        };
      }>(
        `/api/marketplace/users/${encodeURIComponent(listing.data!.listing.sellerId)}/profile?summary=1`,
        undefined, { signal },
      ),
    enabled: !!listing.data?.listing.sellerId,
  });
  const favorite = useMutation({
    mutationFn: () =>
      api.post<{ isFavorite: boolean }>(`${path}/favorite`, undefined, {
        idempotencyKey: Crypto.randomUUID(),
      }),
    onSuccess: result => {
      if (typeof result.isFavorite === "boolean") feedback.success(result.isFavorite ? "أُضيف الإعلان للمفضلة" : "أُزيل الإعلان من المفضلة");
      void saved.refetch();
      void qc.invalidateQueries({
        queryKey: ["account", user?.id, "favorites"],
      });
    },
    onError: e => feedback.error(e, "تعذّر حفظ الإعلان. حاول مجددًا."),
  });
  const message = useMutation({
    mutationFn: () =>
      api.post<{ conversation: { id: string } }>(
        "/api/marketplace/conversations",
        { listingId },
        { idempotencyKey: Crypto.randomUUID() },
      ),
    onSuccess: (result) =>
      router.push(
        `/conversations/${encodeURIComponent(result.conversation.id)}`,
      ),
    onError: e => feedback.error(e, "تعذّر بدء المحادثة. حاول مجددًا."),
  });
  function requireUser(action: () => void) {
    if (!user) router.push("/auth");
    else action();
  }
  async function contact() {
    try {
      const result = await api.get<{ phoneNumber: string | null }>(
        `${path}/contact`,
      );
      if (!result.phoneNumber) {
        feedback.info("لم يضف المعلن رقمًا للتواصل. يمكنك مراسلته داخل السوق.");
        return;
      }
      await Linking.openURL(`tel:${result.phoneNumber}`);
    } catch (e) {
      feedback.error(e, "تعذّر الاتصال الآن. حاول مجددًا.");
    }
  }
  async function sendReport() {
    if (reason.trim().length < 2) {
      setError("اكتب سبب البلاغ.");
      return;
    }
    try {
      await api.post(
        `${path}/reports`,
        { reason: "other", details: reason.trim() },
        { idempotencyKey: Crypto.randomUUID() },
      );
      setReport(false);
      setReason("");
      feedback.success("تم إرسال البلاغ للإدارة");
    } catch (e) {
      setError(userMessage(e, "تعذّر إرسال البلاغ. حاول مجددًا."));
    }
  }
  const homeButton = (
    <Button
      title="الرئيسية"
      style={s.headerHome}
      onPress={() => {
        if (navigation.getState()?.routes.some(route => route.name === "(tabs)")) {
          router.dismissTo("/");
        } else {
          // A direct link can open details before any marketplace tab exists.
          router.dismissAll();
          router.replace("/");
        }
      }}
    />
  );
  if (listing.isPending)
    return (
      <Screen>
        <PageHeader title="تفاصيل الإعلان" titleColor={colors.primary} back compact right={homeButton} />
        <LoadingState />
      </Screen>
    );
  if (listing.isError || !listing.data)
    return (
      <Screen>
        <PageHeader title="تفاصيل الإعلان" titleColor={colors.primary} back compact right={homeButton} />
        <EmptyState
          title="الإعلان غير متاح"
          message={userMessage(listing.error, "تعذّر تحميل الإعلان. أعد المحاولة.")}
          action={
            <Button
              title="إعادة المحاولة"
              onPress={() => void listing.refetch()}
            />
          }
        />
      </Screen>
    );
  const item = listing.data.listing;
  const own = item.sellerId === user?.id;
  const categoryDefinition = bootstrap.data?.categories.find((c) => c.id === item.category);
  const category = categoryDefinition?.label || item.category;
  const attributes = item.attributes ?? {};
  const optionId = attributes.marketplaceCategoryOption;
  const optionLabel = categoryDefinition?.options.find((option) => option.id === optionId)?.label;
  const carModelLabel = typeof optionId === "string"
    ? categoryDefinition?.carModels?.[optionId]?.find((model) => model.id === attributes.marketplaceCarModel)?.label
    : undefined;
  const favorited = !!(
    saved.data?.favorited ||
    saved.data?.favorite ||
    saved.data?.isFavorite
  );
  return (
    <ListingCardRecoveryProvider revision={similar.dataUpdatedAt}>
    <Screen>
        <PageHeader
          title="تفاصيل الإعلان"
          titleColor={colors.primary}
          back
          compact
          right={
            <View style={s.headerActions}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="مشاركة الإعلان"
                style={s.headerIcon}
                onPress={() =>
                  void Share.share({
                    title: item.title,
                    message: `${item.title || "إعلان في سوق حمد"}\n${getApiBaseUrl()}/listings/${encodeURIComponent(item.id)}`,
                  }).then(result => {
                    if (result.action === Share.sharedAction) feedback.info("تمت مشاركة الإعلان");
                  }).catch(e => feedback.error(e, "تعذّرت مشاركة الإعلان. حاول مجددًا."))
                }
              >
                <Icon name="share-outline" />
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="حفظ في المفضلة"
                style={s.headerIcon}
                onPress={() => requireUser(() => favorite.mutate())}
              >
                <Icon
                  name={favorited ? "heart" : "heart-outline"}
                  color={favorited ? colors.danger : colors.text}
                />
              </Pressable>
              {homeButton}
            </View>
          }
        />
      <FlatList
        key={listingId}
        style={{ flex: 1 }}
        contentContainerStyle={{ paddingBottom: 110 + insets.bottom }}
        onLayout={photoWindow.onViewportLayout}
        onScroll={photoWindow.onScroll}
        scrollEventThrottle={48}
        data={item.status === "published" ? similar.data ?? emptySimilarListings : emptySimilarListings}
        keyExtractor={candidate => candidate.id}
        initialNumToRender={3}
        maxToRenderPerBatch={4}
        windowSize={5}
        removeClippedSubviews={false}
        renderItem={({ item: candidate }) => (
          <View style={s.similarRow}><ListingCard listing={candidate} thumbnailOnly imageVisible={detailVisible && similarPhotos.visible.has(candidate.id)} /></View>
        )}
        onViewableItemsChanged={similarPhotos.onViewableItemsChanged}
        viewabilityConfig={similarPhotos.viewabilityConfig}
        ListHeaderComponent={
        <View style={s.content}>
          <View style={s.summary}>
            <AppText variant="title" accessibilityRole="header" style={s.listingTitle}>
              {item.title}
            </AppText>
            <ListingPrice price={item.price} priceMode={item.priceMode} size={22} textStyle={s.listingPrice} />
            <View style={s.meta}>
              <AppText variant="caption" style={s.metaText}>{category}</AppText>
              <View style={s.metaItem}>
                <Icon name="location-outline" size={16} color={colors.muted} />
                <AppText variant="caption" style={s.metaText}>{item.city || "السعودية"}</AppText>
              </View>
              {item.createdAt ? (
                <View style={s.metaItem}>
                  <Icon name="time-outline" size={15} color={colors.muted} />
                  <AppText variant="caption" style={s.metaText}>
                    {new Date(item.createdAt).toLocaleDateString("ar-SA")}
                  </AppText>
                </View>
              ) : null}
            </View>
          </View>
          <Card>
            <AppText variant="heading" accessibilityRole="header" style={s.sectionTitle}>
              عن الإعلان
            </AppText>
            <AppText style={s.description}>
              {item.description || "لم يضف المعلن وصفًا."}
            </AppText>
            {item.condition && marketplaceCategoryUsesCondition(item.category, item.attributes?.marketplaceCategoryOption) ? (
              <View style={s.attribute}>
                <AppText variant="caption" style={s.attributeLabel}>الحالة</AppText>
                <AppText variant="label" style={s.attributeValue}>
                  {
                    {
                      new: "جديد",
                      used: "مستعمل",
                      like_new: "شبه جديد",
                      damaged: "يحتاج إصلاح",
                    }[item.condition]
                  }
                </AppText>
              </View>
            ) : null}
            {Object.entries(attributes)
              .filter(
                ([key, value]) =>
                  !key.startsWith("_") &&
                  ["string", "number", "boolean"].includes(typeof value) &&
                  !(key === "marketplaceCategoryOption" && item.category === "cars" && optionLabel && attributes.brand === optionLabel) &&
                  !(key === "marketplaceCarModel" && carModelLabel && attributes.model === carModelLabel),
              )
              .slice(0, 12)
              .map(([key, value]) => (
                <View key={key} style={s.attribute}>
                  <AppText variant="caption" style={s.attributeLabel}>
                    {key === "marketplaceCategoryOption" ? (item.category === "cars" ? "العلامة" : "التصنيف الفرعي")
                      : key === "marketplaceCarModel" ? "الموديل" : formatAttributeLabel(key)}
                  </AppText>
                  {isMonetaryListingAttribute(key) && typeof value === "number" ? (
                    <SaudiRiyalAmount amount={value} size={14} variant="body" style={s.attributeAmount} textStyle={s.attributeValue} />
                  ) : <AppText variant="label" style={s.attributeValue}>
                    {key === "marketplaceCategoryOption"
                      ? optionLabel || "غير محدد"
                      : key === "marketplaceCarModel"
                        ? carModelLabel || String(value)
                        : formatAttributeValue(key, value)}
                  </AppText>}
                </View>
              ))}
          </Card>
          <View style={s.photos} onLayout={photoWindow.onPhotosLayout}>
            {images.length ? images.map((photo, i) => <View key={photo.id} style={s.photoFrame}>
              {detailVisible && i >= photoWindow.range.first && i <= photoWindow.range.last ? <ProgressiveListingImage
                key={`${photo.displayUrl}|${photo.thumbnailUrl}|${photo.originalUrl}`}
                inlineDetail
                previewSource={getListingImageSources(photo, assetUrl).previewSource}
                thumbnailSource={assetUrl(photo.thumbnailUrl)}
                contentFit="cover"
                accessibilityLabel={`صورة الإعلان ${i + 1} من ${images.length}`}
                renderImage={(layers) => <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`فتح صورة الإعلان ${i + 1} من ${images.length}`}
                  style={StyleSheet.absoluteFill}
                  onPress={() => { setIndex(i); setGallery(true); }}
                >{layers}</Pressable>}
              /> : <Pressable
                accessibilityRole="button"
                accessibilityLabel={`فتح صورة الإعلان ${i + 1} من ${images.length}`}
                style={[StyleSheet.absoluteFill, { alignItems: "center", justifyContent: "center" }]}
                onPress={() => { setIndex(i); setGallery(true); }}
              ><Icon name="image-outline" size={30} color={colors.muted} /></Pressable>}
              <View pointerEvents="none" style={s.counter}>
                <Icon name="expand-outline" size={14} color="white" />
                <AppText style={s.photoCounterText}>{`${i + 1} من ${images.length}`}</AppText>
              </View>
            </View>) : <View style={s.photoFrame}>
              <ListingPhotoPlaceholder accessibilityLabel="صور الإعلان غير متاحة" message="صور الإعلان غير متاحة" />
            </View>}
          </View>
          <Pressable
            onPress={() =>
              router.push(`/sellers/${encodeURIComponent(item.sellerId)}`)
            }
          >
            <Card style={s.seller}>
              <View style={s.avatar}>
                {seller.data?.seller.picture ? (
                  <Image
                    source={assetUrl(seller.data.seller.picture)}
                    style={{ height: 50, width: 50, borderRadius: 18 }}
                  />
                ) : (
                  <Icon name="person-outline" color={colors.primary} />
                )}
              </View>
              <View style={s.sellerInfo}>
                <AppText variant="label" style={s.sellerName}>
                  {seller.data?.seller.name || "المعلن"}
                </AppText>
                <View style={s.metaItem}>
                  <Icon name="star" size={12} color={colors.warning} />
                  <AppText variant="caption" style={s.metaText}>
                    {seller.data?.seller.ratingAverage?.toFixed(1) || "—"} ·{" "}
                    {seller.data?.seller.ratingCount || 0} تقييم
                  </AppText>
                </View>
              </View>
              <Icon name="chevron-back" size={18} color={colors.muted} />
            </Card>
          </Pressable>
          {!own ? (
            <View style={{ gap: 8 }}>
              <Button
                title={
                  user && similarFollow.isError
                    ? "إعادة تحميل حالة المتابعة"
                    : similarFollow.data?.isFollowing
                      ? "إيقاف متابعة المشابه"
                      : "تابع الإعلانات المشابهة"
                }
                icon={
                  similarFollow.data?.isFollowing
                    ? "notifications-off-outline"
                    : "notifications-outline"
                }
                variant={similarFollow.data?.isFollowing ? "secondary" : "primary"}
                loading={follow.isPending || (!!user && similarFollow.isFetching)}
                disabled={similarFollow.data?.canFollow === false}
                onPress={() => requireUser(() => {
                  if (similarFollow.isError || !similarFollow.data) {
                    void similarFollow.refetch();
                    return;
                  }
                  follow.mutate({ userId: user!.id, listingId });
                })}
              />
            </View>
          ) : null}
          <Button
            title="الإبلاغ عن الإعلان"
            variant="ghost"
            icon="flag-outline"
            onPress={() => requireUser(() => setReport(true))}
          />
          <View style={s.listingNumber}>
            <AppText variant="caption" selectable style={[s.metaText, s.listingNumberText]}>
              رقم الإعلان: {item.id}
            </AppText>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="نسخ رقم الإعلان"
              onPress={() => void copyListingNumber(item.id)}
              style={({ pressed }) => [s.copyButton, pressed && s.copyButtonPressed]}
            >
              <Icon name={copiedListingId === item.id ? "checkmark" : "copy-outline"} size={18} color={colors.primary} />
            </Pressable>
          </View>
          {item.status === "published" && !!similar.data?.length ? (
            <AppText variant="heading" accessibilityRole="header" style={s.sectionTitle}>
              إعلانات مشابهة
            </AppText>
          ) : null}
        </View>
        }
        ListFooterComponent={item.status === "published" && (similar.isPending || similar.isError) ? (
          <View style={s.similarNotice} accessibilityLiveRegion="polite">
            <AppText variant="caption" style={s.metaText}>
              {similar.isPending ? "جارٍ تحميل الإعلانات المشابهة…" : "تعذّر تحميل الإعلانات المشابهة."}
            </AppText>
            {similar.isError ? <Button
              title="إعادة المحاولة"
              variant="ghost"
              loading={similar.isFetching}
              onPress={() => void similar.refetch()}
            /> : null}
          </View>
        ) : undefined}
      />
      <View style={[s.actions, { paddingBottom: Math.max(18, insets.bottom + 12) }]}>
        {own ? (
          <Button
            title="إدارة إعلانك"
            icon="create-outline"
            onPress={() =>
              router.push(`/create/${encodeURIComponent(item.id)}`)
            }
          />
        ) : (
          <View style={{ flexDirection: "row-reverse", gap: 10 }}>
            <Button
              title="راسل المعلن"
              icon="chatbubble-ellipses-outline"
              loading={message.isPending}
              onPress={() => requireUser(() => message.mutate())}
              style={{ flex: 1 }}
            />
            <Button
              title="اتصال"
              icon="call-outline"
              variant="secondary"
              onPress={() => void contact()}
            />
          </View>
        )}
      </View>
      <Modal
        visible={gallery}
        transparent
        animationType="fade"
        onRequestClose={() => setGallery(false)}
      >
        <GestureHandlerRootView style={{ flex: 1 }}>
          {gallery && images.length ? <ListingGallery
            images={images}
            initialIndex={index}
            screenActive={screenActive}
            onIndexChange={setIndex}
            onClose={() => setGallery(false)}
          /> : null}
        </GestureHandlerRootView>
      </Modal>
      <Modal
        visible={report}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => setReport(false)}
      >
        <Screen scroll feedbackModal>
          <PageHeader
            title="الإبلاغ عن الإعلان"
            back={false}
            right={
              <Pressable onPress={() => setReport(false)}>
                <Icon name="close" />
              </Pressable>
            }
          />
          <Card>
            <AppText>
              ساعدنا في الحفاظ على جودة السوق. وضّح سبب البلاغ لتراجعه الإدارة.
            </AppText>
            <Field
              label="سبب البلاغ"
              value={reason}
              onChangeText={setReason}
              multiline
              maxLength={120}
            />
            {error ? <AppText color={colors.danger}>{error}</AppText> : null}
            <Button title="إرسال البلاغ" onPress={() => void sendReport()} />
          </Card>
        </Screen>
      </Modal>
    </Screen>
    </ListingCardRecoveryProvider>
  );
}
const useStyles = createThemedStyles((colors) => StyleSheet.create({
  headerActions: { flexDirection: "row-reverse", alignItems: "center", gap: 2 },
  headerIcon: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  headerHome: { borderRadius: 13, paddingHorizontal: 12, marginLeft: 3 },
  photos: { gap: listingPhotoGap },
  photoFrame: {
    height: listingPhotoHeight,
    borderRadius: 8,
    overflow: "hidden",
    backgroundColor: colors.imageBackground,
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
  },
  counter: {
    position: "absolute",
    right: 12,
    top: 12,
    flexDirection: "row",
    gap: 6,
    backgroundColor: colors.mediaOverlay,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 10,
  },
  photoCounterText: { color: colors.white, fontFamily: fonts.medium, fontSize: 12, lineHeight: 18 },
  content: { padding: 20, gap: 20 },
  summary: { gap: 6 },
  listingTitle: { color: colors.primary, fontSize: 24, lineHeight: 36 },
  listingPrice: { fontFamily: fonts.bold, fontSize: 22, lineHeight: 33 },
  sectionTitle: { fontSize: 17, lineHeight: 26 },
  description: { fontSize: 15, lineHeight: 27 },
  listingNumber: { flexDirection: "row-reverse", alignItems: "center", justifyContent: "center", gap: 8 },
  listingNumberText: { flexShrink: 1, textAlign: "center" },
  copyButton: { width: 44, height: 44, borderRadius: 8, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, alignItems: "center", justifyContent: "center" },
  copyButtonPressed: { backgroundColor: colors.primarySoft },
  similarRow: { paddingHorizontal: 20, paddingBottom: 12 },
  similarNotice: { paddingHorizontal: 20, paddingBottom: 12, gap: 8 },
  meta: { flexDirection: "row-reverse", flexWrap: "wrap", alignItems: "center", columnGap: 12, rowGap: 4 },
  metaItem: { flexDirection: "row-reverse", alignItems: "center", gap: 5, flexShrink: 1 },
  metaText: { fontFamily: fonts.medium, fontSize: 13, lineHeight: 21, flexShrink: 1 },
  attribute: {
    flexDirection: "row-reverse",
    justifyContent: "space-between",
    alignItems: "flex-start",
    gap: 12,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingTop: 12,
  },
  attributeLabel: { fontFamily: fonts.medium, fontSize: 13, lineHeight: 22, flexShrink: 1 },
  attributeValue: { fontFamily: fonts.medium, fontSize: 14, lineHeight: 23, textAlign: "left", flexShrink: 1 },
  attributeAmount: { flexShrink: 1 },
  seller: { flexDirection: "row-reverse", alignItems: "center", gap: 13 },
  sellerInfo: { flex: 1, minWidth: 0 },
  sellerName: { fontSize: 15, lineHeight: 24 },
  avatar: {
    height: 50,
    width: 50,
    borderRadius: 18,
    backgroundColor: colors.primarySoft,
    alignItems: "center",
    justifyContent: "center",
  },
  actions: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    padding: 18,
    paddingBottom: 28,
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  gallery: { flex: 1, backgroundColor: "#08111D", direction: "ltr" },
  close: {
    position: "absolute",
    top: 58,
    right: 25,
    zIndex: 2,
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#FFFFFF18",
    borderRadius: 22,
  },
  galleryFooter: {
    position: "absolute",
    bottom: 36,
    left: 20,
    right: 20,
    alignItems: "center",
    gap: 8,
  },
  galleryCounter: {
    color: "white",
    backgroundColor: "#14243A99",
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 14,
    fontSize: 13,
  },
  galleryHint: { color: "#FFFFFFCC", fontSize: 12 },
}));
