"use client";
import NextLink from "next/link";
import { LinkProvider } from "@astryxdesign/core/Link";
import { Theme } from "@astryxdesign/core/theme";
import { defaultThemeSlug, themeModes, themes } from "@/src/astryx-themes";

/** Astryx theme for the whole app. Links inside Astryx components route through Next. */
export function ThemeRoot({ children }: { children: React.ReactNode }) {
  return (
    <Theme theme={themes[defaultThemeSlug]} mode={themeModes[defaultThemeSlug] ?? "light"}>
      <LinkProvider component={NextLink}>{children}</LinkProvider>
    </Theme>
  );
}
