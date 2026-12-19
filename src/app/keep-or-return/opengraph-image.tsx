import { renderKeepOrReturnOgImage } from "@/lib/keep-or-return-og-card";
import { KEEP_OR_RETURN_OG } from "@/lib/keep-or-return";

export const alt = KEEP_OR_RETURN_OG.alt;
export const size = { width: KEEP_OR_RETURN_OG.width, height: KEEP_OR_RETURN_OG.height };
export const contentType = KEEP_OR_RETURN_OG.type;

export default function OpenGraphImage() {
  return renderKeepOrReturnOgImage();
}
