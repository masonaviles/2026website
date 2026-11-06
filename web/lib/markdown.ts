/**
 * The models answer in markdown, so both demos were printing literal
 * `**asterisks**` on the page. Full markdown rendering would mean a parser and
 * a sanitizer for three constructs the model actually uses; this splits the
 * inline ones out instead and the caller renders them as React elements, so
 * nothing is ever interpreted as HTML.
 *
 * Block-level markdown (headings, lists) is left alone — the answers are
 * paragraphs, and `whitespace-pre-wrap` already keeps their breaks.
 */

export type InlineSpan =
  | { kind: "text"; text: string }
  | { kind: "bold"; text: string }
  | { kind: "italic"; text: string }
  | { kind: "code"; text: string };

// Bold first: `**x**` would otherwise match the italic branch twice.
const INLINE = /(\*\*[^*]+\*\*|\*[^*\n]+\*|`[^`\n]+`)/g;

export function splitInline(text: string): InlineSpan[] {
  return text
    .split(INLINE)
    .filter((part) => part !== "")
    .map((part) => {
      if (part.startsWith("**") && part.endsWith("**")) {
        return { kind: "bold", text: part.slice(2, -2) } as const;
      }
      if (part.startsWith("`") && part.endsWith("`") && part.length > 1) {
        return { kind: "code", text: part.slice(1, -1) } as const;
      }
      if (part.startsWith("*") && part.endsWith("*") && part.length > 1) {
        return { kind: "italic", text: part.slice(1, -1) } as const;
      }
      return { kind: "text", text: part } as const;
    });
}
