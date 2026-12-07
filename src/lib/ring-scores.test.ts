import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { ANALYSIS_SYSTEM_PROMPT } from "./analysis-prompt";
import { normalizeRingScores } from "./ring-scores";

describe("ring scores", () => {
  it("states a 0 to 10 scale in the prompt", () => {
    assert.match(ANALYSIS_SYSTEM_PROMPT, /worthItScore, qualityScore, and valueScore are numbers from 0 to 10/);
    assert.match(ANALYSIS_SYSTEM_PROMPT, /Use 8, not 0\.8 and not 80/);
    assert.match(ANALYSIS_SYSTEM_PROMPT, /"worthItScore": "0-10"/);
    assert.match(ANALYSIS_SYSTEM_PROMPT, /"qualityScore": "0-10"/);
    assert.match(ANALYSIS_SYSTEM_PROMPT, /"valueScore": "0-10"/);
  });

  it("scales a 0 to 1 trio up to 0 to 10 and leaves a 0 to 10 trio alone", () => {
    assert.deepEqual(normalizeRingScores(0.88, 0.9, 0.75), {
      worthItScore: 8.8,
      qualityScore: 9,
      valueScore: 7.5,
    });
    assert.deepEqual(normalizeRingScores(0.78, 0.72, 0.81), {
      worthItScore: 7.8,
      qualityScore: 7.2,
      valueScore: 8.1,
    });
    assert.deepEqual(normalizeRingScores(8, 7, 8), {
      worthItScore: 8,
      qualityScore: 7,
      valueScore: 8,
    });
  });

  it("does not scale a mixed trio, and clamps anything outside 0 to 10", () => {
    assert.deepEqual(normalizeRingScores(0.9, 8, 0.75), {
      worthItScore: 0.9,
      qualityScore: 8,
      valueScore: 0.75,
    });
    assert.deepEqual(normalizeRingScores(12, -2, 10), {
      worthItScore: 10,
      qualityScore: 0,
      valueScore: 10,
    });
    assert.deepEqual(normalizeRingScores(undefined, undefined, undefined), {
      worthItScore: 0,
      qualityScore: 8,
      valueScore: 7.5,
    });
  });
});
