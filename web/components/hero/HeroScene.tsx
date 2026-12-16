"use client";

import clsx from "clsx";
import { useRef } from "react";
import { gsap, useGSAP, SplitText } from "@/components/motion/gsap";
import { heroConfig, type ParticleFocus } from "@/components/motion/heroConfig";
import { getScroller } from "@/components/motion/scroller";
import { HeroParticles } from "./HeroParticles";

type Props = {
  as?: "header" | "section";
  className?: string;
  particles?: boolean;
  focus?: ParticleFocus;
  children: React.ReactNode;
};

/**
 * Hero behavior, shared by every page header:
 * - [data-hero-title]  lines rise out of a mask on load
 * - [data-hero-intro]  lines fade up from dim, one after another
 * - [data-hero-fade]   fades up with a short stagger
 * - [data-hero-scroll] drifts up and dims as the hero scrolls away
 *   (defaults to the hero's direct children when none is marked)
 * Reduced motion: no intro, no scroll-out, no particles. Content is static.
 */
export function HeroScene({
  as: Tag = "header",
  className,
  particles = true,
  focus,
  children,
}: Props) {
  const ref = useRef<HTMLElement>(null);

  useGSAP(
    (_ctx, contextSafe) => {
      const root = ref.current;
      if (!root || !contextSafe) return;
      const scroller = getScroller(root) ?? undefined;
      const mm = gsap.matchMedia();

      mm.add("(prefers-reduced-motion: no-preference)", () => {
        const c = heroConfig.intro;
        const titles = gsap.utils.toArray<HTMLElement>(
          "[data-hero-title]",
          root,
        );
        const intros = gsap.utils.toArray<HTMLElement>(
          "[data-hero-intro]",
          root,
        );
        const fades = gsap.utils.toArray<HTMLElement>("[data-hero-fade]", root);

        // Hide split targets until fonts settle, so lines break where they will render.
        gsap.set([...titles, ...intros], { autoAlpha: 0 });

        if (fades.length) {
          gsap.from(fades, {
            autoAlpha: 0,
            y: c.fadeY,
            duration: c.fadeDuration,
            stagger: c.fadeStagger,
            ease: c.ease,
            delay: c.delay,
          });
        }

        const play = contextSafe(() => {
          titles.forEach((el) => {
            const split = SplitText.create(el, {
              type: "lines",
              mask: "lines",
              linesClass: "hero-line",
            });
            gsap.set(el, { autoAlpha: 1 });
            gsap.from(split.lines, {
              yPercent: 110,
              duration: c.titleDuration,
              stagger: c.titleStagger,
              ease: c.ease,
              delay: c.delay,
              onComplete: () => split.revert(),
            });
          });
          intros.forEach((el) => {
            const split = SplitText.create(el, { type: "lines" });
            gsap.set(el, { autoAlpha: 1 });
            gsap.from(split.lines, {
              opacity: c.introFrom,
              y: 6,
              duration: c.introDuration,
              stagger: c.introStagger,
              ease: c.ease,
              delay: c.delay + 0.2,
              onComplete: () => split.revert(),
            });
          });
        });

        let cancelled = false;
        document.fonts.ready.then(() => {
          if (!cancelled) play();
        });

        const marked = gsap.utils.toArray<HTMLElement>(
          "[data-hero-scroll]",
          root,
        );
        const scrollTargets = marked.length
          ? marked
          : Array.from(root.children).filter(
              (el): el is HTMLElement =>
                el instanceof HTMLElement && el.tagName !== "CANVAS",
            );
        // Marked groups use their own bounds; otherwise the whole hero is the trigger.
        const groups = marked.length
          ? marked.map((el) => [el, el] as const)
          : [[scrollTargets, root] as const];
        groups.forEach(([targets, trigger]) => {
          // Explicit start values: the intro may still hold these elements at opacity 0.
          gsap.fromTo(
            targets,
            { y: 0, opacity: 1 },
            {
              y: -heroConfig.scrollOut.y,
              opacity: heroConfig.scrollOut.opacity,
              ease: "none",
              immediateRender: false,
              scrollTrigger: {
                trigger,
                scroller,
                start: "top top",
                end: "bottom top",
                scrub: true,
              },
            },
          );
        });

        return () => {
          cancelled = true;
        };
      });

      return () => mm.revert();
    },
    { scope: ref },
  );

  return (
    <Tag
      ref={ref as React.Ref<HTMLElement & HTMLHeadElement>}
      className={clsx("relative isolate", className)}
    >
      {particles ? (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -inset-x-4 -top-5 bottom-0 -z-10 sm:-inset-x-6 sm:-top-6"
        >
          <HeroParticles focus={focus} />
        </div>
      ) : null}
      {children}
    </Tag>
  );
}
