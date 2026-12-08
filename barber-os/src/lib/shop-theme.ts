import type { CSSProperties } from "react";

export type ShopTheme = { accent_color: string; theme: "light" | "dark"; heading_font: "sans" | "serif" };

/** Texto legible sobre el color de marca: oscuro si el acento es claro; si no, blanco (o crema en tema oscuro). */
export function onAccent(hex: string, theme: ShopTheme["theme"]) {
  const n = parseInt(hex.slice(1), 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((c) => {
    const v = c / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  if (lum > 0.45) return "#0b0b0c";
  return theme === "dark" ? "#fdf3e4" : "#ffffff";
}

/** Props para el contenedor de las páginas públicas de una barbería (ver `.shop` en globals.css). */
export function shopThemeProps(shop: ShopTheme) {
  return {
    className: "shop",
    "data-theme": shop.theme,
    "data-font": shop.heading_font,
    style: { "--color-accent": shop.accent_color, "--color-on-accent": onAccent(shop.accent_color, shop.theme) } as CSSProperties,
  };
}
