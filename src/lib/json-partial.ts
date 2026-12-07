/** Slice a completed JSON object or array that follows `"key":` in a partial stream. */
export function extractCompletedJson(source: string, key: string): string | null {
  const needle = `"${key}"`;
  const at = source.indexOf(needle);
  if (at === -1) return null;

  let i = at + needle.length;
  while (i < source.length && source[i] !== ":") {
    if (!/\s/.test(source[i])) return null;
    i++;
  }
  if (source[i] !== ":") return null;
  i++;
  while (i < source.length && /\s/.test(source[i])) i++;
  if (i >= source.length) return null;

  const opener = source[i];
  if (opener !== "{" && opener !== "[") return null;

  let depth = 0;
  let inString = false;
  let escape = false;
  for (let cursor = i; cursor < source.length; cursor++) {
    const char = source[cursor];
    if (escape) {
      escape = false;
      continue;
    }
    if (inString) {
      if (char === "\\") escape = true;
      else if (char === '"') inString = false;
      continue;
    }
    if (char === '"') {
      inString = true;
      continue;
    }
    if (char === "{" || char === "[") depth++;
    else if (char === "}" || char === "]") {
      depth--;
      if (depth === 0) return source.slice(i, cursor + 1);
    }
  }

  return null;
}

export function parseCompletedJson(source: string, key: string): unknown {
  const slice = extractCompletedJson(source, key);
  if (!slice) return undefined;
  try {
    return JSON.parse(slice) as unknown;
  } catch {
    return undefined;
  }
}
