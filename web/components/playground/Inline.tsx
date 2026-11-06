import { splitInline } from "@/lib/markdown";

/** Renders a model answer's inline markdown as elements — never as HTML. */
export function Inline({ text }: { text: string }) {
  return (
    <>
      {splitInline(text).map((span, i) => {
        if (span.kind === "bold") {
          return (
            <strong key={i} className="font-semibold text-ink">
              {span.text}
            </strong>
          );
        }
        if (span.kind === "italic") {
          return <em key={i}>{span.text}</em>;
        }
        if (span.kind === "code") {
          return (
            <code key={i} className="font-mono text-accent-2">
              {span.text}
            </code>
          );
        }
        return <span key={i}>{span.text}</span>;
      })}
    </>
  );
}
