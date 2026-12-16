import { ArrowUpRight } from "lucide-react";
import Image from "next/image";
import type { Project } from "@/lib/projects";

/** Image-led case: large cover, then index / title / context / summary. */
export function ProjectCard({ project, index }: { project: Project; index: number }) {
  const external = project.href?.startsWith("http");
  const n = String(index + 1).padStart(2, "0");
  // Shift the gradient focus per case so text-only covers don't look identical.
  const x = (index * 37) % 100;
  const y = (index * 61) % 100;

  const cover = (
    <div
      className="relative aspect-[16/9] overflow-hidden rounded-2xl [container-type:inline-size] border border-stroke bg-panel-2"
      style={
        project.image
          ? undefined
          : {
              backgroundImage: `radial-gradient(circle at ${x}% ${y}%, var(--eyebrow-stroke), transparent 60%), radial-gradient(circle at ${100 - x}% ${100 - y}%, var(--body-tint-2), transparent 55%), linear-gradient(var(--grid-line) 1px, transparent 1px), linear-gradient(90deg, var(--grid-line) 1px, transparent 1px)`,
              backgroundSize: "auto, auto, 32px 32px, 32px 32px",
            }
      }
    >
      {project.image ? (
        <Image
          src={project.image}
          alt=""
          fill
          sizes="(min-width: 1024px) 60vw, 100vw"
          className="object-cover motion-safe:transition-transform motion-safe:duration-700 motion-safe:group-hover:scale-[1.03]"
        />
      ) : (
        <div className="absolute inset-0 flex items-end p-6 sm:p-8">
          <span
            aria-hidden="true"
            className="max-w-[18ch] text-[clamp(1.25rem,7cqi,3.75rem)] font-bold leading-none tracking-tight text-ink motion-safe:transition-transform motion-safe:duration-700 motion-safe:group-hover:-translate-y-1"
          >
            {project.title}
          </span>
        </div>
      )}
      <span className="absolute left-4 top-4 font-mono text-[11px] text-ink-mute">{n}</span>
      {project.meta && (
        <span
          className="absolute right-4 top-4 rounded-full border px-2 py-px font-mono text-[10px]"
          style={{ background: "var(--eyebrow-bg)", borderColor: "var(--eyebrow-stroke)", color: "var(--accent)" }}
        >
          meta · this site
        </span>
      )}
    </div>
  );

  return (
    <article data-gsap-card className="group relative grid gap-5 lg:grid-cols-[3fr_2fr] lg:items-end lg:gap-8">
      {cover}
      <div className="flex flex-col gap-3">
        <p className="font-mono text-[11px] text-ink-mute">
          {project.context} · {project.era}
        </p>
        <h2 className="text-2xl font-semibold leading-tight tracking-tight text-ink">
          {project.href ? (
            <a
              href={project.href}
              target={external ? "_blank" : undefined}
              rel={external ? "noopener noreferrer" : undefined}
              className="inline-flex items-start gap-1.5 after:absolute after:inset-0 hover:text-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent rounded-sm"
            >
              {project.title}
              <ArrowUpRight size={18} aria-hidden="true" className="mt-1 shrink-0 text-ink-mute group-hover:text-accent" />
              {external && <span className="sr-only">(opens in new tab)</span>}
            </a>
          ) : (
            project.title
          )}
        </h2>
        <p className="text-sm leading-relaxed text-ink-soft">{project.summary}</p>
        <ul className="flex flex-col gap-1 text-[13px] leading-relaxed text-ink-soft">
          {project.highlights.map((h) => (
            <li key={h} className="flex gap-2.5">
              <span aria-hidden="true" className="mt-2 h-[3px] w-[3px] shrink-0 rounded-full bg-accent" />
              {h}
            </li>
          ))}
        </ul>
        <p className="font-mono text-[11px] text-ink-mute">{project.stack.join(" · ")}</p>
      </div>
    </article>
  );
}
