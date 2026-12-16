"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { readIds, storeFavorites, useFavorites } from "@/components/favorite-button";
import { ProductCard } from "@/components/product-card";
import type { CatalogProduct } from "@/db/queries/catalog";
import { favoriteProducts } from "./actions";

export default function FavoritesPage() {
  const raw = useFavorites();
  const [result, setResult] = useState<{ raw: string; items: CatalogProduct[] | null }>();
  useEffect(() => {
    if (!raw || !readIds(raw).length) return;
    let active = true;
    favoriteProducts(readIds(raw)).then(
      items => { if (active) setResult({ raw, items }); },
      () => { if (active) setResult({ raw, items: null }); },
    );
    return () => { active = false; };
  }, [raw]);

  const ids = readIds(raw ?? "[]");
  const items = !ids.length ? [] : result?.raw === raw ? result.items : undefined;
  const [storageError, setStorageError] = useState(false);
  return (
    <section className="container-full section-sm">
      <h1 className="text-display-lg">Favorites</h1>
      <p className="text-ink-muted mt-3 mb-8">Saved in this browser, including when you sign out.</p>
      {raw === null || items === undefined ? <p role="status">Loading favorites…</p>
        : items === null ? <p role="alert">Could not load favorites. Reload to try again.</p>
        : items.length ? <div className="grid-products">
            {items.map(item => <ProductCard key={item.id} product={item} />)}
          </div>
        : <p>{ids.length ? "These pieces are no longer available." : "Tap the heart on a piece to save it here."}</p>}
      {items && items.length < ids.length && (
        <button type="button" className="link mt-4 block" onClick={() => {
          try {
            storeFavorites(items.map(item => item.id));
          } catch {
            setStorageError(true);
          }
        }}>Remove unavailable favorites</button>
      )}
      {storageError && <p role="alert">Enable browser storage to update favorites.</p>}
      <Link className="btn btn-outline mt-8" href="/search">Explore the collection</Link>
    </section>
  );
}
