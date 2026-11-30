export const listingPhotoHeight = 210;
export const listingPhotoGap = 10;

/** Return only the photos intersecting the measured viewport. */
export function getListingPhotoWindow(
  count: number,
  photosTop: number | null,
  scrollY: number,
  viewportHeight: number,
) {
  if (count <= 0) return { first: 0, last: -1 };
  if (photosTop === null || !Number.isFinite(viewportHeight) || viewportHeight <= 0)
    return { first: 0, last: -1 };
  const stride = listingPhotoHeight + listingPhotoGap;
  const top = Math.max(0, Number.isFinite(scrollY) ? scrollY : 0) - photosTop;
  const bottom = top + viewportHeight;
  const totalHeight = count * stride - listingPhotoGap;
  if (bottom <= 0 || top >= totalHeight)
    return { first: 0, last: -1 };
  return {
    first: Math.max(0, Math.floor((top + listingPhotoGap) / stride)),
    last: Math.min(count - 1, Math.ceil(bottom / stride) - 1),
  };
}
