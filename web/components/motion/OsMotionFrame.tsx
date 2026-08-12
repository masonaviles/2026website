"use client";

import type { ReactNode } from "react";
import { useEffect, useRef } from "react";
import { gsap, useGSAP } from "@/components/motion/gsap";
import { prefersReducedMotion } from "@/components/motion/preferences";

const MOTION_TARGET_SELECTOR = "[data-gsap-hover], [data-gsap-magnetic]";

function getMotionTarget(root: HTMLElement, target: EventTarget | null) {
  if (!(target instanceof Element)) return null;
  const motionTarget = target.closest<HTMLElement>(MOTION_TARGET_SELECTOR);
  if (!motionTarget || !root.contains(motionTarget)) return null;
  return motionTarget;
}

function isInternalPointerMove(
  element: HTMLElement,
  relatedTarget: EventTarget | null,
) {
  return relatedTarget instanceof Node && element.contains(relatedTarget);
}

export function OsMotionFrame({ children }: { children: ReactNode }) {
  const frameRef = useRef<HTMLDivElement>(null);

  useGSAP(
    () => {
      const frame = frameRef.current;
      if (!frame) return;

      if (prefersReducedMotion()) {
        gsap.set(frame, { autoAlpha: 1, clearProps: "transform" });
        return;
      }

      const shellItems = gsap.utils.toArray<HTMLElement>(
        "[data-gsap-shell]",
        frame,
      );

      const tl = gsap.timeline({ defaults: { ease: "power3.out" } });
      tl.from(frame, {
        autoAlpha: 0,
        duration: 0.5,
        scale: 0.985,
        transformOrigin: "50% 40%",
        y: 16,
      });
      tl.from(
        shellItems,
        {
          autoAlpha: 0,
          clearProps: "opacity,visibility,transform",
          duration: 0.44,
          stagger: 0.045,
          x: (_index, target) =>
            target.getAttribute("data-gsap-shell") === "rail" ? -12 : 0,
          y: (_index, target) => {
            const part = target.getAttribute("data-gsap-shell");
            if (part === "status") return 8;
            if (part === "rail") return 0;
            return -6;
          },
        },
        "-=0.26",
      );
    },
    { scope: frameRef },
  );

  useEffect(() => {
    const root = frameRef.current;
    if (!root || prefersReducedMotion()) return;
    const rootElement = root;

    function onPointerOver(event: PointerEvent) {
      const target = getMotionTarget(rootElement, event.target);
      if (!target || isInternalPointerMove(target, event.relatedTarget)) return;

      if (target.matches("[data-gsap-magnetic]")) {
        gsap.to(target, {
          duration: 0.25,
          ease: "power3.out",
          overwrite: "auto",
          scale: 1.015,
        });
        return;
      }

      const hover = target.dataset.gsapHover;
      gsap.to(target, {
        duration: 0.26,
        ease: "power3.out",
        overwrite: "auto",
        scale: hover === "card" ? 1.008 : 1.02,
        y: hover === "icon" ? -2 : -3,
      });
    }

    function onPointerMove(event: PointerEvent) {
      const target = getMotionTarget(rootElement, event.target);
      if (!target || !target.matches("[data-gsap-magnetic]")) return;

      const rect = target.getBoundingClientRect();
      const strength = Number(target.dataset.gsapStrength ?? 0.16);
      const x = gsap.utils.clamp(
        -8,
        8,
        (event.clientX - (rect.left + rect.width / 2)) * strength,
      );
      const y = gsap.utils.clamp(
        -6,
        6,
        (event.clientY - (rect.top + rect.height / 2)) * strength,
      );

      gsap.to(target, {
        duration: 0.34,
        ease: "power3.out",
        overwrite: "auto",
        scale: 1.018,
        x,
        y,
      });
    }

    function onPointerOut(event: PointerEvent) {
      const target = getMotionTarget(rootElement, event.target);
      if (!target || isInternalPointerMove(target, event.relatedTarget)) return;

      gsap.to(target, {
        clearProps: "transform",
        duration: 0.42,
        ease: "elastic.out(1, 0.52)",
        overwrite: "auto",
        scale: 1,
        x: 0,
        y: 0,
      });
    }

    function onPointerDown(event: PointerEvent) {
      const target = getMotionTarget(rootElement, event.target);
      if (!target) return;

      gsap.to(target, {
        duration: 0.1,
        ease: "power2.out",
        overwrite: "auto",
        scale: 0.985,
      });
    }

    function onPointerUp(event: PointerEvent) {
      const target = getMotionTarget(rootElement, event.target);
      if (!target) return;

      gsap.to(target, {
        duration: 0.22,
        ease: "power3.out",
        overwrite: "auto",
        scale: target.matches("[data-gsap-magnetic]") ? 1.018 : 1.008,
      });
    }

    rootElement.addEventListener("pointerover", onPointerOver);
    rootElement.addEventListener("pointermove", onPointerMove);
    rootElement.addEventListener("pointerout", onPointerOut);
    rootElement.addEventListener("pointerdown", onPointerDown);
    rootElement.addEventListener("pointerup", onPointerUp);

    return () => {
      rootElement.removeEventListener("pointerover", onPointerOver);
      rootElement.removeEventListener("pointermove", onPointerMove);
      rootElement.removeEventListener("pointerout", onPointerOut);
      rootElement.removeEventListener("pointerdown", onPointerDown);
      rootElement.removeEventListener("pointerup", onPointerUp);
    };
  }, []);

  return (
    <div
      ref={frameRef}
      className="relative z-10 grid h-screen overflow-hidden border-stroke bg-bg-2 lg:m-4 lg:h-[calc(100vh-32px)] lg:rounded-xl lg:border"
      style={{
        gridTemplateRows: "36px auto 1fr 26px",
        boxShadow: "var(--window-shadow)",
      }}
    >
      {children}
    </div>
  );
}
