/**
 * Hero motion tunables. Kept in one object so a dev-only slider panel can
 * read and export them later without touching component code.
 */
export const heroConfig = {
  intro: {
    delay: 0.05,
    ease: "power4.out",
    titleDuration: 1,
    titleStagger: 0.09,
    introDuration: 0.9,
    introStagger: 0.07,
    introFrom: 0.15,
    fadeY: 12,
    fadeDuration: 0.7,
    fadeStagger: 0.06,
  },
  scrollOut: {
    y: 56,
    opacity: 0.15,
  },
  particles: {
    density: 1 / 4500,
    max: 240,
    swirl: 0.0016,
    parallax: 0.45,
    streak: 2.4,
    maxStreak: 90,
    focus: { x: 0.78, y: 0.45 },
  },
  reveal: {
    from: 0.22,
    start: "top 88%",
    end: "bottom 60%",
  },
} as const;

export type ParticleFocus = { x: number; y: number };
