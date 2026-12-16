"use client";

import { useRef } from "react";
import { gsap, useGSAP, SplitText } from "./gsap";
import { heroConfig } from "./heroConfig";
import { getScroller } from "./scroller";

/**
 * Paragraph whose lines brighten one by one as it scrolls into view,
 * scrubbed to scroll position. Static under reduced motion.
 */
export function RevealLines({
  as: Tag = "p",
  className,
  style,
  children,
}: {
  as?: "p" | "div";
  className?: string;
  style?: React.CSSProperties;
  children: React.ReactNode;
}) {
  const ref = useRef<HTMLParagraphElement & HTMLDivElement>(null);

  useGSAP(
    (_ctx, contextSafe) => {
      const el = ref.current;
      if (!el || !contextSafe) return;
      const scroller = getScroller(el) ?? undefined;
      const mm = gsap.matchMedia();
      mm.add("(prefers-reduced-motion: no-preference)", () => {
        let cancelled = false;
        const build = contextSafe(() => {
          SplitText.create(el, {
            type: "lines",
            autoSplit: true,
            onSplit: (self) =>
              gsap.from(self.lines, {
                opacity: heroConfig.reveal.from,
                stagger: 0.5,
                ease: "none",
                scrollTrigger: {
                  trigger: el,
                  scroller,
                  start: heroConfig.reveal.start,
                  end: heroConfig.reveal.end,
                  scrub: true,
                },
              }),
          });
        });
        document.fonts.ready.then(() => {
          if (!cancelled) build();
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
    <Tag ref={ref} className={className} style={style}>
      {children}
    </Tag>
  );
}
