import { describe, expect, it } from "vitest";
import { WAVE_FRAMES, waveFrame } from "./useGreeting";

describe("waveFrame", () => {
  const frames = Array.from({ length: 160 }, (_, index) => waveFrame(index * 10));

  it("starts and ends with the flipper down", () => {
    expect(frames[0]).toBe(0);
    expect(waveFrame(10_000)).toBe(0);
  });

  it("only uses frames of the sheet and never skips more than one", () => {
    frames.forEach((frame, index) => {
      expect(frame).toBeGreaterThanOrEqual(0);
      expect(frame).toBeLessThanOrEqual(WAVE_FRAMES);
      const before = frames[index - 1] ?? 0;
      expect(Math.abs(frame - before)).toBeLessThanOrEqual(1);
    });
  });

  it("swings the flipper three times", () => {
    const tops = frames.filter(
      (frame, index) => frame === WAVE_FRAMES && frames[index - 1] !== WAVE_FRAMES,
    );
    expect(tops).toHaveLength(3);
  });
});
