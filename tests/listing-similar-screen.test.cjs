const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");
const ts = require("typescript");
const { userMessage } = require("../src/core/errors.ts");
const { canShowListingCardPhoto, getListingCover, getCardThumbnail, getListingCardImageSources } = require("../src/core/listing-image-sources.ts");
const { formatArabicNumber, formatAttributeLabel, formatAttributeValue, isMonetaryListingAttribute } = require("../src/core/presentation.ts");

function declaration(file, name) {
  const filename = path.resolve(__dirname, file);
  const source = ts.createSourceFile(filename, fs.readFileSync(filename, "utf8"), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  return source.statements.find(node => ts.isFunctionDeclaration(node) && node.name?.text === name).getText(source);
}
const ui = ["ListingCard", "ListingPrice", "SaudiRiyalAmount"].map(name => declaration("../src/ui/index.tsx", name)).join("\n");
const code = ts.transpileModule(`${declaration("../src/features/marketplace/listing-screen.tsx", "ListingScreen")}\n${ui}\nmodule.exports = { ListingScreen, ListingCard, ListingPrice, SaudiRiyalAmount };`, {
  compilerOptions: { jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
}).outputText;
const fixture = (id, fields = {}) => ({ id, sellerId: "seller", category: "cars", status: "published", title: id, images: [], attributes: {}, ...fields });
const nodes = (node, type) => {
  if (!node || typeof node !== "object") return [];
  if (Array.isArray(node)) return node.flatMap(child => nodes(child, type));
  return [...(node.type === type ? [node] : []), ...nodes(node.props?.children, type)];
};
const text = node => typeof node === "string" ? node : Array.isArray(node) ? node.map(text).join("") : node && typeof node === "object" ? text(node.props?.children) : "";

function harness(initial = {}, platform = "ios") {
  const queries = [], requests = [], navigations = [], effects = [];
  const listingStyle = {};
  const listingShadowStyle = { boxShadow: "card shadow" };
  let base = { data: { listing: fixture("source") }, isPending: false, isError: false };
  let similar = { data: [], isPending: false, isError: false, refetch: () => { requests.push("retry-similar"); } , ...initial };
  let navigationRoutes = [{ name: "(tabs)" }, { name: "listings/[listingId]" }];
  let categories = [];
  const module = { exports: {} };
  const jsx = (type, props, key) => ({ type, props, key });
  const controls = Object.fromEntries(["View", "FlatList", "Screen", "PageHeader", "Icon", "AppText", "Button", "Card", "Pressable", "Modal", "Field", "EmptyState", "LoadingState", "Image", "ListingCardImage", "ListingNoPhoto", "ListingPhotoPlaceholder", "GalleryPreviewProvider", "ListingCardRecoveryProvider", "GestureHandlerRootView", "ListingGallery", "ProgressiveListingImage"].map(name => [name, name]));
  const photoWindow = { range: { first: 0, last: 2 }, onViewportLayout: () => {}, onScroll: () => {}, onPhotosLayout: () => {} };
  vm.runInNewContext(code, {
    module, exports: module.exports, ...controls,
    Platform: { OS: platform }, formatArabicNumber, formatAttributeLabel, formatAttributeValue, isMonetaryListingAttribute,
    useWindowDimensions: () => ({ fontScale: 1 }), listingCardFontSize: 13,
    require: name => {
      if (name === "../../assets/saudi-riyal-symbol.png") return fs.realpathSync(path.resolve(__dirname, "../assets/saudi-riyal-symbol.png"));
      assert.equal(name, "react/jsx-runtime");
      return { jsx, jsxs: jsx };
    },
    useFeedback: () => ({}), useTheme: () => ({ colors: {} }), useStyles: () => ({ listing: listingStyle, listingShadow: listingShadowStyle }),
    useLocalSearchParams: () => ({ listingId: "source" }), useAuth: () => ({ user: null }),
    useNavigation: () => ({ getState: () => ({ routes: navigationRoutes }) }),
    useBootstrap: () => ({ data: { categories } }), useSafeAreaInsets: () => ({ bottom: 0 }),
    useQueryClient: () => ({}), useState: value => [typeof value === "function" ? value() : value, () => {}],
    useRef: current => ({ current }), useEffect: () => {}, useLayoutEffect: fn => effects.push(fn), useMutation: () => ({}),
    useListingPhotoWindow: () => photoWindow,
    useQuery: options => { queries.push(options); return options.queryKey[0] === "listing" ? options.queryKey[2] === "similar" ? similar : base : {}; },
    Crypto: { randomUUID: () => "00000000-0000-4000-8000-000000000001" },
    api: { get: async (...args) => { requests.push(args); return { listings: [] }; } },
    parseSimilarListings: value => value.listings,
    router: {
      push: route => navigations.push(route),
      dismissTo: route => navigations.push(["dismissTo", route]),
      dismissAll: () => navigations.push(["dismissAll"]),
      replace: route => navigations.push(["replace", route]),
    },
    fonts: {}, StyleSheet: { absoluteFill: {} },
    canShowListingCardPhoto, getListingCover, getCardThumbnail, getListingCardImageSources, userMessage,
    assetUrl: value => value,
    useScreenActive: () => true, emptySimilarListings: [],
    useListingThumbnailVisibility: () => ({ visible: new Set(["first"]), onViewableItemsChanged: () => {}, viewabilityConfig: {} }),
  });
  return {
    queries, requests, navigations, photoWindow, ...module.exports,
    render: () => module.exports.ListingScreen(),
    card: (item, props = {}) => module.exports.ListingCard({ listing: item, ...props }),
    similar: value => { similar = { ...similar, ...value }; },
    base: value => { base = { ...base, ...value }; },
    categories: value => { categories = value; },
    navigationRoutes: value => { navigationRoutes = value; },
  };
}

test("detail keeps both back and Home available in loaded, loading and error states", () => {
  const h = harness();
  for (const status of [{}, { isPending: true }, { isPending: false, isError: true }]) {
    h.base(status);
    const header = nodes(h.render(), "PageHeader")[0];
    assert.equal(header.props.back, true);
    const home = nodes(header.props.right, "Button").find(button => button.props.title === "الرئيسية");
    assert.ok(home);
    home.props.onPress();
  }
  assert.deepEqual(h.navigations, Array.from({ length: 3 }, () => ["dismissTo", "/"]));
  h.navigationRoutes(Array.from({ length: 10 }, () => ({ name: "listings/[listingId]" })));
  nodes(nodes(h.render(), "PageHeader")[0].props.right, "Button")[0].props.onPress();
  assert.deepEqual(h.navigations.slice(-2), [["dismissAll"], ["replace", "/"]]);
});

test("the actual detail places the same native cards after every old section and the ad ID", () => {
  const h = harness({ data: [fixture("first"), fixture("second")] });
  const tree = h.render();
  const list = nodes(tree, "FlatList")[0];
  assert.equal(nodes(tree, "FlatList").length, 1, "No nested vertical list is introduced");
  assert.equal(list.props.removeClippedSubviews, false, "Existing detail/gallery preview hosts remain mounted");
  assert.equal(list.props.onScroll, h.photoWindow.onScroll);
  assert.equal(list.props.onLayout, h.photoWindow.onViewportLayout);
  const headerText = text(list.props.ListHeaderComponent);
  assert.ok(headerText.endsWith("إعلانات مشابهة"));
  assert.ok(headerText.indexOf("رقم الإعلان: source") < headerText.lastIndexOf("إعلانات مشابهة"));
  const row = list.props.renderItem({ item: list.props.data[0] });
  const card = row.props.children;
  assert.equal(typeof card.type, "function");
  assert.equal(card.type.name, "ListingCard");
  assert.equal(card.props.listing, list.props.data[0]);
  assert.equal(card.props.thumbnailOnly, true);
  assert.equal(card.props.imageVisible, true);
  assert.equal(list.props.renderItem({ item: list.props.data[1] }).props.children.props.imageVisible, false);
  assert.equal(card.props.onPress, undefined, "The shared card retains its existing Router navigation");
  assert.equal(list.props.keyExtractor(list.props.data[0]), "first");
  const actualCard = h.card(fixture("first"));
  nodes(actualCard, "Pressable")[0].props.onPress();
  assert.equal(h.navigations[0], "/listings/first");
  assert.equal(nodes(tree, "PageHeader")[0].props.title, "تفاصيل الإعلان");
  assert.ok(nodes(tree, "Button").some(node => node.props.title === "راسل المعلن"));
});

test("car details show the brand and model once when catalogue data duplicates the listing attributes", () => {
  const h = harness();
  h.categories([{ id: "cars", label: "السيارات", options: [{ id: "nissan", label: "نيسان" }], carModels: { nissan: [{ id: "patrol", label: "باترول" }] } }]);
  const catalogueAttributes = { marketplaceCategoryOption: "nissan", marketplaceCarModel: "patrol" };
  for (const attributes of [catalogueAttributes, { brand: "نيسان", model: "باترول", ...catalogueAttributes }]) {
    h.base({ data: { listing: fixture("source", { attributes }) } });
    const header = nodes(h.render(), "FlatList")[0].props.ListHeaderComponent;
    const specText = nodes(header, "AppText").map(text);
    for (const value of ["العلامة", "نيسان", "الموديل", "باترول"]) assert.equal(specText.filter(valueText => valueText === value).length, 1);
    assert.ok(!specText.includes("تفصيل إضافي"));
  }
});

test("zero matches hide the section and independent loading/errors preserve the same detail key", () => {
  const h = harness();
  const empty = nodes(h.render(), "FlatList")[0];
  assert.equal(empty.props.data.length, 0);
  assert.ok(!text(empty.props.ListHeaderComponent).includes("إعلانات مشابهة"));
  assert.equal(empty.props.ListFooterComponent, undefined);
  h.similar({ isPending: true });
  const loading = nodes(h.render(), "FlatList")[0];
  assert.equal(loading.key, empty.key);
  assert.equal(loading.props.ListHeaderComponent.type, empty.props.ListHeaderComponent.type);
  assert.ok(text(loading.props.ListFooterComponent).includes("جارٍ تحميل"));
  h.similar({ isPending: false, isError: true });
  const failed = nodes(h.render(), "FlatList")[0];
  assert.equal(failed.key, empty.key);
  assert.ok(text(failed.props.ListHeaderComponent).includes("source"));
  nodes(failed.props.ListFooterComponent, "Button")[0].props.onPress();
  assert.equal(h.requests.at(-1), "retry-similar");
});

test("public similar reads use the existing endpoint and a separate cancellable cache key", async () => {
  const h = harness(); h.render();
  const query = h.queries.find(query => query.queryKey[2] === "similar");
  assert.deepEqual(Array.from(query.queryKey), ["listing", "source", "similar"]);
  assert.equal(query.enabled, true, "Guest browsing requires no follow or account");
  const controller = new AbortController();
  await query.queryFn({ signal: controller.signal });
  assert.equal(h.requests[0][0], "/api/marketplace/listings/source");
  assert.equal(h.requests[0][1].view, "similar");
  assert.equal(h.requests[0][2].signal, controller.signal);
  h.base({ data: { listing: fixture("source", { status: "draft" }) } });
  h.render();
  assert.equal(h.queries.filter(query => query.queryKey[2] === "similar").at(-1).enabled, false);
});

test("the actual published card withholds its photo until the matching listing details are present", () => {
  const h = harness();
  const thumbnail = "https://images.test/thumbnail.webp";
  const photo = { listingId: "first", status: "approved", thumbnailUrl: thumbnail };
  const listing = fixture("first", { title: "عنوان الإعلان", city: "الرياض", price: 100, images: [photo] });

  for (const title of [undefined, " "]) {
    assert.equal(nodes(h.card({ ...listing, title }), "ListingCardImage").length, 0);
  }
  const ready = h.card(listing);
  assert.ok(text(ready).includes(listing.title));
  assert.ok(text(ready).includes(listing.city));
  assert.deepEqual(Array.from(nodes(ready, "ListingCardImage")[0].props.sources), [thumbnail]);

  const mismatched = h.card({ ...listing, images: [{ ...photo, listingId: "other" }] });
  assert.equal(nodes(mismatched, "ListingCardImage")[0].props.sources.length, 0);
});

test("the shared listing card shows only numeric prices and labels its icon counts for screen readers", () => {
  const h = harness();
  for (const price of [undefined, "bid", "negotiable", -1, NaN, Infinity]) {
    const card = h.card(fixture("first", { price }));
    assert.equal(nodes(card, h.SaudiRiyalAmount).length, 0);
    assert.doesNotMatch(text(card), /على السوم|قابل للتفاوض|السعر/);
  }
  for (const fields of [{ price: 0 }, { price: 1250, priceMode: "negotiable" }]) {
    const card = h.card(fixture("first", { ...fields, views: 27, messageCount: 0 }));
    const amount = nodes(card, h.SaudiRiyalAmount)[0];
    const displayedAmount = h.SaudiRiyalAmount(amount.props);
    assert.match(nodes(displayedAmount, "Image")[0].props.source, /saudi-riyal-symbol\.png$/);
    assert.deepEqual(nodes(card, "Icon").map(icon => icon.props.name), ["location-outline", "time-outline", "eye-outline", "chatbubbles-outline"]);
    assert.ok(nodes(card, "Icon").every(icon => icon.props.size === amount.props.size));
    assert.ok(text(displayedAmount).includes(formatArabicNumber(fields.price)));
    assert.doesNotMatch(text(card), /قابل للتفاوض|مشاهدة|رسائل/);
    assert.equal(nodes(card, "Pressable")[0].props.accessibilityHint, `السعر ${formatArabicNumber(fields.price)} ريال سعودي، عدد المشاهدات ${formatArabicNumber(27)}، عدد الرسائل ${formatArabicNumber(0)}`);
  }
  const negotiablePrice = h.ListingPrice({ price: 1250.5, priceMode: "negotiable", size: 22 });
  assert.equal(negotiablePrice.type, h.SaudiRiyalAmount);
  assert.equal(negotiablePrice.props.note, "(قابل للتفاوض)");
  assert.equal(text(h.ListingPrice({ price: "bid", size: 22 })), "على السوم");
});

test("a scrolling card can keep its appearance static while retaining listing navigation", () => {
  const h = harness();
  const item = fixture("first");
  const ordinary = nodes(h.card(item), "Pressable")[0];
  const shadowed = nodes(h.card(item, { pressFeedback: false }), "Pressable")[0];
  const flat = nodes(h.card(item, { pressFeedback: false, showShadow: false }), "Pressable")[0];
  const [normalStyle, pressed] = ordinary.props.style({ pressed: true });
  assert.deepEqual(Array.from(shadowed.props.style), Array.from(normalStyle));
  assert.strictEqual(flat.props.style, normalStyle[0]);
  assert.equal(typeof normalStyle[1].boxShadow, "string");
  assert.equal(flat.props.style.boxShadow, undefined);
  assert.equal(pressed.opacity, 0.9);
  flat.props.onPress();
  assert.deepEqual(h.navigations, ["/listings/first"]);
  const android = harness({}, "android");
  const [androidStyle] = nodes(android.card(item), "Pressable")[0].props.style({ pressed: false });
  assert.equal(androidStyle.boxShadow, undefined);
  assert.ok(!Array.isArray(androidStyle));
});
