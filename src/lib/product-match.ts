const SIZE_UNITS = new Set([
  "oz",
  "inch",
  "inches",
  "in",
  "mm",
  "cm",
  "ml",
  "l",
  "liter",
  "litre",
]);

const STOPWORDS = new Set([
  "the",
  "a",
  "an",
  "of",
  "and",
  "or",
  "for",
  "with",
  "in",
  "to",
  "by",
  "womens",
  "women",
  "mens",
  "men",
  "classic",
]);

export type ProductMatchInfo = {
  brand: string;
  name: string;
  colors?: string[];
  category?: string;
};

/** Lowercase tokens that keep model numbers, including single digits. */
export function productTokens(value: string): string[] {
  return value
    .toLowerCase()
    .replace(/['’]/g, "")
    .split(/[^a-z0-9.]+/)
    .map((token) => token.replace(/^\.+|\.+$/g, ""))
    .filter((token) => token.length > 0 && !STOPWORDS.has(token));
}

export function isNumericToken(token: string): boolean {
  return /^\d+(?:\.\d+)?$/.test(token);
}

/** Generation or model numbers. Size figures such as 40 oz or 25 inch stay out. */
export function modelNumbers(value: string): string[] {
  const tokens = productTokens(value);
  const numbers: string[] = [];
  for (let index = 0; index < tokens.length; index++) {
    const token = tokens[index]!;
    if (!isNumericToken(token)) continue;
    const next = tokens[index + 1];
    if (next && SIZE_UNITS.has(next)) continue;
    numbers.push(token);
  }
  return numbers;
}

export function sizeNumbers(value: string): string[] {
  const tokens = productTokens(value);
  const numbers: string[] = [];
  for (let index = 0; index < tokens.length; index++) {
    const token = tokens[index]!;
    if (!isNumericToken(token)) continue;
    const next = tokens[index + 1];
    if (next && SIZE_UNITS.has(next)) numbers.push(token);
  }
  return numbers;
}

function unique(values: readonly string[]): string[] {
  return [...new Set(values)];
}

export function candidateIdentityText(
  product: ProductMatchInfo,
  userQuery?: string
): string {
  return [product.brand, product.name, userQuery ?? ""].filter(Boolean).join(" ");
}

/**
 * True when a listing title names a different model than the product.
 * "Oura Ring 4" conflicts with "Oura Ring 5". A title that omits the model
 * is incomplete, not a conflict.
 */
export function listingConflictsOnModel(
  title: string,
  product: ProductMatchInfo,
  userQuery?: string
): boolean {
  const wanted = unique(modelNumbers(candidateIdentityText(product, userQuery)));
  if (wanted.length === 0) return false;
  const found = unique(modelNumbers(title));
  if (found.length === 0) return false;
  return found.some((number) => !wanted.includes(number)) || wanted.some((number) => !found.includes(number));
}

export function listingIncludesWantedModels(
  title: string,
  product: ProductMatchInfo,
  userQuery?: string
): boolean {
  const wanted = unique(modelNumbers(candidateIdentityText(product, userQuery)));
  if (wanted.length === 0) return true;
  const found = new Set(modelNumbers(title));
  return wanted.every((number) => found.has(number));
}

export function titlesAgreeOnModel(left: string, right: string): boolean {
  const a = unique(modelNumbers(left));
  const b = unique(modelNumbers(right));
  if (a.length === 0 || b.length === 0) return true;
  return a.every((number) => b.includes(number)) && b.every((number) => a.includes(number));
}

export function namesLookLikeSameProduct(
  leftBrand: string,
  leftName: string,
  rightBrand: string,
  rightName: string
): boolean {
  const leftBrandToken = productTokens(leftBrand)[0];
  const rightBrandToken = productTokens(rightBrand)[0];
  if (leftBrandToken && rightBrandToken && leftBrandToken !== rightBrandToken) return false;

  const left = productTokens(`${leftBrand} ${leftName}`);
  const right = new Set(productTokens(`${rightBrand} ${rightName}`));
  if (left.length === 0 || right.size === 0) return false;
  if (!titlesAgreeOnModel(`${leftBrand} ${leftName}`, `${rightBrand} ${rightName}`)) return false;
  return left.every((token) => right.has(token));
}

export function textMentionsProduct(text: string, product: ProductMatchInfo, userQuery?: string): boolean {
  const haystack = new Set(productTokens(text));
  if (haystack.size === 0) return false;
  const needles = productTokens(candidateIdentityText(product, userQuery));
  if (needles.length === 0) return false;
  const hits = needles.filter((token) => haystack.has(token)).length;
  if (hits < Math.min(2, needles.length)) return false;
  return !listingConflictsOnModel(text, product, userQuery);
}
