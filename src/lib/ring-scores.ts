export interface RingScores {
  worthItScore: number;
  qualityScore: number;
  valueScore: number;
}

function finiteScore(value: unknown): number | undefined {
  const n = typeof value === "number" ? value : typeof value === "string" && value.trim() ? Number(value) : NaN;
  return Number.isFinite(n) ? n : undefined;
}

function clampScore(value: number): number {
  const clamped = Math.min(10, Math.max(0, value));
  return Math.round(clamped * 100) / 100;
}

/**
 * Worth it, quality, and value are a 0–10 scale.
 * When every provided score is at most 1, the model used a 0–1 fraction; scale those up.
 * Anything outside 0–10 is clamped. Missing quality and value fall back to 8 and 7.5.
 */
export function normalizeRingScores(worthIt: unknown, quality: unknown, value: unknown): RingScores {
  const raw = [finiteScore(worthIt), finiteScore(quality), finiteScore(value)];
  const present = raw.filter((score): score is number => score !== undefined);
  const scale = present.length > 0 && present.every((score) => score <= 1) ? 10 : 1;

  return {
    worthItScore: raw[0] === undefined ? 0 : clampScore(raw[0] * scale),
    qualityScore: raw[1] === undefined ? 8 : clampScore(raw[1] * scale),
    valueScore: raw[2] === undefined ? 7.5 : clampScore(raw[2] * scale),
  };
}
