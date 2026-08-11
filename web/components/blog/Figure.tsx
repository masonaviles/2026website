import Image from "next/image";

/**
 * Post imagery. Dimensions are baked in at import time so next/image can
 * reserve space and avoid layout shift — see scripts/import-medium.mjs.
 *
 * Dimensions arrive as strings: this MDX pipeline drops JSX *expression*
 * attributes (`width={1024}`) while preserving string ones, so the importer
 * emits `width="1024"`. next/image coerces numeric strings itself.
 */
export function Figure({
  src,
  width,
  height,
  alt = "",
  caption,
}: {
  src: string;
  width: number | string;
  height: number | string;
  alt?: string;
  caption?: string;
}) {
  return (
    <figure className="not-prose my-6">
      <Image
        src={src}
        width={Number(width)}
        height={Number(height)}
        alt={alt}
        sizes="(min-width: 1024px) 70ch, 100vw"
        className="h-auto w-full rounded-xl border border-stroke"
      />
      {caption && (
        <figcaption className="mt-2 text-center font-mono text-[11px] leading-relaxed text-ink-mute">
          {caption}
        </figcaption>
      )}
    </figure>
  );
}
