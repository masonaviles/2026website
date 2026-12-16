import clsx from "clsx";

type Props = React.HTMLAttributes<HTMLElement> & {
  as?: "p" | "span" | "div";
  dot?: boolean;
};

/**
 * Small caps label: 12px, weight 500, uppercase, 0.08em tracking.
 * Optional accent dot leads the text. Used for hero eyebrows and section tags.
 */
export function Label({ as: Tag = "p", dot = false, className, children, ...rest }: Props) {
  return (
    <Tag className={clsx("label-caps inline-flex items-center gap-2", className)} {...rest}>
      {dot ? <span aria-hidden="true" className="h-1 w-1 shrink-0 rounded-full bg-accent" /> : null}
      {children}
    </Tag>
  );
}
