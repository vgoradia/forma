import type { Metadata } from "next";
import { getAppUrl } from "@/lib/app-url";
import { CONTACT_EMAIL, OPERATOR_NAME } from "@/lib/legal";
import {
  formaPlusOfferAmount,
  FREE_PLAN_NAME,
  PLUS_PLAN_NAME,
  PLUS_RENEWAL,
  pricingFaqs,
  pricingMetaDescription,
} from "@/lib/pricing-copy";

export const HOME_TITLE = "Forma — Buy or skip before you checkout";

export const HOME_DESCRIPTION =
  "The buy-or-skip button for viral fashion. Screenshot a find, get prices, dupes, and a clear buy / wait / skip verdict.";

/** Shared card image. `opengraph-image.tsx` serves this path at the same size and alt. */
export const SHARE_IMAGE = {
  path: "/opengraph-image",
  width: 1200,
  height: 630,
  alt: "Forma — AI Shopping Copilot",
  type: "image/png",
} as const;

export function absoluteUrl(path: string): string {
  const base = getAppUrl();
  if (!path || path === "/") return base;
  return `${base}${path.startsWith("/") ? path : `/${path}`}`;
}

export function shareImage() {
  return {
    url: absoluteUrl(SHARE_IMAGE.path),
    width: SHARE_IMAGE.width,
    height: SHARE_IMAGE.height,
    alt: SHARE_IMAGE.alt,
    type: SHARE_IMAGE.type,
  };
}

/**
 * Title, description, canonical, and share tags for one URL.
 * Next.js replaces a parent `openGraph` or `twitter` object instead of deep-merging it,
 * so a page that sets either field must include the image here or the card is blank.
 * Pass `includeShareImage: false` when a colocated `opengraph-image` file should supply the card.
 */
export function pageMetadata({
  path,
  title,
  description,
  includeShareImage = true,
}: {
  path: string;
  title: string;
  description: string;
  /** Set false when a colocated `opengraph-image` file should supply the card. */
  includeShareImage?: boolean;
}): Metadata {
  const url = absoluteUrl(path);
  const image = shareImage();
  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: {
      title,
      description,
      url,
      type: "website",
      siteName: "Forma",
      ...(includeShareImage ? { images: [image] } : {}),
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      ...(includeShareImage ? { images: [image] } : {}),
    },
  };
}

type Offer = {
  "@type": "Offer";
  name: string;
  price: string;
  priceCurrency: "USD";
  description?: string;
  priceSpecification?: {
    "@type": "UnitPriceSpecification";
    price: string;
    priceCurrency: "USD";
    unitText: "MONTH";
  };
};

/** Organization, WebSite, and the Forma app offers already printed on the site. */
export function homepageStructuredData(plusPriceLabel: string) {
  const url = getAppUrl();
  const organizationId = `${url}/#organization`;
  const plusAmount = formaPlusOfferAmount(plusPriceLabel);
  const offers: Offer[] = [
    {
      "@type": "Offer",
      name: FREE_PLAN_NAME,
      price: "0",
      priceCurrency: "USD",
    },
  ];

  if (plusAmount) {
    offers.push({
      "@type": "Offer",
      name: PLUS_PLAN_NAME,
      price: plusAmount,
      priceCurrency: "USD",
      description: PLUS_RENEWAL,
      priceSpecification: {
        "@type": "UnitPriceSpecification",
        price: plusAmount,
        priceCurrency: "USD",
        unitText: "MONTH",
      },
    });
  }

  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Organization",
        "@id": organizationId,
        name: "Forma",
        url,
        email: CONTACT_EMAIL,
        logo: absoluteUrl("/forma-logo.png"),
        founder: {
          "@type": "Person",
          name: OPERATOR_NAME,
        },
      },
      {
        "@type": "WebSite",
        "@id": `${url}/#website`,
        name: "Forma",
        url,
        description: HOME_DESCRIPTION,
        inLanguage: "en",
        publisher: { "@id": organizationId },
      },
      {
        "@type": ["SoftwareApplication", "WebApplication"],
        "@id": `${url}/#app`,
        name: "Forma",
        url,
        description: HOME_DESCRIPTION,
        applicationCategory: "ShoppingApplication",
        operatingSystem: "Web",
        offers,
        publisher: { "@id": organizationId },
      },
    ],
  };
}

/** Pricing page WebPage plus FAQPage, matching the Keep or Return graph shape. */
export function pricingStructuredData(plusPriceLabel: string) {
  const url = absoluteUrl("/pricing");
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebPage",
        "@id": `${url}#page`,
        name: "Pricing — Forma",
        description: pricingMetaDescription(plusPriceLabel),
        url,
        inLanguage: "en",
        isPartOf: { "@id": `${absoluteUrl("/")}#website` },
      },
      {
        "@type": "FAQPage",
        "@id": `${url}#faq`,
        url,
        mainEntity: pricingFaqs().map((faq) => ({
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
