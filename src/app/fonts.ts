import { EB_Garamond, Jost } from "next/font/google";

/**
 * Two families, two jobs — the split most luxury-retail sites use.
 *
 * Neither is the reference brand's own typeface (those are proprietary and not
 * ours to ship). These are open analogues chosen for the same roles: a
 * high-contrast old-style serif for display, a geometric grotesque for UI.
 * Swap the imports here and nothing else needs to change.
 *
 * Both are variable fonts, so no `weight` is passed: one file covers the whole
 * axis. The CSS variables are consumed by `--font-display` / `--font-sans` in
 * globals.css; the `-src` suffix keeps them from colliding with those keys.
 */
export const fontDisplay = EB_Garamond({
  subsets: ["latin"],
  variable: "--font-display-src",
  display: "swap",
});

export const fontSans = Jost({
  subsets: ["latin"],
  variable: "--font-sans-src",
  display: "swap",
});

export const fontClassNames = `${fontDisplay.variable} ${fontSans.variable}`;
