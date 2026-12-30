import type { BlogAuthor, BlogBlock, BlogPost } from "@/lib/blog-data";
import { calendarDate, isPlaceholderCover, isPublishDateReached, sameAsset } from "@/lib/blog-publish";
import { DEFAULT_COVER } from "@/lib/ranked/config";

import { cachedCmsRead } from "./cache";
import { lexicalToBlocks } from "./lexical-to-blocks";
import { publicMediaUrl } from "./media-url";
import { getCMS, isCMSConfigured } from "./payload";
import { withCMS } from "./safe";
import type { CmsRoutedDoc } from "./types";
import { normalizeCmsPath } from "./url";

const DR_AUGUSTIN: BlogAuthor = {
  name: "Dr. Bimisa Augustin",
  credentials: "DNP, FNP-C, PMHNP-BC",
  role: "Doctor of Nursing Practice · Family & Psychiatric NP",
  image: "/images/providers/dr-bimisa-augustin.jpg",
};

const DR_GARTH: BlogAuthor = {
  name: "Dr. Larissa Garth",
  credentials: "DMSC, MPH, MPAS, PA-C",
  role: "Doctor of Medical Science · Certified Physician Assistant",
  image: "/images/providers/dr-larissa-garth.jpg",
};

function inferCategory(title: string): { category: string; href: string } {
  const t = title.toLowerCase();
  if (/(iv|hydrat|myers|drip|infusion)/.test(t)) {
    return { category: "IV Nutrition", href: "/iv-nutrition/" };
  }
  if (/(testosterone|\blow t\b|men'?s health|men'?s wellness)/.test(t)) {
    return { category: "Men's Health", href: "/men/" };
  }
  if (/(regenerative|stem cell)/.test(t)) {
    return { category: "Regenerative Medicine", href: "/stem-cells/" };
  }
  if (/(hormone|menopause|perimenopause|hot flash|estradiol|progesterone|bioidentical)/.test(t)) {
    return { category: "Hormone Therapy", href: "/hormone-therapy/" };
  }
  if (/(women|female|gynecolog)/.test(t)) {
    return { category: "Women's Health", href: "/women/" };
  }
  return { category: "Insights", href: "/blog/" };
}

function authorFromName(name?: string | null): BlogAuthor {
  const value = name?.trim() ?? "";
  const lower = value.toLowerCase();
  if (lower.includes("garth")) return DR_GARTH;
  if (!value || lower.includes("augustin")) return DR_AUGUSTIN;
  return {
    name: value,
    credentials: "",
    role: "Central Texas Holistic Care",
    image: DR_AUGUSTIN.image,
  };
}

/** Public blog slug from the stored path, then the slug field. */
export function publicBlogSlug(doc: Pick<CmsRoutedDoc, "path" | "slug">): string | null {
  const path = doc.path ? normalizeCmsPath(doc.path) : "";
  if (path.startsWith("/blog/")) {
    const rest = path.slice("/blog/".length);
    if (rest && !rest.includes("/")) return rest;
  }
  const slug = doc.slug?.trim();
  if (slug && !slug.includes("/")) return slug;
  return null;
}

function blockWords(blocks: BlogBlock[]): number {
  const text = blocks
    .map((block) => {
      switch (block.type) {
        case "p":
        case "h2":
        case "h3":
        case "quote":
          return block.text;
        case "callout":
          return `${block.title} ${block.text}`;
        case "list":
          return block.items.join(" ");
        case "steps":
          return block.items.map((item) => `${item.title ?? ""} ${item.text}`).join(" ");
        default:
          return "";
      }
    })
    .join(" ");
  return text.split(/\s+/).filter(Boolean).length;
}

function dateOnly(value?: string | null): string {
  return calendarDate(value) ?? new Date().toISOString().slice(0, 10);
}

/** Map a published CMS post onto the designed article shape. */
export function cmsPostToBlogPost(doc: CmsRoutedDoc): BlogPost | null {
  const slug = publicBlogSlug(doc);
  const title = doc.title?.trim();
  if (!slug || !title) return null;

  let blocks = lexicalToBlocks(doc.content);
  let coverImage = publicMediaUrl(doc.heroImage) || "";
  const leadingImage = blocks[0]?.type === "image" ? blocks[0] : null;
  if (
    leadingImage &&
    (isPlaceholderCover(coverImage) || sameAsset(leadingImage.src, coverImage))
  ) {
    if (isPlaceholderCover(coverImage)) coverImage = leadingImage.src;
    blocks = blocks.slice(1);
  }
  if (isPlaceholderCover(coverImage)) coverImage = DEFAULT_COVER;
  const firstParagraph = blocks.find((block) => block.type === "p");
  const excerpt = (doc.excerpt?.trim() || (firstParagraph?.type === "p" ? firstParagraph.text : "") || title).slice(
    0,
    320,
  );
  const inferred = inferCategory(`${doc.category ?? ""} ${title}`);
  const category = doc.category?.trim() || inferred.category;
  const categoryHref = inferred.href;
  const content = blocks.length > 0 ? blocks : [{ type: "p" as const, text: excerpt }];
  const relatedServiceHref = categoryHref === "/blog/" ? "/contact/" : categoryHref;

  return {
    slug,
    title,
    excerpt,
    category,
    categoryHref,
    readMinutes: Math.max(3, Math.round(blockWords(content) / 200)),
    publishedAt: dateOnly(doc.publishedAt || doc.updatedAt),
    updatedAt: doc.updatedAt ?? undefined,
    author: authorFromName(doc.authorName),
    coverImage,
    tags: [category],
    relatedServiceHref,
    relatedServiceLabel: relatedServiceHref === "/contact/" ? "Contact the clinic" : `Explore ${category}`,
    content,
  };
}

