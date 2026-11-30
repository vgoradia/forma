import { formatPrice } from "./utils";

/**
 * Public sample of the launch scan (Burgundy Cowl Neck Slip Dress).
 * Prices and the written verdict come from that scan. Every price stays an AI estimate.
 * Amazon is a same-look match, not a price for this dress.
 */
export const SAMPLE_HERO_IMAGE = "/sample-burgundy-cowl.jpg";

export const SAMPLE_DRESS_PRODUCT = {
  name: "Burgundy Cowl Neck Slip Dress",
  brand: "",
  category: "Dresses",
  description:
    "Elegant slip dress in deep burgundy with a draped cowl neckline, thin adjustable straps, and a flowing midi length. The silky fabric creates a luxurious, romantic aesthetic ideal for evening wear or special occasions.",
  estimatedRetailPrice: 85,
  colors: ["Burgundy"],
  materials: ["Silk or silk-blend", "Satin"],
  style: ["Evening wear", "Slip dress", "Cowl neck", "Midi", "Romantic", "Minimalist"],
  confidence: 0.78,
};

export const SAMPLE_DRESS_VERDICT = {
  recommendation: "buy" as const,
  headline: "A timeless slip dress at an accessible price—perfect for adding elegance to your wardrobe.",
  reasoning:
    "This burgundy cowl neck slip dress strikes an excellent balance between sophistication and value. The deep jewel tone is versatile for seasons, the silky fabric drapes beautifully, and the minimalist design works for dates, dinners, and celebrations. At around $62.00–$85.00 it's an affordable investment in a classic silhouette that transcends trends. The cowl neckline adds refined detail without being fussy.",
  worthItScore: 80,
};

export const SAMPLE_DRESS_PRICES = [
  { retailer: "Revolve", price: 85, inStock: true, shipping: "Free over $100" },
  { retailer: "ASOS", price: 68, inStock: true, shipping: "Standard shipping available" },
];

export const SAMPLE_DRESS_ALTERNATIVES = [
  {
    name: "Cowl Neck Slip Dress",
    brand: "Amazon",
    price: 62,
    imageUrl: "/sample-alt-amazon.webp",
    url: "#",
    matchScore: 78,
    reason: "Same look, 78% match. Not the identical dress.",
    tier: "similar" as const,
  },
  {
    name: "Burgundy Slip Dress",
    brand: "H&M",
    price: 45,
    imageUrl: "/sample-alt-hm.webp",
    url: "#",
    matchScore: 82,
    reason: "Similar cowl neck silhouette at a lower price point; good for budget-conscious shoppers.",
    tier: "dupe" as const,
  },
  {
    name: "Cowl Neck Midi Slip Dress",
    brand: "Lulus",
    price: 78,
    imageUrl: "/sample-alt-lulus.webp",
    url: "#",
    matchScore: 88,
    reason: "Comparable elegance and silhouette with slightly more structured fabric.",
    tier: "similar" as const,
  },
  {
    name: "Silk Cowl Neck Slip Dress",
    brand: "Silk Laundry",
    price: 245,
    imageUrl: "/sample-alt-silk.webp",
    url: "#",
    matchScore: 90,
    reason: "Premium silk option with a closer feel to an investment piece.",
    tier: "premium" as const,
  },
];

export const SAMPLE_DRESS_SECONDHAND = [
  { name: "Depop", price: 35 },
  { name: "Vestiaire Collective", price: 40 },
  { name: "Poshmark", price: 38 },
];

export const SAMPLE_DRESS_REVIEWS = {
  overallRating: 0,
  totalReviews: 0,
  summary:
    "Shoppers often mention the neckline and the drape, and that it suits a dinner or a photo. Care and sizing come up as the usual caveats.",
  qualityScore: 78,
  valueScore: 82,
  pros: [
    "Flattering drape and silhouette",
    "Rich, saturated color",
    "Comfortable for all-day wear",
    "Versatile for multiple occasions",
  ],
  cons: [
    "May wrinkle easily depending on fabric blend",
    "Sizing runs slightly large on some brands",
    "Requires careful washing to maintain sheen",
  ],
};

export const SAMPLE_DRESS_OUTFITS = [
  {
    name: "Black pointed-toe heels or mules",
    category: "Footwear",
    reason: "Elongates the silhouette and adds evening polish.",
  },
  {
    name: "Delicate gold or silver pendant necklace",
    category: "Jewelry",
    reason: "Sits with the cowl neckline without competing with it.",
  },
  {
    name: "Tailored blazer in cream or black",
    category: "Outerwear",
    reason: "Layers for cooler rooms and a more formal setting.",
  },
  {
    name: "Clutch in metallic or nude",
    category: "Accessories",
    reason: "Keeps the look balanced. Metallic echoes the jewelry.",
  },
];

export const SAMPLE_DRESS_TIPS = [
  "Layer a lightweight turtleneck under it when the room is cold.",
  "Pair with strappy heels and a thin necklace for a pared-back evening look.",
  "A silk scarf adds a formal finish without covering the neckline.",
  "Sneakers and a denim jacket turn it into an elevated daytime outfit.",
  "If the fabric looks sheer, wear a slip underneath.",
  "Pin the straps slightly inward if they slide.",
];

export const SAMPLE_DRESS_WARDROBE = [
  { item: "Black blazer", compatibility: "high" as const, note: "A dinner or evening layer." },
  { item: "Leather jacket", compatibility: "medium" as const, note: "Adds an edge for a night out." },
  { item: "Gold or pearl jewelry", compatibility: "high" as const, note: "Warm metal sits well with burgundy." },
  { item: "White or cream cardigan", compatibility: "high" as const, note: "Softens the color for cooler weather." },
];

export function sampleVerdictPreview() {
  const listed = SAMPLE_DRESS_PRICES[0]!;
  return {
    title: SAMPLE_DRESS_PRODUCT.name,
    imageUrl: SAMPLE_HERO_IMAGE,
    price: listed.price,
    priceLabel: `about ${formatPrice(listed.price)}`,
    retailer: listed.retailer,
    matchPercent: Math.round(SAMPLE_DRESS_PRODUCT.confidence * 100),
    scores: [
      { label: "Worth it", score: String(SAMPLE_DRESS_VERDICT.worthItScore) },
      { label: "Quality", score: String(SAMPLE_DRESS_REVIEWS.qualityScore) },
      { label: "Value", score: String(SAMPLE_DRESS_REVIEWS.valueScore) },
    ],
    footnote: "Same-look Amazon match · H&M dupe · secondhand estimates",
  };
}
