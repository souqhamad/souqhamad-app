import { useCallback, useLayoutEffect, useMemo, useRef, useState } from "react";
import { assetUrl } from "../../core/api";
import { getCardThumbnail, getListingCover } from "../../core/listing-image-sources";
import type { Listing } from "../../core/types";
import { useListingPhotoCache } from "../../ui/gallery-preview-context";

const viewabilityConfig = { itemVisiblePercentThreshold: 1 };

export function useListingThumbnailVisibility(items: Listing[], active: boolean) {
  const cache = useListingPhotoCache();
  const pending = useRef(new Map<string, () => void>());
  const [visible, setVisible] = useState<ReadonlySet<string>>(() => new Set());
  const thumbnails = useMemo(() => new Map(items.map(item =>
    [item.id, getCardThumbnail(getListingCover(item), assetUrl)])), [items]);
  const current = useRef({ active, cache, thumbnails });
  useLayoutEffect(() => {
    current.current = { active, cache, thumbnails };
    const available = new Set(thumbnails.values());
    for (const [url, cancel] of pending.current) {
      if (!available.has(url)) {
        cancel();
        pending.current.delete(url);
      }
    }
  }, [active, cache, thumbnails]);
  useLayoutEffect(() => {
    const requests = pending.current;
    return () => {
      for (const cancel of requests.values()) cancel();
      requests.clear();
    };
  }, [cache]);

  const onViewableItemsChanged = useCallback(({ viewableItems }: { viewableItems: { item: Listing; isViewable: boolean }[] }) => {
    const { active, cache, thumbnails } = current.current;
    const ids = new Set<string>();
    for (const { isViewable, item } of viewableItems) {
      if (!isViewable || !thumbnails.has(item.id)) continue;
      ids.add(item.id);
      const url = thumbnails.get(item.id);
      if (!active || !cache || !url || pending.current.has(url)) continue;
      const cancel = cache.keepLoading(url, () => pending.current.delete(url));
      if (cancel) pending.current.set(url, cancel);
    }
    setVisible(previous => previous.size === ids.size && [...ids].every(id => previous.has(id)) ? previous : ids);
  }, []);

  return { visible, onViewableItemsChanged, viewabilityConfig };
}
