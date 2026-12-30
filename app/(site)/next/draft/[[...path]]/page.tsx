import type { Metadata } from "next";
import { draftMode } from "next/headers";
import { redirect } from "next/navigation";

import { designedPageMetadata, renderDesignedPage } from "@/lib/cms/draft-preview";
import { LivePreviewListener } from "@/lib/cms/LivePreviewListener";
import { cmsDraftMetadata } from "@/lib/cms/metadata";
import { queryDraftRoutedContentByPath } from "@/lib/cms/query";
import { normalizeCmsPath, publicPathFromCms } from "@/lib/cms/url";
import { SITE_URL } from "@/lib/site";
import {
  absoluteAssetUrl,
  getPublishedRelatedPosts,
  getUiPostForPreview,
} from "@/lib/ranked/ui";

import { BlogPostView } from "../../../blog/[slug]/BlogPostView";

export const dynamic = "force-dynamic";

function publicPathWithDraftOff(publicPath: string): string {
  return `${publicPath}?cms_draft=off`;
}

function blogSlugFromPath(publicPath: string): string | null {
  const segments = normalizeCmsPath(publicPath).split("/").filter(Boolean);
  if (segments.length === 2 && segments[0] === "blog") return segments[1];
  return null;
}

async function previewMetadataForBlog(slug: string): Promise<Metadata> {
  const post = await getUiPostForPreview(slug);
  if (!post) return { robots: { index: false, follow: false } };

  const canonical = `${SITE_URL}/blog/${post.slug}/`;
  const image = absoluteAssetUrl(post.coverImage);

  return cmsDraftMetadata(`/blog/${post.slug}`, {
    title: post.title,
    description: post.excerpt,
    alternates: { canonical },
    openGraph: {
      title: post.title,
      description: post.excerpt,
      url: canonical,
      type: "article",
      siteName: "Central Texas Holistic Care",
      locale: "en_US",
      publishedTime: post.publishedAt,
      modifiedTime: post.updatedAt ?? post.publishedAt,
      authors: [post.author.name],
      images: [
        {
          url: image,
          width: 1200,
          height: 630,
          alt: post.title,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title: post.title,
      description: post.excerpt,
      images: [image],
    },
    robots: { index: false, follow: false },
  });
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ path?: string[] }>;
}): Promise<Metadata> {
  const { path = [] } = await params;
  const publicPath = publicPathFromCms(`/${path.join("/")}`);
  const draft = await draftMode();
  if (!draft.isEnabled) return { robots: { index: false, follow: false } };

  const blogSlug = blogSlugFromPath(publicPath);
  if (blogSlug) return previewMetadataForBlog(blogSlug);

  const fallback = (await designedPageMetadata(publicPath)) ?? {};
  const metadata = await cmsDraftMetadata(normalizeCmsPath(publicPath), fallback);
  return {
    ...metadata,
    robots: { index: false, follow: false },
  };
}

/**
 * Reached only through the proxy rewrite for requests carrying the draft-mode
 * cookie. Public pages never call draftMode(), so they stay cacheable.
 */
export default async function DraftPreviewPage({
  params,
}: {
  params: Promise<{ path?: string[] }>;
}) {
  const { path = [] } = await params;
  const publicPath = publicPathFromCms(`/${path.join("/")}`);

  const draft = await draftMode();
  if (!draft.isEnabled) redirect(publicPathWithDraftOff(publicPath));

  const blogSlug = blogSlugFromPath(publicPath);
  if (blogSlug) {
    const post = await getUiPostForPreview(blogSlug);
    if (!post) redirect(publicPathWithDraftOff(publicPath));
    const related = await getPublishedRelatedPosts(post.slug, 2);
    return (
      <>
        <LivePreviewListener />
        <BlogPostView post={post} related={related} />
      </>
    );
  }

  const designed = await renderDesignedPage(publicPath);
  if (designed) {
    return (
      <>
        <LivePreviewListener />
        {designed}
      </>
    );
  }

  const routed = await queryDraftRoutedContentByPath(publicPath);
  if (!routed) redirect(publicPathWithDraftOff(publicPath));

  redirect(publicPathWithDraftOff(publicPath));
}
