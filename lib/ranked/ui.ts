import {
  BLOG_POSTS,
  getRelatedPosts,
  normalizeBulletBlocks,
  type BlogBlock,
  type BlogPost,
} from "@/lib/blog-data";
import { SITE_URL } from "@/lib/site";

import {
  dedupeBlogPosts,
  isPublishDateReached,
  normalizeBlogTitle,
  type BlogPostOrigin,
} from "@/lib/blog-publish";
import { fallbackWithoutCaching, isProductionBuild } from "@/lib/keep-last-good";
import {
  queryCmsBlogPostBySlug,
  queryCmsDraftBlogPostBySlug,
  queryPublishedCmsBlogPosts,
  queryPublishedCmsBlogPostsStrict,
} from "@/lib/cms/posts";

import { getPublishedBlogPosts } from "./posts";
import type { BlogPostData } from "./types";

const DEFAULT_AUTHOR: BlogPost["author"] = {
  name: "Dr. Bimisa Augustin",
  credentials: "DNP, FNP-C, PMHNP-BC",
  role: "Doctor of Nursing Practice · Family & Psychiatric NP",
  image: "/images/providers/dr-bimisa-augustin.jpg",
};

function wordCount(post: BlogPostData): number {
  const text = [post.intro, ...post.sections.flatMap((s) => [s.heading, ...s.body])].join(" ");
  return text.split(/\s+/).filter(Boolean).length;
}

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
  if (/(hormone|menopause|perimenopause|hot flash|estradiol|progesterone)/.test(t)) {
    return { category: "Hormone Therapy", href: "/hormone-therapy/" };
  }
  if (/(women|female|gynecolog)/.test(t)) {
    return { category: "Women's Health", href: "/women/" };
  }
  return { category: "Insights", href: "/blog/" };
}

function rankedToBlocks(post: BlogPostData): BlogBlock[] {
  const blocks: BlogBlock[] = [];
  if (post.intro.trim()) blocks.push({ type: "p", text: post.intro.trim() });

  for (const section of post.sections) {
    const heading = section.heading.trim();
    const headingIsTitle =
      heading.replace(/\s+/g, " ").toLowerCase() === post.title.replace(/\s+/g, " ").toLowerCase();
    if (heading && !headingIsTitle) {
      blocks.push({ type: "h2", text: heading });
    }
    for (const para of section.body) {
      const text = para.trim();
      if (text.length > 1) blocks.push({ type: "p", text });
    }
  }

  const filled = blocks.length ? blocks : [{ type: "p" as const, text: post.metaDescription || post.title }];
  return normalizeBulletBlocks(filled);
}

export function rankedDataToBlogPost(post: BlogPostData): BlogPost {
  const { category, href } = inferCategory(post.title);
  const minutes = Math.max(3, Math.round(wordCount(post) / 200));

  return {
    slug: post.slug,
    title: post.title,
    excerpt: post.metaDescription || post.intro,
    category,
    categoryHref: href,
    readMinutes: minutes,
    publishedAt: post.publishDate.slice(0, 10),
    author: DEFAULT_AUTHOR,
    coverImage: post.coverImage,
    tags: [category],
    relatedServiceHref: post.cta.href,
    relatedServiceLabel: post.cta.label,
    content: rankedToBlocks(post),
  };
}

export function absoluteAssetUrl(src: string): string {
  if (/^https?:\/\//i.test(src)) return src;
  const origin = SITE_URL.replace(/\/$/, "");
  return `${origin}${src.startsWith("/") ? src : `/${src}`}`;
}

function byNewest(a: BlogPost, b: BlogPost): number {
  return b.publishedAt.localeCompare(a.publishedAt) || a.slug.localeCompare(b.slug);
}

/** Local, Ranked, and CMS posts that are allowed on the public site today. */
async function collectLiveBlogPosts(strict: boolean): Promise<{
  posts: BlogPost[];
  originOf: (post: BlogPost) => BlogPostOrigin;
}> {
  const merged = await getPublishedBlogPosts();
  const localBySlug = new Map(BLOG_POSTS.map((post) => [post.slug, post]));
  const origins = new Map<BlogPost, BlogPostOrigin>();
  const track = (post: BlogPost, origin: BlogPostOrigin) => {
    origins.set(post, origin);
    return post;
  };

  const designed = merged.map((data) => {
    const local = localBySlug.get(data.slug);
    if (local) {
      return track(
        {
          ...local,
          publishedAt: local.publishedAt.slice(0, 10),
          coverImage: local.coverImage,
        },
        "local",
      );
    }
    return track(rankedDataToBlogPost(data), "ranked");
  });

  const cmsPosts = (
    strict ? await queryPublishedCmsBlogPostsStrict() : await queryPublishedCmsBlogPosts()
  ).map((post) => track(post, "cms"));
  const posts = [...designed, ...cmsPosts].filter((post) => isPublishDateReached(post.publishedAt));

  return {
    posts,
    originOf: (post) => origins.get(post) ?? "ranked",
  };
}

function localFallbackPosts(): BlogPost[] {
  return BLOG_POSTS.filter((post) => isPublishDateReached(post.publishedAt)).sort(byNewest);
}

/** Throws when Ranked, Google Docs, or the CMS post list cannot be read. */
export async function getPublishedUiPostsStrict(): Promise<BlogPost[]> {
  const { posts, originOf } = await collectLiveBlogPosts(true);
  return dedupeBlogPosts(posts, originOf).sort(byNewest);
}

export async function getPublishedUiPosts(): Promise<BlogPost[]> {
  try {
    return await getPublishedUiPostsStrict();
  } catch (error) {
    console.error("[blog] published post list failed", error);
    const fallback = localFallbackPosts();
    if (isProductionBuild()) return fallback;
    return fallbackWithoutCaching(fallback);
  }
}

async function livePostBySlug(slug: string): Promise<BlogPost | undefined> {
  try {
    const { posts, originOf } = await collectLiveBlogPosts(true);
    const direct = posts.find((post) => post.slug === slug);
    if (direct) {
      return dedupeBlogPosts(posts, originOf).find((post) => post.slug === slug) ?? direct;
    }
    return undefined;
  } catch (error) {
    if (!isProductionBuild()) throw error;
    console.error("[blog] published post lookup failed during build", error);
    return localFallbackPosts().find((post) => post.slug === slug);
  }
}

export async function getPublishedUiPost(slug: string): Promise<BlogPost | undefined> {
  return (await livePostBySlug(slug)) ?? (await queryCmsBlogPostBySlug(slug)) ?? undefined;
}

/** Published post, or a CMS draft. Only the draft preview route calls this. */
export async function getUiPostForPreview(slug: string): Promise<BlogPost | undefined> {
  return (await livePostBySlug(slug)) ?? (await queryCmsDraftBlogPostBySlug(slug)) ?? undefined;
}

export async function getPublishedRelatedPosts(slug: string, count = 2): Promise<BlogPost[]> {
  const posts = await getPublishedUiPosts();
  const current = posts.find((post) => post.slug === slug) ?? (await getPublishedUiPost(slug));
  const currentTitle = current ? normalizeBlogTitle(current.title) : "";
  const fromLive = posts
    .filter((post) => {
      if (post.slug === slug) return false;
      if (currentTitle && normalizeBlogTitle(post.title) === currentTitle) return false;
      return true;
    })
    .slice(0, count);
  if (fromLive.length > 0) return fromLive;
  return getRelatedPosts(slug, count);
}