function matchesBlogSlug(doc: CmsRoutedDoc, slug: string): boolean {
  if (doc.slug?.trim() === slug) return true;
  return publicBlogSlug(doc) === slug;
}

/**
 * Publish-date checks stay outside the cache so a post whose date passes
 * during the cache window appears without waiting for the next revalidation
 * to re-read the rows.
 */
const cachedPublishedCmsBlogPosts = cachedCmsRead(
  "blog-posts-published",
  async (): Promise<BlogPost[]> => {
    const payload = await getCMS();
    const result = await payload.find({
      collection: "posts",
      draft: false,
      overrideAccess: false,
      depth: 2,
      limit: 1000,
      pagination: false,
      sort: "-publishedAt",
      where: {
        _status: {
          equals: "published",
        },
      },
    });

    const posts: BlogPost[] = [];
    const seen = new Set<string>();
    for (const doc of result.docs as CmsRoutedDoc[]) {
      if (doc._status && doc._status !== "published") continue;
      const post = cmsPostToBlogPost(doc);
      if (!post || seen.has(post.slug)) continue;
      seen.add(post.slug);
      posts.push(post);
    }
    return posts;
  },
  ["cms:posts"],
);

function publishedCmsPosts(posts: BlogPost[]): BlogPost[] {
  return posts
    .filter((post) => isPublishDateReached(post.publishedAt))
    .sort((a, b) => new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime());
}

/** Published CMS posts. Throws when the CMS read fails. */
export async function queryPublishedCmsBlogPostsStrict(): Promise<BlogPost[]> {
  if (!isCMSConfigured()) return [];
  return publishedCmsPosts(await cachedPublishedCmsBlogPosts());
}

/** Published CMS posts for the designed blog index. Empty when the DB is down. */
export async function queryPublishedCmsBlogPosts(): Promise<BlogPost[]> {
  if (!isCMSConfigured()) return [];
  const posts = await withCMS(() => cachedPublishedCmsBlogPosts(), []);
  return publishedCmsPosts(posts);
}

async function findCmsBlogPost(
  slug: string,
  draft: boolean,
): Promise<BlogPost | null> {
  const payload = await getCMS();
  const path = normalizeCmsPath(`/blog/${slug}`);
  const result = await payload.find({
    collection: "posts",
    draft,
    overrideAccess: draft,
    depth: 2,
    limit: 5,
    where: {
      or: [{ slug: { equals: slug } }, { path: { equals: path } }],
    },
  });

  for (const doc of result.docs as CmsRoutedDoc[]) {
    if (!draft && doc._status && doc._status !== "published") continue;
    if (!matchesBlogSlug(doc, slug)) continue;
    const post = cmsPostToBlogPost(doc);
    if (post) return post;
  }
  return null;
}

const cachedPublishedCmsBlogPostBySlug = cachedCmsRead(
  "blog-post-by-slug",
  (slug: string) => findCmsBlogPost(slug, false),
  ["cms:posts"],
);

/**
 * One published CMS post for a blog URL slug.
 * Throws when the CMS read fails so a database blip cannot cache a 404.
 * A successful lookup with no matching post returns null.
 */
export async function queryCmsBlogPostBySlug(slug: string): Promise<BlogPost | null> {
  if (!isCMSConfigured() || !slug) return null;
  try {
    const post = await cachedPublishedCmsBlogPostBySlug(slug);
    if (!post || !isPublishDateReached(post.publishedAt)) return null;
    return post;
  } catch (error) {
    if (process.env.NEXT_PHASE === "phase-production-build") {
      console.error("[cms]", error);
      return null;
    }
    throw error;
  }
}

/**
 * Draft CMS post for a blog slug. Used only by the draft preview route, which is
 * dynamic and never cached.
 */
export async function queryCmsDraftBlogPostBySlug(slug: string): Promise<BlogPost | null> {
  if (!isCMSConfigured() || !slug) return null;
  return withCMS(() => findCmsBlogPost(slug, true), null);
}
