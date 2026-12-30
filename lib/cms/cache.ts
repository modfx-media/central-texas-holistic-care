import { unstable_cache } from "next/cache";

export const CMS_TAG = "cms";
export const CMS_REVALIDATE_SECONDS = 3600;

/**
 * Public Payload reads. Errors thrown inside `fn` are not stored, so a DB outage
 * never caches a fallback; callers wrap the result in withCMS.
 */
export function cachedCmsRead<Args extends unknown[], Result>(
  keyPart: string,
  fn: (...args: Args) => Promise<Result>,
  tags: string[] = [],
) {
  return unstable_cache(fn, [keyPart], {
    tags: [CMS_TAG, ...tags],
    revalidate: CMS_REVALIDATE_SECONDS,
  });
}
