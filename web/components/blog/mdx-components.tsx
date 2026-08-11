import type { MDXRemoteProps } from "next-mdx-remote/rsc";
import { Aside } from "./Aside";
import { Achievement } from "./Achievement";
import { Figure } from "./Figure";

export const mdxComponents: NonNullable<MDXRemoteProps["components"]> = {
  Aside,
  Achievement,
  Figure,
};
