import Script from "next/script";

import type { BlogPost } from "@/lib/blog-data";
import { blogMetaForPath } from "@/lib/blog-meta-defaults";
import { CMSRoute } from "@/lib/cms/CMSRoute";
import { SITE_URL } from "@/lib/site";

import BlogPostClient from "./BlogPostClient";
import { absoluteAssetUrl } from "@/lib/ranked/ui";

export function BlogPostView({
  post,
  related,
}: {
  post: BlogPost;
  related: BlogPost[];
}) {
  const canonical = `${SITE_URL}/blog/${post.slug}/`;
  const image = absoluteAssetUrl(post.coverImage);

  const curated = blogMetaForPath(`/blog/${post.slug}`);
  const articleSchema = {
    "@context": "https://schema.org",
    "@type": "BlogPosting",
    headline: post.title,
    description: curated?.description ?? post.excerpt,
    image,
    datePublished: post.publishedAt,
    dateModified: post.updatedAt ?? post.publishedAt,
    author: {
      "@type": "Person",
      name: post.author.name,
      jobTitle: post.author.role,
    },
    publisher: {
      "@type": "MedicalOrganization",
      name: "Central Texas Holistic Care",
      url: SITE_URL,
      logo: {
        "@type": "ImageObject",
        url: `${SITE_URL}/images/providers/dr-bimisa-augustin.jpg`,
      },
    },
    mainEntityOfPage: {
      "@type": "WebPage",
      "@id": canonical,
    },
    keywords: post.tags.join(", "),
    articleSection: post.category,
  };

  const breadcrumbSchema = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Home", item: `${SITE_URL}/` },
      { "@type": "ListItem", position: 2, name: "Blog", item: `${SITE_URL}/blog/` },
      { "@type": "ListItem", position: 3, name: post.title, item: canonical },
    ],
  };

  return (
    <>
      <Script
        id={`ld-article-${post.slug}`}
        type="application/ld+json"
        strategy="afterInteractive"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(articleSchema) }}
      />
      <Script
        id={`ld-article-breadcrumb-${post.slug}`}
        type="application/ld+json"
        strategy="afterInteractive"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbSchema) }}
      />
      <CMSRoute path={`/blog/${post.slug}`}>
        <BlogPostClient post={post} related={related} />
      </CMSRoute>
    </>
  );
}
