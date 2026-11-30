import { formatPrice } from "./utils";

/**
 * The public sample uses the red satin ball gown already on /analysis/demo.
 * Title, photo, and prices describe that photo. Every figure is an AI estimate.
 */
export const SAMPLE_HERO_PHOTO_ID = "1595777457583-95e059d581b8";
export const SAMPLE_ALT_PHOTO_ID = "1566174053879-31528523f8ae";

const unsplash = (id: string, w = 400, h = 500) =>
  `https://images.unsplash.com/photo-${id}?w=${w}&h=${h}&fit=crop&auto=format&q=80`;

export const SAMPLE_HERO_IMAGE = unsplash(SAMPLE_HERO_PHOTO_ID, 600, 800);
export const SAMPLE_ALT_IMAGE = unsplash(SAMPLE_ALT_PHOTO_ID);

export const SAMPLE_DRESS_PRODUCT = {
  name: "Red Satin Ball Gown",
  brand: "",
  category: "Dresses",
  description:
    "A bright red satin ball gown with a sleeveless bodice and a full, floor-length skirt. This sample uses the photo on the card. The prices are AI estimates, not live retailer prices.",
  estimatedRetailPrice: 189,
  colors: ["Red"],
  materials: ["Satin"],
  style: ["Evening", "Formal"],
  confidence: 0.86,
};

export const SAMPLE_DRESS_VERDICT = {
  recommendation: "buy" as const,
  headline: "A clear formal gown — buy only if the estimated price still looks right",
  reasoning:
    "The photo is a bright red satin ball gown. The prices on this sample are AI estimates, not live listings. Check the retailer before you buy.",
  worthItScore: 78,
};

export const SAMPLE_DRESS_PRICES = [
  { retailer: "ASOS", price: 148, inStock: true, shipping: "Free" },
  { retailer: "Revolve", price: 189, inStock: true },
  { retailer: "Bloomingdale's", price: 210, inStock: true, shipping: "Free" },
];

export const SAMPLE_DRESS_ALTERNATIVE = {
  name: "Off-Shoulder Evening Gown",
  brand: "",
  price: 120,
  imageUrl: SAMPLE_ALT_IMAGE,
  url: "#",
  matchScore: 70,
  reason: "Another formal evening gown, in plum with an off-shoulder neckline. Not the same dress.",
  tier: "similar" as const,
};

export const SAMPLE_DRESS_SECONDHAND = [
  { name: "Depop", price: 75 },
  { name: "Poshmark", price: 80 },
  { name: "The RealReal", price: 110 },
];

export const SAMPLE_DRESS_REVIEWS = {
  overallRating: 0,
  totalReviews: 0,
  pros: ["Full skirt reads as formal", "Sleeveless cut layers with a wrap"],
  cons: ["Satin wrinkles easily", "Dry cleaning adds to the cost"],
  summary:
    "Sample AI read of review signal for a formal satin gown: shoppers often like the full skirt and mention wrinkles and dry-clean care. This is not a verified retailer rating.",
  qualityScore: 84,
  valueScore: 71,
};

export const SAMPLE_DRESS_OUTFITS = [
  { name: "Wrap or stole", category: "Outerwear", reason: "Covers shoulders in a formal room" },
  { name: "Simple stud earrings", category: "Accessories", reason: "Keeps the gown as the focus" },
  { name: "Strappy heels", category: "Shoes", reason: "A formal shoe. The sample photo does not show the shoes." },
];

export const SAMPLE_DRESS_TIPS = [
  "Let the skirt be the outfit — skip a busy print on top.",
  "A wrap covers the sleeveless neckline in a cold room.",
  "Steam the satin before you wear it. It shows wrinkles.",
];

export function sampleVerdictPreview() {
  const prices = [...SAMPLE_DRESS_PRICES].sort((a, b) => a.price - b.price);
  const lowest = prices[0]!;
  return {
    title: SAMPLE_DRESS_PRODUCT.name,
    imageUrl: SAMPLE_HERO_IMAGE,
    price: lowest.price,
    priceLabel: `about ${formatPrice(lowest.price)}`,
    retailer: lowest.retailer,
    matchPercent: Math.round(SAMPLE_DRESS_PRODUCT.confidence * 100),
    scores: [
      { label: "Worth it", score: String(SAMPLE_DRESS_VERDICT.worthItScore) },
      { label: "Quality", score: String(SAMPLE_DRESS_REVIEWS.qualityScore) },
      { label: "Value", score: String(SAMPLE_DRESS_REVIEWS.valueScore) },
    ],
    footnote: `${prices.length} estimated prices · 1 similar gown · secondhand estimates`,
  };
}
