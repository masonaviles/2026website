/**
 * One-time (re-runnable) importer: Medium RSS → local MDX posts.
 *
 *   node scripts/import-medium.mjs [--dry]
 *
 * Medium's feed serves the full post body in <content:encoded>, so this is a
 * real content migration, not a link farm. Posts land in content/blog/*.mdx and
 * pick up the existing pipeline for free (Zod front-matter, reading time, tag
 * index, RSS, the speed_reader achievement).
 *
 * Images are pulled down to public/blog/<slug>/ — no runtime dependency on
 * Medium's CDN, and next/image needs real dimensions, which we read from the
 * downloaded bytes.
 *
 * Every imported post keeps a `canonical` pointing back at Medium. These URLs
 * are already indexed there; without it we'd be competing with ourselves.
 */

import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const FEED = "https://medium.com/feed/@mason.aviles.dev";
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const POSTS_DIR = path.join(ROOT, "content", "blog");
const IMAGES_ROOT = path.join(ROOT, "public", "blog");

const DRY = process.argv.includes("--dry");

/* ------------------------------------------------------------------ feed -- */

/**
 * Medium's RSS is machine-generated and stable, but we still fail loudly if the
 * shape drifts rather than silently importing empty posts.
 */
function parseFeed(xml) {
  const items = [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)].map((m) => m[1]);
  if (items.length === 0) throw new Error("No <item> elements — feed shape changed?");

  return items.map((raw) => {
    const field = (name) => {
      const m = raw.match(
        new RegExp(`<${name}>(?:<!\\[CDATA\\[)?([\\s\\S]*?)(?:\\]\\]>)?</${name}>`),
      );
      return m ? m[1].trim() : "";
    };
    const body = field("content:encoded");
    const title = decodeEntities(field("title"));
    if (!title || !body) throw new Error(`Item missing title/body: ${title || "(untitled)"}`);

    return {
      title,
      link: field("link").split("?")[0],
      pubDate: field("pubDate"),
      categories: [...raw.matchAll(/<category>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/category>/g)]
        .map((m) => m[1].trim())
        .filter(Boolean),
      body,
    };
  });
}

function decodeEntities(s) {
  return s
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&");
}

/* ----------------------------------------------------------------- slugs -- */

/** Medium slugs end in a hex post id — drop it. */
function slugFromLink(link) {
  const last = link.split("/").filter(Boolean).pop() ?? "";
  return last.replace(/-[0-9a-f]{8,}$/i, "");
}

/* ------------------------------------------------------------------ tags -- */

/**
 * Medium tags are SEO-shaped and highly redundant ("javascript",
 * "javascript-tips", "javascript-development" on one post). Collapse to the
 * site's vocabulary so the /blog filter row stays usable.
 */
const TAG_MAP = {
  javascript: "javascript",
  "javascript-tips": "javascript",
  "javascript-development": "javascript",
  coding: "engineering",
  "software-development": "engineering",
  "software-engineering": "engineering",
  python: "python",
  "python-programming": "python",
  "python-web-developer": "python",
  jupyter: "jupyter",
  "jupyter-notebook": "jupyter",
  shopify: "ecommerce",
  woocommerce: "ecommerce",
  bigcommerce: "ecommerce",
  magento: "ecommerce",
  ecommerce: "ecommerce",
  b2b: "business",
  "content-creation": "business",
  "solopreneur-scaling": "business",
  "b2b-linkedin-growth": "business",
  "service-business-systems": "business",
};

/** Posts Medium left untagged still deserve a tag. Keyed by slug. */
const TAG_FALLBACK = {
  "debugging-affiliate-tracking-discrepancies-a-systematic-approach": [
    "engineering",
    "ecommerce",
  ],
};

const MAX_TAGS = 3;

function normalizeTags(categories, slug) {
  const mapped = categories
    .map((c) => TAG_MAP[c.toLowerCase()] ?? null)
    .filter(Boolean);
  const unique = [...new Set(mapped)];
  const result = unique.length > 0 ? unique : (TAG_FALLBACK[slug] ?? []);
  return result.slice(0, MAX_TAGS);
}

/* ---------------------------------------------------------------- images -- */

