import type { Metadata } from "next";
import { absoluteUrl } from "@/lib/seo";

export const KEEP_OR_RETURN_PATH = "/keep-or-return";
export const KEEP_OR_RETURN_SCAN_HREF = "/scan?mode=return";

export const KEEP_OR_RETURN_TITLE = "Keep or return? — Forma";

export const KEEP_OR_RETURN_DESCRIPTION =
  "Already bought it or got it as a gift? Scan the item for a keep, return, or exchange call with estimated prices, dupes, and review signal.";

export const KEEP_OR_RETURN_FAQS = [
  {
    question: "What does a Keep verdict mean?",
    answer: "Keep means the item is worth holding onto versus current retail, quality, and review signal.",
  },
  {
    question: "What does a Return verdict mean?",
    answer: "Return means value, quality, or review issues make sending it back the better call.",
  },
  {
    question: "What does an Exchange verdict mean?",
    answer: "Exchange means a different size, color, or a better dupe or alternative is the practical next step.",
  },
] as const;

export const KEEP_OR_RETURN_OG = {
  path: "/keep-or-return/opengraph-image",
  width: 1200,
  height: 630,
  alt: "Forma — Keep, return, or exchange",
  type: "image/png",
} as const;

export function keepOrReturnShareImage() {
  return {
    url: absoluteUrl(KEEP_OR_RETURN_OG.path),
    width: KEEP_OR_RETURN_OG.width,
    height: KEEP_OR_RETURN_OG.height,
    alt: KEEP_OR_RETURN_OG.alt,
    type: KEEP_OR_RETURN_OG.type,
  };
}

export function keepOrReturnMetadata(): Metadata {
  const url = absoluteUrl(KEEP_OR_RETURN_PATH);
  const image = keepOrReturnShareImage();
  return {
    title: KEEP_OR_RETURN_TITLE,
    description: KEEP_OR_RETURN_DESCRIPTION,
    alternates: { canonical: url },
    openGraph: {
      title: KEEP_OR_RETURN_TITLE,
      description: KEEP_OR_RETURN_DESCRIPTION,
      url,
      type: "website",
      siteName: "Forma",
      images: [image],
    },
    twitter: {
      card: "summary_large_image",
      title: KEEP_OR_RETURN_TITLE,
      description: KEEP_OR_RETURN_DESCRIPTION,
      images: [image],
    },
  };
}

export function keepOrReturnStructuredData() {
  const url = absoluteUrl(KEEP_OR_RETURN_PATH);
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebPage",
        "@id": `${url}#page`,
        name: KEEP_OR_RETURN_TITLE,
        description: KEEP_OR_RETURN_DESCRIPTION,
        url,
        inLanguage: "en",
        isPartOf: { "@id": `${absoluteUrl("/")}#website` },
      },
      {
        "@type": "FAQPage",
        "@id": `${url}#faq`,
        mainEntity: KEEP_OR_RETURN_FAQS.map((faq) => ({
          "@type": "Question",
          name: faq.question,
          acceptedAnswer: {
            "@type": "Answer",
            text: faq.answer,
          },
        })),
      },
    ],
  };
}
