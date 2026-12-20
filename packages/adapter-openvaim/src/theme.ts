// Coach's design tokens, motion and components in the page, once, shared by the panel and the skin.
import { THEME_CSS } from "@vaim-coach/ui-theme";

export const THEME_STYLE_ID = "vc-theme";

export function ensureTheme(doc: Document = document): void {
  if (doc.getElementById(THEME_STYLE_ID)) return;
  const style = doc.createElement("style");
  style.id = THEME_STYLE_ID;
  style.textContent = THEME_CSS;
  (doc.head ?? doc.documentElement).appendChild(style);
}