/** Minimal JPEG/PNG/GIF header reader — next/image needs real dimensions. */
function imageSize(buf) {
  // PNG: IHDR is always the first chunk.
  if (buf.length > 24 && buf.readUInt32BE(0) === 0x89504e47) {
    return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20), ext: "png" };
  }
  // GIF: little-endian logical screen descriptor.
  if (buf.length > 10 && buf.toString("ascii", 0, 3) === "GIF") {
    return { width: buf.readUInt16LE(6), height: buf.readUInt16LE(8), ext: "gif" };
  }
  // JPEG: walk segments to the first start-of-frame.
  if (buf.length > 4 && buf.readUInt16BE(0) === 0xffd8) {
    let off = 2;
    while (off < buf.length - 9) {
      if (buf[off] !== 0xff) {
        off++;
        continue;
      }
      const marker = buf[off + 1];
      const len = buf.readUInt16BE(off + 2);
      // SOF0..SOF15, excluding the non-frame markers DHT/JPG/DAC.
      if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
        return {
          height: buf.readUInt16BE(off + 5),
          width: buf.readUInt16BE(off + 7),
          ext: "jpg",
        };
      }
      off += 2 + len;
    }
  }
  throw new Error("Unrecognized image format — cannot determine dimensions");
}

async function downloadImage(src, slug, index) {
  const res = await fetch(src, { headers: { "User-Agent": "Mozilla/5.0" } });
  if (!res.ok) throw new Error(`Image ${src} → HTTP ${res.status}`);
  const buf = Buffer.from(await res.arrayBuffer());
  const { width, height, ext } = imageSize(buf);
  const file = `${index}.${ext}`;

  if (!DRY) {
    const dir = path.join(IMAGES_ROOT, slug);
    await fs.mkdir(dir, { recursive: true });
    await fs.writeFile(path.join(dir, file), buf);
  }
  return { src: `/blog/${slug}/${file}`, width, height };
}

/* -------------------------------------------------------- html → markdown -- */

/**
 * MDX treats `{` and `<` as syntax. Escape them in prose so an imported
 * sentence can't blow up the build.
 */
function escapeMdx(text) {
  return text.replace(/([{}<>])/g, "\\$1");
}

function inlineToMarkdown(html) {
  let out = html
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/?(?:strong|b)>/gi, "**")
    .replace(/<\/?(?:em|i)>/gi, "_")
    .replace(/<code>([\s\S]*?)<\/code>/gi, (_, c) => `\`${decodeEntities(c)}\``)
    .replace(/<a[^>]*href="([^"]*)"[^>]*>([\s\S]*?)<\/a>/gi, (_, href, label) => `[${label}](${href})`)
    .replace(/<[^>]+>/g, "");
  out = decodeEntities(out);
  return escapeMdx(out).replace(/[ \t]+/g, " ").trim();
}

/**
 * Medium strips language annotations from code, so we infer one — otherwise
 * every block renders unhighlighted via rehype-pretty-code's default.
 */
function inferLanguage(code) {
  const c = code.trim();
  if (/^[{[][\s\S]*[}\]]$/.test(c) && /"\w+":/.test(c)) return "json";
  if (/^\s*(?:\$|npm |pnpm |yarn |curl |git |cd |brew )/m.test(c)) return "bash";
  if (/^\s*(?:def |import \w+$|from \w+ import |print\()/m.test(c)) return "python";
  if (/<\/[a-z]+>/.test(c) && !/=>/.test(c)) return "html";
  if (/\b(?:interface|type \w+ =|: string|: number)\b/.test(c)) return "ts";
  return "js";
}

async function bodyToMdx(html, slug) {
  // Strip Medium's view-tracking pixel before anything else looks at images.
  let src = html.replace(/<img[^>]*medium\.com\/_\/stat[^>]*>/gi, "");

  const blocks = [];
  let imageIndex = 0;
  let subtitle = null;

  // Tokenize on the block-level tags Medium actually emits.
  const pattern =
    /<figure>([\s\S]*?)<\/figure>|<pre>([\s\S]*?)<\/pre>|<blockquote>([\s\S]*?)<\/blockquote>|<(h[1-6])>([\s\S]*?)<\/\4>|<(ul|ol)>([\s\S]*?)<\/\6>|<p>([\s\S]*?)<\/p>/gi;

  for (const m of src.matchAll(pattern)) {
    const [, figure, pre, quote, hTag, hText, listTag, listBody, para] = m;

    if (figure !== undefined) {
      const imgSrc = figure.match(/src="([^"]+)"/)?.[1];
      if (!imgSrc) continue;
      const alt = decodeEntities(figure.match(/alt="([^"]*)"/)?.[1] ?? "");
      const caption = figure.match(/<figcaption[^>]*>([\s\S]*?)<\/figcaption>/i)?.[1];
      const img = await downloadImage(imgSrc, slug, imageIndex++);
      const captionAttr = caption ? ` caption="${inlineToMarkdown(caption).replace(/"/g, "'")}"` : "";
      // String attributes, not `width={1024}` — this MDX pipeline silently
      // drops JSX expression attributes but keeps string ones. next/image
      // coerces numeric strings.
      blocks.push(
        `<Figure src="${img.src}" width="${img.width}" height="${img.height}" alt="${alt.replace(/"/g, "'")}"${captionAttr} />`,
      );
      continue;
    }

    if (pre !== undefined) {
      const code = decodeEntities(pre.replace(/<br\s*\/?>/gi, "\n").replace(/<[^>]+>/g, ""));
      blocks.push(`\`\`\`${inferLanguage(code)}\n${code.trimEnd()}\n\`\`\``);
      continue;
    }

    if (quote !== undefined) {
      const text = inlineToMarkdown(quote);
      if (text) blocks.push(text.split("\n").map((l) => `> ${l}`).join("\n"));
      continue;
    }

    if (hTag !== undefined) {
      const text = inlineToMarkdown(hText);
      // Medium uses h3 as its top body heading; shift so the page's h1 stands alone.
      const level = hTag.toLowerCase() === "h3" ? "##" : "###";
      if (text) blocks.push(`${level} ${text}`);
      continue;
    }

    if (listTag !== undefined) {
      const ordered = listTag.toLowerCase() === "ol";
      const lines = [...listBody.matchAll(/<li[^>]*>([\s\S]*?)<\/li>/gi)]
        .map((li, i) => {
          const text = inlineToMarkdown(li[1]).replace(/\n+/g, " ");
          return text ? `${ordered ? `${i + 1}.` : "-"} ${text}` : null;
        })
        .filter(Boolean);
      if (lines.length) blocks.push(lines.join("\n"));
      continue;
    }

    if (para !== undefined) {
      const text = inlineToMarkdown(para);
      if (!text) continue;
      // The first italic paragraph is Medium's subtitle — promote it to the
      // front-matter description instead of repeating it in the body.
      if (subtitle === null && /^<em>[\s\S]*<\/em>$/i.test(para.trim())) {
        subtitle = text.replace(/^_|_$/g, "");
        continue;
      }
      blocks.push(text);
    }
  }

  return { mdx: blocks.join("\n\n"), subtitle };
}

