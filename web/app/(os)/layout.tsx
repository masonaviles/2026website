import { TopBar } from "@/components/os/TopBar";
import { Tabs } from "@/components/os/Tabs";
import { Rail } from "@/components/os/Rail";
import { StatusBar } from "@/components/os/StatusBar";
import { CommandPalette } from "@/components/os/CommandPalette";
import { HelpCheatsheet } from "@/components/os/HelpCheatsheet";
import { AppHooks } from "@/components/achievements/AppHooks";
import { ToastQueue } from "@/components/achievements/ToastQueue";
import { OsMotionFrame } from "@/components/motion/OsMotionFrame";
import { GsapRouteTransition } from "@/components/motion/GsapRouteTransition";
import { getAllPosts } from "@/lib/blog";

export default async function OsLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const posts = await getAllPosts();
  const paletteBlogLinks = posts.map((p) => ({
    slug: p.slug,
    title: p.meta.title,
  }));

  return (
    <>
      <OsMotionFrame>
        <TopBar />
        <Tabs />
        <div className="grid min-h-0 grid-cols-1 lg:grid-cols-[240px_1fr]">
          <Rail postCount={posts.length} />
          <main
            data-gsap-shell="main"
            className="scrollbar-themed overflow-auto"
            style={{ background: "var(--editor-grad)" }}
          >
            <div className="relative min-h-full px-4 py-5 sm:px-6 sm:py-6">
              <GsapRouteTransition>{children}</GsapRouteTransition>
            </div>
          </main>
        </div>
        <StatusBar />
      </OsMotionFrame>
      <AppHooks />
      <CommandPalette posts={paletteBlogLinks} />
      <HelpCheatsheet />
      <ToastQueue />
    </>
  );
}
