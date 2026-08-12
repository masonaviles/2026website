"use client";

import type { ReactNode } from "react";
import { useRef } from "react";
import { usePathname } from "next/navigation";
import { gsap, useGSAP } from "@/components/motion/gsap";
import { prefersReducedMotion } from "@/components/motion/preferences";

export function GsapRouteTransition({ children }: { children: ReactNode }) {
  const rootRef = useRef<HTMLDivElement>(null);
  const pathname = usePathname();

  useGSAP(
    () => {
      const root = rootRef.current;
      if (!root) return;

      const items = gsap.utils.toArray<HTMLElement>(
        "[data-gsap-route-item], [data-gsap-card]",
        root,
      );
      if (items.length === 0) return;

      if (prefersReducedMotion()) {
        gsap.set(items, { autoAlpha: 1, clearProps: "transform,filter" });
        return;
      }

      gsap.fromTo(
        items,
        {
          autoAlpha: 0,
          filter: "blur(4px)",
          y: 14,
        },
        {
          autoAlpha: 1,
          clearProps: "opacity,visibility,transform,filter",
          duration: 0.56,
          ease: "power3.out",
          filter: "blur(0px)",
          stagger: {
            each: 0.045,
            from: "start",
          },
          y: 0,
        },
      );
    },
    { dependencies: [pathname], revertOnUpdate: true, scope: rootRef },
  );

  return (
    <div ref={rootRef} className="min-h-full">
      {children}
    </div>
  );
}
