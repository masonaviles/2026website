export type ProjectTag =
  | "frontend"
  | "fullstack"
  | "design-system"
  | "ai"
  | "marketing-site"
  | "internal-tooling"
  | "email"
  | "a11y"
  | "i18n"
  | "cms"
  | "perf"
  | "mobile"
  | "ecommerce"
  | "game";

export interface Project {
  id: string;
  title: string;
  /** One-line role/company. */
  context: string;
  /** Years active. */
  era: string;
  /** Short pitch — 1–2 sentences. */
  summary: string;
  /** Key receipts. */
  highlights: string[];
  tags: ProjectTag[];
  stack: string[];
  /** External link (live site, write-up, GitHub). */
  href?: string;
  /** Cover image under /public (16:9). Falls back to a generated cover. */
  image?: string;
  /** Whether this is meta (the site itself). */
  meta?: boolean;
}

// Source of truth for client/employer work: the Toptal portfolio (18 entries, Uptime merged into one).
export const PROJECTS: Project[] = [
  {
    id: "beyond-the-man-box",
    title: "Beyond The Man Box",
    context: "Co-founder & fractional CTO · sole engineer",
    era: "2026 –",
    summary:
      "An AI assessment and coaching platform: a free archetype quiz leading into a paid assessment that generates a personalized PDF report through the Claude API.",
    highlights: [
      "Astro with React islands on Supabase (Postgres, Auth, Edge Functions, RLS).",
      "Owns prompt engineering, token cost controls and key management for report generation.",
      "Stripe checkout, Brevo email automation, 365-day referral attribution, Netlify CI/CD.",
    ],
    tags: ["fullstack", "ai"],
    stack: ["astro", "react", "typescript", "supabase", "claude-api", "stripe"],
    href: "https://beyondthemanbox.com",
    image: "/projects/beyond-the-man-box.jpg",
  },
  {
    id: "mason-os",
    title: "mason.os",
    context: "Personal · Next.js + FastAPI + SQLite",
    era: "2026 –",
    summary:
      "This site. An interactive 'operating system' portfolio — window chrome, command palette, gamified exploration, Bug Hunt mini-game. Built with Claude Code as a co-author.",
    highlights: [
      "Next.js 16 (App Router) on Netlify; FastAPI + SQLAlchemy on Fly.io with SQLite on a mounted volume.",
      "Live design system at /system uses the same component imports as the production hero.",
      "Light/dark theme with hydration-safe pre-paint toggle.",
    ],
    tags: ["fullstack", "design-system", "ai", "frontend"],
    stack: ["next.js", "react", "typescript", "tailwind", "fastapi", "sqlite"],
    href: "https://gitaddmason.dev",
    image: "/projects/mason-os.jpg",
    meta: true,
  },
  {
    id: "beren",
    title: "Beren — Shopify theme",
    context: "Custom Shopify theme · Toptal client",
    era: "2026",
    summary:
      "A custom Shopify theme for Beren, a luxury tennis apparel and cosmetics brand, built from a Figma hand-off: homepage, product, collection, slide-out bag, search and a pre-launch 'coming soon' gate.",
    highlights: [
      "Product page driven by metafields: size assistant, swatches with fallbacks, and Complete your look.",
      "Slide-out bag with discounts and recommendations; a ?bag= link refills it from an email or ad.",
      "Per-network affiliate pixels kept out of the theme, with a consent and tracking plan.",
    ],
    tags: ["ecommerce", "frontend"],
    stack: ["shopify", "liquid", "javascript", "css", "figma"],
    href: "https://shopberen.com",
    image: "/projects/beren.jpg",
  },
  {
    id: "wedding-site",
    title: "Mason & Shay 2027",
    context: "Personal · wedding website",
    era: "2026",
    summary:
      "Our wedding site: schedule, venue, travel and Bali guides, registry and gallery, with an RSVP flow guests can come back to and update.",
    highlights: [
      "RSVPs land in Netlify Blobs through a form-submission function.",
      "Guests reload their own reply by exact email + phone match, rate-limited, never listable.",
      "Password-protected admin list using the browser's Basic Auth prompt and a timing-safe compare.",
    ],
    tags: ["fullstack", "frontend"],
    stack: ["html", "css", "javascript", "netlify-functions", "netlify-blobs"],
    href: "https://masonshay2027.com/",
    image: "/projects/wedding.jpg",
  },
  {
    id: "allfluence",
    title: "Content creator job board",
    context: "Lead contributor · Allfluence",
    era: "2026",
    summary:
      "A role-based marketplace connecting brands with content creators, built from scratch. Three account types, each with its own permissions, dashboard and stage in the hiring flow.",
    highlights: [
      "Permissions enforced in the back end at the query level, not bolted on in templates.",
      "Django models + API and Vue/Nuxt front ends, end to end.",
      "AI-assisted implementation and review with Claude Code and Codex.",
    ],
    tags: ["fullstack", "ai"],
    stack: ["python", "django", "postgresql", "vue", "nuxt"],
    href: "https://app.allfluence.co/",
    image: "/projects/allfluence-site.jpg",
  },
  {
    id: "golf-ticketing",
    title: "Golf ticketing platform",
    context: "Lead contributor · client under NDA",
    era: "2026",
    summary:
      "Point of sale, admin dashboard and online checkout over one domain model, built from an empty repo for a golf venue.",
    highlights: [
      "Availability, pricing and redemption live in one back-end authority all three clients read from.",
      "204 commits, ~216k lines added as lead contributor.",
      "FastAPI + Postgres back end, Vue/Nuxt front ends.",
    ],
    tags: ["fullstack", "ecommerce"],
    stack: ["python", "fastapi", "postgresql", "vue", "nuxt"],
    href: "https://pegasusticketing.com/",
    image: "/projects/golf-ticketing.jpg",
  },
  {
    id: "bias-drill",
    title: "Bias Drill",
    context: "Solo · App Store (iOS, iPadOS, macOS, visionOS)",
    era: "2026",
    summary:
      "A native SwiftUI training app that drills one skill: predicting which way a hidden candle expands off its open. Designed, built and shipped solo through v1.0.1.",
    highlights: [
      "Zero network calls: seeded synthetic markets, public-domain history, user CSV imports.",
      "Licensing-driven data pipeline in Python; only redistribution-free data is bundled.",
      "One-time StoreKit unlock; no account, ads or data collection.",
    ],
    tags: ["mobile"],
    stack: ["swift", "swiftui", "storekit", "python"],
    href: "https://apps.apple.com/app/bias-drill-trading-practice/id6812582254",
    image: "/projects/bias.jpg",
  },
  {
    id: "overmelt",
    title: "Overmelt",
    context: "Solo · iOS + Android",
    era: "2026",
    summary:
      "A jewelry pricing app that shows the number that decides a purchase: the multiple of melt value, graded against benchmarks per metal, category and weight class.",
    highlights: [
      "Surfaces grams per inch, the only figure that reveals solid vs hollow chains (a 4.7× spread on one spec).",
      "Every number derived and shown; spot price timestamped and overridable.",
      "Local Drizzle + SQLite store; push entitlement stripped because it isn't used.",
    ],
    tags: ["mobile"],
    stack: ["react-native", "expo", "typescript", "sqlite", "drizzle"],
    href: "https://apps.apple.com/app/id6823787266",
    image: "/projects/overmelt.jpg",
  },
  {
    id: "porter-pass",
    title: "Porter Pass",
    context: "Product build · school dance ticketing",
    era: "2026",
    summary:
      "School dance tickets that text parents. Students buy online, a parent approves and signs the waiver by text, and every door scan texts home.",
    highlights: [
      "Organizer app with roles, sponsor approvals, school branding and background jobs for reminders and refunds.",
      "Phone-camera door scanner with volunteer and lead PINs.",
      "English and Spanish from day one; a test keeps both dictionaries in sync.",
    ],
    tags: ["fullstack", "i18n", "ecommerce"],
    stack: ["next.js", "react", "typescript", "firebase", "stripe", "netlify"],
    href: "https://porter-pass.netlify.app/",
    image: "/projects/porter-pass.jpg",
  },
  {
    id: "memorially",
    title: "Memorially",
    context: "Personal · product prototype",
    era: "2025",
    summary:
      "A platform for building tribute pages for loved ones: details, photos, and optional RSVPs or livestreams through a guided form flow.",
    highlights: ["Step-by-step form flow designed for families and caregivers."],
    tags: ["frontend"],
    stack: ["next.js", "react", "tailwind", "shadcn/ui"],
    href: "https://memorially.vercel.app",
    image: "/projects/memorially.jpg",
  },
  {
    id: "producer-checklist",
    title: "Producer checklist + email generator",
    context: "Personal · internal-tool prototype",
    era: "2025",
    summary:
      "Template-driven checklist and scaffolding for producers and PMs across creative, dev, QA and launch, with templated stakeholder emails.",
    highlights: ["Import/export projects; localStorage save/load."],
    tags: ["internal-tooling", "email"],
    stack: ["next.js", "tailwind", "chakra-ui"],
    href: "https://email-generator-ma.netlify.app/",
    image: "/projects/producer-checklist.jpg",
  },
  {
    id: "transanta",
    title: "TranSanta donor + gift matching",
    context: "Nonprofit · internal tools",
    era: "2023 –",
    summary:
      "Internal tools for a nonprofit that connects donors with trans youth through holiday wish lists: gift-to-child matching and donor insight views.",
    highlights: [
      "Replaced spreadsheet tracking for non-technical volunteers.",
      "Built for heavy seasonal spikes in requests and donations.",
    ],
    tags: ["internal-tooling", "fullstack"],
    stack: ["python", "javascript", "web-scraping"],
    href: "https://www.transanta.com/",
    image: "/projects/transanta.jpg",
  },
  {
    id: "shopify-cro",
    title: "Shopify + WooCommerce conversion program",
    context: "Managed program · brands under NDA",
    era: "2026 –",
    summary:
      "An ongoing conversion optimization program across retail storefronts in footwear, cookware, personal care, apparel and real estate, on shared infrastructure.",
    highlights: [
      "Defensive attribution layer that survives theme updates and app conflicts without breaking checkout.",
      "Liquid theme work, WooCommerce integration, Next.js front ends served from Express.",
      "Apple Maps, Instagram, YouTube, TikTok and Claude API integrations.",
    ],
    tags: ["ecommerce", "frontend", "ai"],
    stack: ["shopify", "liquid", "woocommerce", "next.js", "typescript", "express"],
  },
  {
    id: "clarity",
    title: "Clarity — AI report generator",
    context: "Personal · full stack",
    era: "2026",
    summary:
      "Turns disparate web sources into structured marketing intelligence reports: executive summary, category analyses, platform strategy and action plan.",
    highlights: [
      "Two-stage Claude pipeline: extract facts per source, then generate each section from those records.",
      "Shared context keeps scoring consistent; any section regenerates on its own.",
      "Background extraction with per-source status, so one bad source can't fail a report.",
    ],
    tags: ["fullstack", "ai"],
    stack: ["python", "fastapi", "pydantic", "vue", "pinia", "claude-api"],
  },
  {
    id: "murder-in-the-dark",
    title: "Murder in the Dark",
    context: "Personal · cross-platform party game",
    era: "2026",
    summary:
      "A hidden-role party game where a native iPhone app and a web app join the same live game, with a TV display page for the room.",
    highlights: [
      "Rules engine written once in TypeScript; SwiftUI embeds it as one bundled JS file.",
      "Unit tests plus a 1,000-game simulation harness.",
      "Live rooms on Firebase Realtime Database with tested security rules.",
    ],
    tags: ["fullstack", "mobile", "game"],
    stack: ["typescript", "react", "swiftui", "firebase"],
  },
  {
    id: "slot-poker",
    title: "Slot Poker RPG",
    context: "Personal · iOS roguelike",
    era: "2026",
    summary:
      "A roguelike where a poker-hand slot reel replaces the attack button, climbing a 50-floor tower across ten biomes.",
    highlights: [
      "Content in JSON with integrity validation, so design changes need no code changes.",
      "Python combat simulator plays thousands of runs against 14 balance guardrails.",
      "Swift mirror of the simulator in CI catches drift between design model and engine.",
    ],
    tags: ["mobile", "game"],
    stack: ["swift", "swiftui", "tca", "python", "xcodegen"],
  },
  {
    id: "yupoo-companion",
    title: "Yupoo Companion",
    context: "Solo · Chrome Web Store",
    era: "2026",
    summary:
      "A published Manifest V3 extension that makes a high-traffic image-gallery marketplace usable: resizing, theming, presets, custom CSS and cross-album favorites.",
    highlights: [
      "Requests one domain by default; anything wider is an optional permission.",
      "Owns the content script, popup, storage, store listing and release script.",
      "Shipped through 28 point releases.",
    ],
    tags: ["frontend"],
    stack: ["javascript", "chrome-extensions", "css"],
    href: "https://chromewebstore.google.com/detail/yupoo-companion/jkkokdekhjgdklbpkilnnmahhbaanhpd",
  },
  {
    id: "cuestack",
    title: "CueStack",
    context: "Personal · open-source package",
    era: "2026",
    summary:
      "White-label, themeable step-by-step cue timer. A framework-free engine shipped as a package, with a Preact player + builder that embeds into Astro sites.",
    highlights: [
      "URL + localStorage sharing, pluggable ad slots, Astro templates.",
      "Axe-clean a11y, backgrounded-tab resilience, 105 tests green.",
    ],
    tags: ["frontend", "a11y"],
    stack: ["typescript", "preact", "astro", "vitest"],
    href: "https://github.com/masonaviles/timer",
  },
  {
    id: "plotterscape",
    title: "Plotterscape",
    context: "Personal · generative art",
    era: "2026",
    summary:
      "Generative pen-plotter studio bridging 2D plotter art and 3D, rendered as tubes in an orbitable Three.js scene.",
    highlights: [
      "React Three Fiber scene with merged BufferGeometry for performant rendering.",
      "Simplex-noise flow fields driven by a live Leva parameter panel.",
    ],
    tags: ["frontend", "perf"],
    stack: ["next.js", "three.js", "react-three-fiber", "zustand"],
    href: "https://github.com/masonaviles/plotterscape",
  },
  {
    id: "trading-discord-bots",
    title: "Trading Discord bots",
    context: "Personal · Python automation",
    era: "2026",
    summary:
      "An RSS news bot posting financial headlines and a market-sessions bot announcing global market opens and closes.",
    highlights: [
      "Polls 6 financial feeds and deduplicates across restarts.",
      "Tracks Sydney, Tokyo, London, New York and CME sessions with 30-minute warnings.",
    ],
    tags: ["fullstack"],
    stack: ["python", "discord", "rss"],
    href: "https://github.com/masonaviles/rss_feed_discord",
  },
  {
    id: "usda",
    title: "USDA weather + science sites",
    context: "Senior front-end CMS engineer · Aleut Federal",
    era: "2024 – 2025",
    summary:
      "Drupal applications presenting complex scientific datasets for federal weather and environmental programs.",
    highlights: [
      "Aligned published weather data with agency figures.",
      "Section 508 + WCAG 2.1 AA audits and fixes as a gate on new work.",
      "Met with farmers and scientists to drive UI decisions.",
    ],
    tags: ["cms", "a11y", "frontend"],
    stack: ["drupal", "twig", "scss", "section-508"],
  },
  {
    id: "uptime",
    title: "Uptime.com marketing site + web app",
    context: "Sole marketing engineer · Level Studios",
    era: "2021 – 2024",
    summary:
      "Owned the marketing site's architecture end to end, and migrated the product app onto a custom Chakra UI component library.",
    highlights: [
      "SEO + CI/CD work raised organic visibility by 20%.",
      "Pricing workflow and profile pages that improved trial-to-paid conversion.",
      "One themeable design system replacing per-page variations in the app.",
    ],
    tags: ["frontend", "design-system", "marketing-site", "perf"],
    stack: ["react", "typescript", "tailwind", "chakra-ui"],
    href: "https://uptime.com",
  },
  {
    id: "email-engineering",
    title: "Modular email template system",
    context: "Email engineering lead · AKQA · Amperity",
    era: "2019 –",
    summary:
      "Session-cookie-based email templates powering multi-campaign workflows. Modular blocks let non-technical teams ship branded campaigns on their own.",
    highlights: [
      "Cut campaign turnaround by ~50% at Amperity.",
      "Led email engineering on a Fortune-500 account at AKQA.",
    ],
    tags: ["email", "design-system"],
    stack: ["html", "css", "liquid", "litmus"],
  },
  {
    id: "amperity",
    title: "Amperity PHP → Craft CMS replatform",
    context: "Sole front-end + CMS engineer · Amperity",
    era: "2019 – 2020",
    summary:
      "Migrated a hand-rolled PHP marketing site to Craft CMS, modeling content so marketing could own it without engineering tickets.",
    highlights: [
      "−40% marketing dependency on engineering; +25% page performance; +18% inbound leads.",
      "Modular email template system cut campaign turnaround by 50%.",
      "Managed external agencies through the redesign, on schedule and in scope.",
    ],
    tags: ["cms", "marketing-site", "email", "a11y"],
    stack: ["php", "craft-cms", "html", "css", "javascript"],
    href: "https://amperity.com",
  },
  {
    id: "smartsheet",
    title: "Smartsheet Drupal platform",
    context: "Front-end lead · Smartsheet",
    era: "2014 – 2019",
    summary:
      "Maintained the Drupal codebase behind Smartsheet's public site for millions of monthly visitors, and led front end for two major migrations.",
    highlights: [
      "Responsive multilingual landing page system, IE8 through modern browsers.",
      "Extended Lingotek workflows: −35% localization turnaround.",
      "Set the front-end standards new engineers onboarded into.",
    ],
    tags: ["cms", "i18n", "marketing-site"],
    stack: ["drupal", "php", "javascript", "lingotek"],
    href: "https://www.smartsheet.com",
  },
  {
    id: "apple-dashboard",
    title: "Apple internal dashboard & report builder",
    context: "Front-end architecture lead · AKQA / Level Studios",
    era: "2021 – 2025",
    summary:
      "An internal React platform for Apple's engineering org that replaced scattered spreadsheets and email threads with one source of truth for project status.",
    highlights: [
      "Real-time dashboards for Dev Engineering Leads: status, delivery metrics, lifecycle stages.",
      "Configurable report builder so non-technical PMs export their own views.",
      "Automated email + ticket generation tied to dev process stages; WCAG 2.1 / 508 component library.",
    ],
    tags: ["frontend", "internal-tooling", "a11y", "design-system"],
    stack: ["react", "next.js", "typescript", "section-508"],
  },
  {
    id: "apple-cart-upsell",
    title: "Apple retail cart upsell engine",
    context: "AKQA / Level Studios",
    era: "2021 – 2025",
    summary:
      "Cart upsell experiences and the recommendation engine behind them on Apple's high-traffic retail properties, across product, Education and AirPods accessories.",
    highlights: [
      "Category-mapped recommendations with localization and personalization rules per locale.",
      "Scripts tuned for payload and execution cost on the critical rendering path.",
      "First-party cookie + session tracking for personalization.",
    ],
    tags: ["ecommerce", "perf", "i18n"],
    stack: ["shopify", "liquid", "javascript", "core-web-vitals"],
  },
];
