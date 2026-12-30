import { revalidatePath, revalidateTag } from "next/cache";
import type { CollectionConfig, GlobalConfig } from "payload";

import { CMS_TAG } from "./cache";
import { normalizeCmsPath } from "./url";

type CollectionHooks = Pick<
  NonNullable<CollectionConfig["hooks"]>,
  "afterChange" | "afterDelete"
>;
type GlobalHooks = Pick<NonNullable<GlobalConfig["hooks"]>, "afterChange">;
type CmsDocLike = { path?: unknown; slug?: unknown };
type PathFor = (doc: CmsDocLike) => string | null;

function attempt(label: string, run: () => void) {
  try {
    run();
  } catch (error) {
    console.error(`[cms:revalidate] ${label} failed`, error);
  }
}

function pathVariants(path: string): string[] {
  const normalized = normalizeCmsPath(path);
  return normalized === "/" ? ["/"] : [normalized, `${normalized}/`];
}

export function revalidateCmsCollection(collection: string, paths: string[]) {
  attempt("tag cms", () => revalidateTag(CMS_TAG, "max"));
  attempt(`tag cms:${collection}`, () => revalidateTag(`cms:${collection}`, "max"));
  for (const path of new Set(paths.flatMap(pathVariants))) {
    attempt(`path ${path}`, () => revalidatePath(path));
  }
}

export function revalidateCmsGlobal() {
  attempt("tag cms", () => revalidateTag(CMS_TAG, "max"));
  attempt("layout /", () => revalidatePath("/", "layout"));
}

const nonEmpty = (value: unknown): value is string =>
  typeof value === "string" && value.trim() !== "";

export const pagePathFor: PathFor = (doc) => (nonEmpty(doc.path) ? doc.path : null);

export const postPathFor: PathFor = (doc) => {
  if (nonEmpty(doc.path)) return doc.path;
  return nonEmpty(doc.slug) ? `/blog/${doc.slug}` : null;
};

export function cmsCollectionHooks(
  collection: string,
  pathFor?: PathFor,
): CollectionHooks {
  const pathsOf = (doc: CmsDocLike | null | undefined): string[] => {
    if (!doc || !pathFor) return [];
    const path = pathFor(doc);
    return path ? [path] : [];
  };

  return {
    afterChange: [
      ({ doc, previousDoc, context }) => {
        if (!context?.disableRevalidate) {
          revalidateCmsCollection(collection, [...pathsOf(doc), ...pathsOf(previousDoc)]);
        }
        return doc;
      },
    ],
    afterDelete: [
      ({ doc, context }) => {
        if (!context?.disableRevalidate) {
          revalidateCmsCollection(collection, pathsOf(doc));
        }
        return doc;
      },
    ],
  };
}

export function cmsGlobalHooks(): GlobalHooks {
  return {
    afterChange: [
      ({ doc, context }) => {
        if (!context?.disableRevalidate) revalidateCmsGlobal();
        return doc;
      },
    ],
  };
}
