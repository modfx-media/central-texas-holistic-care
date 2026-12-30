import { cachedCmsRead } from "./cache";
import { getCMS, isCMSConfigured } from "./payload";
import { withCMS } from "./safe";
import type {
  CmsFooter,
  CmsHeader,
  CmsRoutedDoc,
  CmsSeoDoc,
  CmsSiteSettings,
  RoutedContent,
} from "./types";
import { normalizeCmsPath } from "./url";

const cachedRoutedContent = cachedCmsRead(
  "routed-content",
  async (normalized: string): Promise<RoutedContent | null> => {
    const payload = await getCMS();
    const common = {
      draft: false,
      overrideAccess: false,
      limit: 1,
      depth: 2,
      where: {
        path: { equals: normalized },
        _status: { equals: "published" },
      },
    } as const;

    const pages = await payload.find({ collection: "pages", ...common });
    const page = pages.docs[0] as CmsRoutedDoc | undefined;
    if (page) return { collection: "pages", doc: page };

    const posts = await payload.find({ collection: "posts", ...common });
    const post = posts.docs[0] as CmsRoutedDoc | undefined;
    if (post) return { collection: "posts", doc: post };

    return null;
  },
  ["cms:pages", "cms:posts"],
);

export async function queryRoutedContentByPath(
  path: string,
): Promise<RoutedContent | null> {
  if (!isCMSConfigured()) return null;
  const normalized = normalizeCmsPath(path);
  return withCMS(() => cachedRoutedContent(normalized), null);
}

/** Latest draft or published doc. Used only by the dynamic draft preview route. */
export async function queryDraftRoutedContentByPath(
  path: string,
): Promise<RoutedContent | null> {
  if (!isCMSConfigured()) return null;
  return withCMS(async () => {
    const payload = await getCMS();
    const normalized = normalizeCmsPath(path);
    const common = {
      draft: true,
      overrideAccess: true,
      limit: 1,
      depth: 2,
      where: {
        path: { equals: normalized },
      },
    } as const;

    const pages = await payload.find({ collection: "pages", ...common });
    const page = pages.docs[0] as CmsRoutedDoc | undefined;
    if (page) return { collection: "pages", doc: page };

    const posts = await payload.find({ collection: "posts", ...common });
    const post = posts.docs[0] as CmsRoutedDoc | undefined;
    if (post) return { collection: "posts", doc: post };

    return null;
  }, null);
}

const cachedHeader = cachedCmsRead(
  "header",
  async (): Promise<CmsHeader> => {
    const payload = await getCMS();
    return (await payload.findGlobal({ slug: "header", depth: 1 })) as CmsHeader;
  },
  ["cms:header"],
);

export async function queryHeader(): Promise<CmsHeader | null> {
  if (!isCMSConfigured()) return null;
  return withCMS(() => cachedHeader(), null);
}

const cachedFooter = cachedCmsRead(
  "footer",
  async (): Promise<CmsFooter> => {
    const payload = await getCMS();
    return (await payload.findGlobal({ slug: "footer", depth: 1 })) as CmsFooter;
  },
  ["cms:footer"],
);

export async function queryFooter(): Promise<CmsFooter | null> {
  if (!isCMSConfigured()) return null;
  return withCMS(() => cachedFooter(), null);
}

const cachedSiteSettings = cachedCmsRead(
  "site-settings",
  async (): Promise<CmsSiteSettings> => {
    const payload = await getCMS();
    return (await payload.findGlobal({
      slug: "site-settings",
      depth: 0,
    })) as CmsSiteSettings;
  },
  ["cms:site-settings"],
);

export async function querySiteSettings(): Promise<CmsSiteSettings | null> {
  if (!isCMSConfigured()) return null;
  return withCMS(() => cachedSiteSettings(), null);
}

const cachedPublishedSeoDocs = cachedCmsRead(
  "seo-docs",
  async (): Promise<CmsSeoDoc[]> => {
    const payload = await getCMS();
    const seoSelect = {
      path: true,
      noIndex: true,
      excludeFromSitemap: true,
      updatedAt: true,
      sourceUpdatedAt: true,
    } as const;
    const [pages, posts] = await Promise.all([
      payload.find({
        collection: "pages",
        draft: false,
        overrideAccess: false,
        limit: 10000,
        depth: 0,
        pagination: false,
        where: { _status: { equals: "published" } },
        select: seoSelect,
      }),
      payload.find({
        collection: "posts",
        draft: false,
        overrideAccess: false,
        limit: 10000,
        depth: 0,
        pagination: false,
        where: { _status: { equals: "published" } },
        select: seoSelect,
      }),
    ]);

    const docs: CmsSeoDoc[] = [];
    for (const doc of [...pages.docs, ...posts.docs]) {
      const path = typeof doc.path === "string" ? doc.path : null;
      if (!path) continue;
      docs.push({
        path: normalizeCmsPath(path),
        noIndex: Boolean(doc.noIndex),
        excludeFromSitemap: Boolean(doc.excludeFromSitemap),
        updatedAt: typeof doc.updatedAt === "string" ? doc.updatedAt : null,
        sourceUpdatedAt:
          typeof doc.sourceUpdatedAt === "string" ? doc.sourceUpdatedAt : null,
      });
    }
    return docs;
  },
  ["cms:pages", "cms:posts"],
);

/** Strict sitemap read. Throws when the CMS query fails so a bad sitemap is not cached. */
export async function queryPublishedSeoDocs(): Promise<CmsSeoDoc[]> {
  if (!isCMSConfigured()) return [];
  return cachedPublishedSeoDocs();
}
