"use client";

/**
 * The OS shell scrolls inside <main data-os-scroller>, not the window.
 * Every ScrollTrigger and scroll listener has to target that element.
 */
export function getScroller(from?: Element | null): HTMLElement | null {
  if (typeof document === "undefined") return null;
  return (
    (from?.closest("[data-os-scroller]") as HTMLElement | null) ??
    document.querySelector<HTMLElement>("[data-os-scroller]")
  );
}