/* ------------------------------------------------------------ front-matter -- */

function firstSentence(mdx, limit) {
  const prose = mdx
    .split("\n\n")
    .find((b) => !/^[#>`\-\d]|^<Figure/.test(b));
  if (!prose) return "";
  const flat = prose.replace(/\\([{}<>])/g, "$1").replace(/[*_`]/g, "").replace(/\n/g, " ");
  const cut = flat.match(/^.{40,}?[.!?](?=\s|$)/)?.[0] ?? flat;
  return cut.length > limit ? `${cut.slice(0, limit - 1).trimEnd()}…` : cut;
}

function yamlString(s) {
  return `"${s.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`;
}

function toIsoDate(pubDate) {
  const d = new Date(pubDate);
  if (Number.isNaN(d.getTime())) throw new Error(`Unparseable pubDate: ${pubDate}`);
  return d.toISOString().slice(0, 10);
}

/* ------------------------------------------------------------------ main -- */

async function main() {
  const res = await fetch(FEED, { headers: { "User-Agent": "Mozilla/5.0" } });
  if (!res.ok) throw new Error(`Feed fetch failed: HTTP ${res.status}`);
  const items = parseFeed(await res.text());

  console.log(`Feed: ${items.length} posts${DRY ? "  (dry run — nothing written)" : ""}\n`);

  for (const item of items) {
    const slug = slugFromLink(item.link);
    const { mdx, subtitle } = await bodyToMdx(item.body, slug);

    const description = (subtitle || firstSentence(mdx, 280)).slice(0, 280);
    if (!description) throw new Error(`No description derivable for ${slug}`);

    const tags = normalizeTags(item.categories, slug);
    const frontmatter = [
      "---",
      `title: ${yamlString(item.title.slice(0, 140))}`,
      `description: ${yamlString(description)}`,
      `date: "${toIsoDate(item.pubDate)}"`,
      `tags: [${tags.map((t) => `"${t}"`).join(", ")}]`,
      `canonical: "${item.link}"`,
      "---",
      "",
    ].join("\n");

    const file = path.join(POSTS_DIR, `${slug}.mdx`);
    if (!DRY) await fs.writeFile(file, `${frontmatter}\n${mdx}\n`, "utf-8");

    const images = (mdx.match(/<Figure /g) ?? []).length;
    const code = (mdx.match(/^```/gm) ?? []).length / 2;
    console.log(
      `  ${slug}\n    tags=[${tags}] images=${images} code=${code} chars=${mdx.length}`,
    );
  }

  console.log(`\nDone. ${items.length} posts → content/blog/`);
}

await main();
