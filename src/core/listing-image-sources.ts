import type { Listing } from "./types";

type ListingImageSources = {
  originalUrl?: string | null;
  displayUrl?: string | null;
  thumbnailUrl?: string | null;
};

export function canShowListingCardPhoto(listing: Pick<Listing, "id" | "status" | "title">) {
  if (listing.status !== "published") return true;
  // Optional fields have card labels of their own. A published card still
  // needs an identity and a readable title before it can display its cover.
  return typeof listing.id === "string" && !!listing.id.trim() &&
    typeof listing.title === "string" && !!listing.title.trim();
}

export function getListingCover(listing: Listing) {
  if (!canShowListingCardPhoto(listing)) return undefined;
  const images = listing.status === "published"
    ? listing.images?.filter(image => image.status === "approved" && (!image.listingId || image.listingId === listing.id))
    : listing.images;
  return images?.find(image => image.isPrimary) ?? images?.[0];
}

export function getCardThumbnail(
  image: ListingImageSources | undefined,
  resolve: (url?: string | null) => string | undefined,
) {
  const thumbnail = resolve(image?.thumbnailUrl);
  // Legacy records can point all three fields to the same original file.
  if (thumbnail && thumbnail !== resolve(image?.displayUrl) && thumbnail !== resolve(image?.originalUrl))
    return thumbnail;
  return undefined;
}

/** Prefer the retained display derivative on every viewing surface. Legacy records
 * still fall back to their original/thumbnail URL without inventing CDN paths. */
export function getListingImageSources(
  image: ListingImageSources | null | undefined,
  resolve: (url?: string | null) => string | undefined,
) {
  const original = resolve(image?.originalUrl);
  const display = resolve(image?.displayUrl);
  const thumbnail = resolve(image?.thumbnailUrl);
  return {
    source: display || original || thumbnail,
    previewSource: display || thumbnail || original,
    thumbnailSource: thumbnail,
  };
}

/** Cards start with the smallest server derivative and fall back on real load errors. */
export function getListingCardImageSources(
  image: ListingImageSources | null | undefined,
  resolve: (url?: string | null) => string | undefined,
) {
  return [...new Set([
    resolve(image?.thumbnailUrl), resolve(image?.displayUrl), resolve(image?.originalUrl),
  ].filter((url): url is string => !!url))];
}
