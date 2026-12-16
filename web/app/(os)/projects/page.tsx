import { ProjectCard } from "@/components/projects/ProjectCard";
import { PROJECTS } from "@/lib/projects";
import { HeroScene } from "@/components/hero/HeroScene";
import { Label } from "@/components/design-system/Label";

export const metadata = {
  title: "~/projects · mason.os",
  description:
    "Shipped work: Apple internal tools, client platforms, App Store apps, AI tools and marketing sites at scale.",
};

const FEATURED = 6;

export default function ProjectsPage() {
  const featured = PROJECTS.slice(0, FEATURED);
  const more = PROJECTS.slice(FEATURED);

  return (
    <section className="flex flex-col gap-6 pb-8">
      <HeroScene>
        <Label dot data-hero-fade className="font-mono text-ink-mute">
          ~/projects — {PROJECTS.length} entries
        </Label>
        <h1 data-hero-title className="mt-2 text-3xl font-bold tracking-tight">Things I&apos;ve shipped.</h1>
        <p className="mt-2 max-w-[60ch] text-sm leading-relaxed text-ink-soft">
          Client platforms, shipped apps, internal tools and side projects. Full stack, mostly in production with real users.
        </p>
      </HeroScene>

      <div className="flex flex-col gap-16">
        {featured.map((p, i) => (
          <ProjectCard key={p.id} project={p} index={i} />
        ))}
      </div>

      {more.length > 0 && (
        <details className="group/more">
          <summary className="mx-auto w-fit cursor-pointer list-none rounded-full border border-stroke px-5 py-2 font-mono text-xs text-ink-soft hover:border-accent hover:text-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent group-open/more:hidden">
            Show more work ({more.length})
          </summary>
          <div className="flex flex-col gap-16">
            {more.map((p, i) => (
              <ProjectCard key={p.id} project={p} index={FEATURED + i} />
            ))}
          </div>
        </details>
      )}
    </section>
  );
}
