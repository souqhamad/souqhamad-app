import { useCallback, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { assetUrl } from "../../core/api";
import { getCardThumbnail, getListingCover } from "../../core/listing-image-sources";
import type { Listing } from "../../core/types";
import { useListingPhotoCache } from "../../ui/gallery-preview-context";

const viewabilityConfig = { itemVisiblePercentThreshold: 1 };

/** Keeps feed viewability changes scoped to the rows that actually changed. */
class ListingThumbnailVisibilityStore {
  private visible = new Set<string>();
  private listeners = new Map<string, Set<() => void>>();

  isVisible(id: string) { return this.visible.has(id); }

  subscribe(id: string, listener: () => void) {
    let listeners = this.listeners.get(id);
    if (!listeners) this.listeners.set(id, listeners = new Set());
    listeners.add(listener);
    return () => {
      listeners?.delete(listener);
      if (!listeners?.size) this.listeners.delete(id);
    };
  }

  retain(ids: ReadonlySet<string>) {
    this.setVisible(new Set([...this.visible].filter(id => ids.has(id))));
  }

  setVisible(next: Set<string>) {
    const changed = new Set([...this.visible, ...next]);
    for (const id of changed) {
      if (this.visible.has(id) === next.has(id)) changed.delete(id);
    }
    if (!changed.size) return;
    this.visible = next;
    for (const id of changed) for (const listener of this.listeners.get(id) ?? []) listener();
  }
}

export function useListingThumbnailIsVisible(store: ListingThumbnailVisibilityStore, id: string) {
  const subscribe = useCallback((listener: () => void) => store.subscribe(id, listener), [id, store]);
  const snapshot = useCallback(() => store.isVisible(id), [id, store]);
  return useSyncExternalStore(subscribe, snapshot, snapshot);
}

/** Feed variant: viewability updates notify individual cards, not the FlatList. */
export function useListingFeedThumbnailVisibility(items: Listing[], active: boolean) {
  const cache = useListingPhotoCache();
  const store = useMemo(() => new ListingThumbnailVisibilityStore(), []);
  const pending = useRef(new Map<string, () => void>());
  const thumbnails = useMemo(() => new Map(items.map(item =>
    [item.id, getCardThumbnail(getListingCover(item), assetUrl)])), [items]);
  const current = useRef({ active, cache, thumbnails });
  useLayoutEffect(() => {
    current.current = { active, cache, thumbnails };
    store.retain(new Set(thumbnails.keys()));
    const available = new Set(thumbnails.values());
    for (const [url, cancel] of pending.current) {
      if (!available.has(url)) {
        cancel();
        pending.current.delete(url);
      }
    }
  }, [active, cache, store, thumbnails]);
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
    store.setVisible(ids);
  }, [store]);

  return { store, onViewableItemsChanged, viewabilityConfig };
}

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
