"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";

import type { CategoryRow } from "@/db/schema";

/**
 * Sticky storefront header.
 *
 * Client-side only for the mobile drawer's open state — everything else is
 * static markup. The layout follows the luxury convention: utilities on the
 * outside, centred wordmark, navigation beneath it on desktop and behind a
 * drawer below `md`.
 *
 * Categories arrive as a prop rather than being imported: this is a client
 * component and cannot reach the database. The root layout reads them.
 *
 * The account control arrives the same way, and for a second reason: it
 * depends on the session, which under `cacheComponents` may only be read
 * inside a `<Suspense>` boundary. The layout renders it there and passes the
 * result down, so this header stays in the prerendered shell. Two slots, not
 * one node reused — the bar wants a small ghost button, the drawer a
 * full-width one.
 *
 * The bag count arrives the same way and for the same reason: it is resolved
 * from the session and an httpOnly cookie, so only the server can know it.
 */
export function SiteHeader({
  categories,
  account,
  accountMenu,
  bag,
}: {
  categories: CategoryRow[];
  account?: ReactNode;
  accountMenu?: ReactNode;
  bag?: ReactNode;
}) {
  const drawer = useRef<HTMLDialogElement>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  // Marks the category being viewed. `.link-nav[aria-current]` already draws
  // the underline the hover state wipes in, so the desktop nav needs nothing
  // but the attribute.
  const pathname = usePathname();

  // Escape closes the drawer, and an open drawer locks the page behind it.
  useEffect(() => {
    if (!menuOpen) return;

    const dialog = drawer.current;
    dialog?.showModal();
    const desktop = window.matchMedia("(min-width: 48rem)");
    const closeOnDesktop = () => { if (desktop.matches) setMenuOpen(false); };
    desktop.addEventListener("change", closeOnDesktop);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    return () => {
      desktop.removeEventListener("change", closeOnDesktop);
      dialog?.close();
      document.body.style.overflow = previousOverflow;
    };
  }, [menuOpen]);

  return (
    <header className="border-line bg-paper sticky top-0 z-50 border-b">
      <p className="bg-paper-contrast text-ink-contrast text-eyebrow px-gutter py-2.5 text-center uppercase">
        Complimentary delivery and returns<span className="hidden sm:inline"> on every order</span>
      </p>

      <div className="container-full flex items-center justify-between gap-1 py-2 md:gap-4 md:py-5">
        {/* Left: drawer toggle on mobile, search on desktop. */}
        <div className="flex flex-1 items-center gap-1">
          <button
            type="button"
            className="btn btn-ghost btn-sm -ml-3 md:hidden"
            aria-expanded={menuOpen}
            aria-controls="mobile-nav"
            onClick={() => setMenuOpen(true)}
          >
            <MenuIcon />
            <span className="sr-only">Open menu</span>
          </button>
          <Link href="/search" className="btn btn-ghost btn-sm -ml-3 max-md:w-11 max-md:px-0">
            <SearchIcon />
            <span className="sr-only md:not-sr-only">Search</span>
          </Link>
        </div>

        <Link href="/" className="wordmark text-display-sm shrink-0 no-underline">
          Atalier
        </Link>

        <div className="flex flex-1 items-center justify-end gap-1">
          <Link href="/favorites" className="btn btn-ghost btn-sm hidden md:inline-flex">
            Favorites
          </Link>
          {account}
          {bag}
        </div>
      </div>

      {/* Desktop category navigation. */}
      <nav aria-label="Categories" className="container-full hidden pb-3 md:block">
        <ul className="flex items-center flex-wrap justify-center gap-x-6 gap-y-2">
          {categories.map((category) => (
            <li key={category.slug}>
              <Link
                href={`/${category.slug}`}
                className="link-nav"
                aria-current={
                  pathname === `/${category.slug}` ? "page" : undefined
                }
              >
                {category.name}
              </Link>
            </li>
          ))}
        </ul>
      </nav>

      {/* Mobile drawer. Rendered only when open so it stays out of the a11y tree. */}
      {menuOpen ? (
        <dialog ref={drawer} aria-label="Store menu" onCancel={() => setMenuOpen(false)}
          onClick={event => {
            if (event.target instanceof Element && event.target.closest("a")) setMenuOpen(false);
          }}
          className="fixed inset-0 m-0 h-dvh max-h-none w-full max-w-none bg-transparent p-0 md:hidden">
          <button
            type="button"
            tabIndex={-1}
            aria-label="Close menu"
            className="absolute inset-0 bg-black/40"
            onClick={() => setMenuOpen(false)}
          />
          <div
            id="mobile-nav"
            className="bg-paper absolute inset-y-0 left-0 flex w-[min(20rem,85vw)] flex-col overflow-y-auto"
          >
            <div className="border-line flex items-center justify-between border-b px-5 py-4">
              <span className="eyebrow">Menu</span>
              <button
                type="button"
                className="btn btn-ghost btn-sm -mr-3"
                onClick={() => setMenuOpen(false)}
              >
                <CloseIcon />
                <span className="sr-only">Close menu</span>
              </button>
            </div>

            <nav aria-label="Categories" className="px-5 py-2">
              <ul>
                {categories.map((category) => (
                  <li key={category.slug} className="border-line border-b last:border-b-0">
                    <Link
                      href={`/${category.slug}`}
                      // The drawer links are not `.link-nav`, so the current
                      // one is marked here rather than by the component class.
                      className="text-caps block py-4 no-underline aria-[current=page]:underline aria-[current=page]:underline-offset-4"
                      aria-current={
                        pathname === `/${category.slug}` ? "page" : undefined
                      }
                      onClick={() => setMenuOpen(false)}
                    >
                      {category.name}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>

            <div className="mt-auto flex flex-col gap-2 px-5 py-6">
              <Link href="/favorites" className="btn btn-outline btn-block">Favorites</Link>
              {accountMenu}
              <Link
                href="/search"
                className="btn btn-ghost btn-block"
                onClick={() => setMenuOpen(false)}
              >
                <span className="sr-only md:not-sr-only">Search</span>
              </Link>
            </div>
          </div>
        </dialog>
      ) : null}
    </header>
  );
}

/* Inline 16px icons: stroke-only, 1px, to match the hairline language. */
const iconProps = {
  width: 16,
  height: 16,
  viewBox: "0 0 16 16",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1,
  "aria-hidden": true,
} as const;

function MenuIcon() {
  return (
    <svg {...iconProps}>
      <path d="M1.5 4h13M1.5 8h13M1.5 12h13" />
    </svg>
  );
}

function CloseIcon() {
  return (
    <svg {...iconProps}>
      <path d="M3 3l10 10M13 3L3 13" />
    </svg>
  );
}

function SearchIcon() {
  return (
    <svg {...iconProps}>
      <circle cx="7" cy="7" r="4.5" />
      <path d="M10.5 10.5L14.5 14.5" />
    </svg>
  );
}
