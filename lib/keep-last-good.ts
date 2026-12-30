import { connection } from "next/server";

export function isProductionBuild(): boolean {
  return process.env.NEXT_PHASE === "phase-production-build";
}

/**
 * Serve fallback content for this request only. `connection()` keeps the
 * fallback render out of the ISR cache. During ISR regeneration that makes
 * regeneration fail, so Next keeps the last good page.
 *
 * `next build` skips `connection()` so an unreachable database still prerenders
 * the designed fallback. Those build-time fallbacks refresh on the route's
 * existing revalidate window, or sooner when a CMS hook revalidates the path.
 * Next.js does not allow a shorter revalidate on only the fallback render.
 */
export async function fallbackWithoutCaching<T>(fallback: T): Promise<T> {
  if (!isProductionBuild()) {
    await connection();
  }
  return fallback;
}
