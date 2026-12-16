"use client";

import { useEffect, useRef } from "react";
import { heroConfig, type ParticleFocus } from "@/components/motion/heroConfig";
import { getScroller } from "@/components/motion/scroller";

type Particle = {
  angle: number;
  radius: number;
  speed: number;
  depth: number;
  size: number;
  color: 0 | 1 | 2;
  phase: number;
};

const COLOR_VARS = ["--accent", "--accent-2", "--gold"] as const;

/**
 * Ambient particle swirl behind a hero. Canvas 2D, no library.
 * Particles orbit a focal point, lag behind the content on scroll, and
 * stretch into streaks with scroll velocity. Renders nothing under
 * prefers-reduced-motion, and pauses when offscreen or the tab is hidden.
 */
export function HeroParticles({ focus }: { focus?: ParticleFocus }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const fx = focus?.x ?? heroConfig.particles.focus.x;
  const fy = focus?.y ?? heroConfig.particles.focus.y;

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    let stop: (() => void) | null = null;
    const start = () => {
      stop?.();
      stop = mq.matches ? null : run(canvas, { x: fx, y: fy });
    };
    start();
    mq.addEventListener("change", start);
    return () => {
      mq.removeEventListener("change", start);
      stop?.();
    };
  }, [fx, fy]);

  return (
    <canvas
      ref={ref}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 -z-10 h-full w-full"
      style={{
        maskImage: "linear-gradient(to bottom, black 55%, transparent)",
        WebkitMaskImage: "linear-gradient(to bottom, black 55%, transparent)",
      }}
    />
  );
}

function run(canvas: HTMLCanvasElement, focus: ParticleFocus): () => void {
  const ctx = canvas.getContext("2d");
  if (!ctx) return () => {};
  const cfg = heroConfig.particles;
  const scroller = getScroller(canvas);
  const scrollTop = () => (scroller ? scroller.scrollTop : window.scrollY);

  let width = 0;
  let height = 0;
  let particles: Particle[] = [];
  let colors = readColors();
  let dark = isDark();
  let visible = true;
  let last = scrollTop();
  let velocity = 0;
  let tick = 0;
  let raf = 0;

  const resize = () => {
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    width = rect.width;
    height = rect.height;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const count = Math.min(cfg.max, Math.round(width * height * cfg.density));
    const reach = Math.max(width, height) * 0.62;
    particles = Array.from({ length: count }, () => spawn(reach));
  };

  const frame = () => {
    raf = requestAnimationFrame(frame);
    if (!visible || document.hidden || width === 0) return;

    const st = scrollTop();
    velocity += (st - last - velocity) * 0.12;
    last = st;
    tick += 1;

    ctx.clearRect(0, 0, width, height);
    ctx.globalCompositeOperation = dark ? "lighter" : "source-over";
    ctx.lineCap = "round";

    const cx = width * focus.x;
    const cy = height * focus.y;
    const speedBoost = 1 + Math.min(Math.abs(velocity) * 0.06, 4);
    const streak = Math.min(cfg.maxStreak, Math.abs(velocity) * cfg.streak);
    const dir = Math.sign(velocity);
    const baseAlpha = dark ? 1 : 0.6;

    for (const p of particles) {
      p.angle += p.speed * speedBoost;
      const x = cx + Math.cos(p.angle) * p.radius;
      const y = cy + Math.sin(p.angle) * p.radius * 0.55 + st * cfg.parallax * p.depth;
      if (x < -24 || x > width + 24 || y < -24 || y > height + 24) continue;

      const twinkle = 0.35 + 0.65 * Math.abs(Math.sin(tick * 0.018 + p.phase));
      const alpha = twinkle * p.depth * baseAlpha;
      const color = colors[p.color];
      ctx.globalAlpha = alpha;
      ctx.fillStyle = color;
      ctx.strokeStyle = color;

      const len = streak * p.depth;
      if (len > 1.5) {
        ctx.lineWidth = p.size;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x, y + dir * len);
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.arc(x, y, p.size * 0.5, 0, Math.PI * 2);
        ctx.fill();
        if (dark && p.size > 1.5) {
          ctx.globalAlpha = alpha * 0.18;
          ctx.beginPath();
          ctx.arc(x, y, p.size * 2.4, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
    ctx.globalAlpha = 1;
  };

  const ro = new ResizeObserver(resize);
  ro.observe(canvas);
  const io = new IntersectionObserver(
    ([entry]) => {
      visible = entry?.isIntersecting ?? true;
    },
    { root: scroller },
  );
  io.observe(canvas);
  const mo = new MutationObserver(() => {
    colors = readColors();
    dark = isDark();
  });
  mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme", "class"] });

  resize();
  raf = requestAnimationFrame(frame);

  return () => {
    cancelAnimationFrame(raf);
    ro.disconnect();
    io.disconnect();
    mo.disconnect();
    ctx.clearRect(0, 0, width, height);
  };
}

function spawn(reach: number): Particle {
  const depth = 0.3 + Math.random() * 0.7;
  const roll = Math.random();
  return {
    angle: Math.random() * Math.PI * 2,
    radius: (0.08 + Math.pow(Math.random(), 1.4) * 0.92) * reach,
    speed: heroConfig.particles.swirl * (0.5 + Math.random()),
    depth,
    size: (0.9 + Math.random() * 2) * (0.6 + depth * 0.6),
    color: roll < 0.5 ? 0 : roll < 0.85 ? 1 : 2,
    phase: Math.random() * Math.PI * 2,
  };
}

function readColors(): [string, string, string] {
  const s = getComputedStyle(document.documentElement);
  const [a, b, c] = COLOR_VARS.map((v) => s.getPropertyValue(v).trim() || "#ffffff");
  return [a, b, c];
}

function isDark(): boolean {
  return document.documentElement.dataset.theme !== "light";
}
