import { renderSiteOgImage } from "@/lib/site-og-card";
import { SHARE_IMAGE } from "@/lib/seo";

export const alt = SHARE_IMAGE.alt;
export const size = { width: SHARE_IMAGE.width, height: SHARE_IMAGE.height };
export const contentType = SHARE_IMAGE.type;

export default function OpenGraphImage() {
  return renderSiteOgImage();
}
