import type { Metadata } from "next";
import { cmsMetadata } from "@/lib/cms/metadata";
import { notFound } from "next/navigation";

import { BlogPostView } from "./BlogPostView";
import { SITE_URL } from "@/lib/site";
import {
  absoluteAssetUrl,
  getPublishedRelatedPosts,
  getPublishedUiPost,
  getPublishedUiPosts,
} from "@/lib/ranked/ui";

export const revalidate = 3600;
export const dynamicParams = true;

type Params = { slug: string };

export async function generateStaticParams(): Promise<Params[]> {
  const posts = await getPublishedUiPosts().catch(() => []);
  return [...new Set(posts.map((post) => post.slug))].map((slug) => ({ slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<Params>;
}): Promise<Metadata> {
  const { slug } = await params;
  const post = await getPublishedUiPost(slug);
  if (!post) return {};

  const canonical = `${SITE_URL}/blog/${post.slug}/`;
  const image = absoluteAssetUrl(post.coverImage);

  return cmsMetadata(`/blog/${post.slug}`, {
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
    robots: { index: true, follow: true },
  });
}

export default async function BlogPostPage({
  params,
}: {
  params: Promise<Params>;
}) {
  const { slug } = await params;
  const post = await getPublishedUiPost(slug);
  if (!post) notFound();

  const related = await getPublishedRelatedPosts(post.slug, 2);

  return <BlogPostView post={post} related={related} />;
}
