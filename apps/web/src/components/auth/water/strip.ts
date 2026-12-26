/** Moves a vertical strip of frames, painted as a background, to one of them. */
export function showFrame(strip: HTMLElement, frame: number, frames: number) {
  strip.style.backgroundPosition = `0 ${(frame / (frames - 1)) * 100}%`;
}

export const stripStyle = (sheet: string, frames: number) => ({
  backgroundImage: `url(${sheet})`,
  backgroundSize: `100% ${frames * 100}%`,
});

/** Tells the water that the mascot has just broken the surface. */
export const PLUNGE_EVENT = "mascot-plunge";

/** Length of the leap between login and registration. */
export const LEAP_MS = 1050;
