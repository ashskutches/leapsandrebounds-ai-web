"use client";
/** The lists every studio screen needs: options, rebounders, reference photos and people. Read through the cache. */
import { useEffect, useState } from "react";
import { FONTS, TTL, cached, errorText, isOffered, isRebounder, type Avatar, type CreatorState, type ReferenceSet, type StudioOptions, type StudioProduct } from "../lib";

export interface StudioData { options: StudioOptions; products: StudioProduct[]; sets: ReferenceSet[]; avatars: Avatar[] }

/** False until this page load has fetched the lists. A refresh always gets the current ones; moving between pages uses the stored copy. */
let fetched = false;

export function useStudioData() {
  const [data, setData] = useState<StudioData | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    // The extra canvas fonts. Montserrat is already loaded by the app.
    if (document.getElementById("ic-fonts")) return;
    const link = document.createElement("link");
    link.id = "ic-fonts"; link.rel = "stylesheet";
    link.href = `https://fonts.googleapis.com/css2?${FONTS.map(f => f.google).filter(Boolean).map(g => `family=${g}`).join("&")}&display=swap`;
    document.head.appendChild(link);
  }, []);

  useEffect(() => {
    let dead = false;
    const now = { force: !fetched };
    Promise.all([
      cached<StudioOptions>("/admin/studio/options", TTL.options, now),
      cached<{ products: StudioProduct[] }>("/admin/studio/products", TTL.list, now),
      cached<{ sets: ReferenceSet[] }>("/admin/studio/reference-sets", TTL.list, now),
      cached<{ avatars: Avatar[] }>("/admin/studio/avatars", TTL.list, now),
    ]).then(([options, p, r, a]) => { fetched = true; if (!dead) setData({ options, products: p.products, sets: r.sets, avatars: a.avatars }); })
      .catch(err => { if (!dead) setLoadError(errorText(err, "Could not load the creator")); });
    return () => { dead = true; };
  }, []);

  return { data, setData, loadError };
}

/** Fill in what a form needs before it can generate: a model, and a rebounder that still exists. Not an edit. */
export function withDefaults(prev: CreatorState, { options, products, sets }: StudioData): CreatorState {
  const firstSet = sets.find(x => x.image_count > 0);
  const offered = products.filter(isOffered);
  const firstProduct = offered.find(isRebounder) ?? offered[0];
  const pick = prev.pick;
  const there = pick && (pick.kind === "set" ? sets.some(x => x.id === pick.id) : offered.some(x => x.product_id === pick.id));
  return {
    ...prev,
    model: prev.model || options.default_model,
    pick: there ? pick : firstSet ? { kind: "set", id: firstSet.id } : firstProduct ? { kind: "product", id: firstProduct.product_id } : null,
  };
}
