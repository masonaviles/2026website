"use client";

import type { ReactNode } from "react";
import { useRef } from "react";
import { gsap, useGSAP } from "@/components/motion/gsap";
import { prefersReducedMotion } from "@/components/motion/preferences";

export function GsapHeroSection({
  children,
  className,
}: {
  children: ReactNode;
  className: string;
}) {
  const sectionRef = useRef<HTMLElement>(null);

  useGSAP(
    () => {
      const section = sectionRef.current;
      if (!section) return;

      const leadItems = gsap.utils.toArray<HTMLElement>(
        "[data-gsap-hero-item]",
        section,
      );
      const chips = gsap.utils.toArray<HTMLElement>(
        "[data-gsap-chip]",
        section,
      );
      const cards = gsap.utils.toArray<HTMLElement>(
        "[data-gsap-hero-card]",
        section,
      );

      if (prefersReducedMotion()) {
        gsap.set([...leadItems, ...chips, ...cards], {
          autoAlpha: 1,
          clearProps: "transform,filter",
        });
        return;
      }

      const tl = gsap.timeline({ defaults: { ease: "power3.out" } });
      tl.fromTo(
        leadItems,
        { autoAlpha: 0, filter: "blur(4px)", y: 18 },
        {
          autoAlpha: 1,
          clearProps: "opacity,visibility,transform,filter",
          duration: 0.62,
          filter: "blur(0px)",
          stagger: 0.07,
          y: 0,
        },
      );
      tl.fromTo(
        chips,
        { autoAlpha: 0, scale: 0.96, y: 8 },
        {
          autoAlpha: 1,
          clearProps: "opacity,visibility,transform",
          duration: 0.36,
          scale: 1,
          stagger: 0.018,
          y: 0,
        },
        "-=0.36",
      );
      tl.fromTo(
        cards,
        { autoAlpha: 0, rotationY: -3, transformPerspective: 900, x: 18 },
        {
          autoAlpha: 1,
          clearProps: "opacity,visibility,transform",
          duration: 0.58,
          rotationY: 0,
          stagger: 0.08,
          x: 0,
        },
        "-=0.5",
      );
    },
    { scope: sectionRef },
  );

  return (
    <section ref={sectionRef} className={className}>
      {children}
    </section>
  );
}
