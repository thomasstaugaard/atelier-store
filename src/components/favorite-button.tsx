"use client";

import { useState, useSyncExternalStore } from "react";

const key = "atalier.favorites.v1";
const changed = "atalier:favorites";
export const maxFavorites = 100;

function subscribe(refresh: () => void) {
  window.addEventListener("storage", refresh);
  window.addEventListener(changed, refresh);
  return () => {
    window.removeEventListener("storage", refresh);
    window.removeEventListener(changed, refresh);
  };
}

function snapshot() {
  try {
    return localStorage.getItem(key) ?? "[]";
  } catch {
    return "[]";
  }
}

export function readIds(raw: string): string[] {
  try {
    const ids: unknown = JSON.parse(raw);
    if (!Array.isArray(ids)) return [];
    return [...new Set(ids.filter((id): id is string =>
      typeof id === "string" && /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(id)
    ))].slice(0, maxFavorites);
  } catch {
    return [];
  }
}

export function useFavorites() {
  return useSyncExternalStore(subscribe, snapshot, () => null);
}

export function storeFavorites(ids: string[]) {
  localStorage.setItem(key, JSON.stringify(ids));
  window.dispatchEvent(new Event(changed));
}

export function FavoriteButton({ id, name, compact = false }: {
  id: string; name: string; compact?: boolean;
}) {
  const saved = readIds(useFavorites() ?? "[]").includes(id);
  const [error, setError] = useState("");

  function toggle() {
    const ids = readIds(snapshot());
    const next = ids.includes(id) ? ids.filter(item => item !== id) : [id, ...ids];
    if (next.length > maxFavorites) {
      setError("Remove a favorite first. You can save up to 100 pieces.");
      return;
    }
    try {
      storeFavorites(next);
      setError("");
    } catch {
      setError("Enable browser storage to save favorites.");
    }
  }

  return (
    <div className={compact ? "absolute top-1 right-1" : "mt-3"}>
      <button type="button" onClick={toggle} aria-pressed={saved}
        aria-label={`Favorite ${name}`}
        className={compact ? "bg-paper/95 flex size-11 cursor-pointer items-center justify-center rounded-full" : "btn btn-outline btn-block"}>
        <svg width="20" height="20" viewBox="0 0 24 24" fill={saved ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.5" aria-hidden>
          <path d="M12 21 3.8 12.8C-2 6.7 6.5 0 12 6.2 17.5 0 26 6.7 20.2 12.8Z" />
        </svg>
        {!compact && (saved ? "Saved to favorites" : "Save to favorites")}
      </button>
      {error && <p role="alert" className={compact ? "bg-paper absolute right-0 w-32 p-2 text-sm" : "field-error"}>{error}</p>}
    </div>
  );
}
