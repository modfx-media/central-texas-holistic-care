/**
 * Keep-last-good cache behavior.
 *
 *   npx tsx --test lib/cms/keep-last-good.test.ts
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import { fallbackWithoutCaching, isProductionBuild } from "../keep-last-good";

test("cached CMS reads throw instead of returning a fallback", async () => {
  const { cachedCmsRead } = await import("./cache");
  const read = cachedCmsRead("keep-last-good-throw", async () => {
    throw new Error("database unreachable");
  });
  await assert.rejects(() => read(), /database unreachable/);
});

test("fallback path calls connection() outside next build", async () => {
  const previous = process.env.NEXT_PHASE;
  delete process.env.NEXT_PHASE;
  assert.equal(isProductionBuild(), false);
  await assert.rejects(() => fallbackWithoutCaching("fallback"));
  if (previous === undefined) delete process.env.NEXT_PHASE;
  else process.env.NEXT_PHASE = previous;
});

test("production build returns the fallback without connection()", async () => {
  const previous = process.env.NEXT_PHASE;
  process.env.NEXT_PHASE = "phase-production-build";
  assert.equal(await fallbackWithoutCaching("fallback"), "fallback");
  if (previous === undefined) delete process.env.NEXT_PHASE;
  else process.env.NEXT_PHASE = previous;
});

test("fallback helpers call connection through fallbackWithoutCaching", () => {
  const safe = readFileSync(new URL("./safe.ts", import.meta.url), "utf8");
  const reviews = readFileSync(new URL("../google-reviews.ts", import.meta.url), "utf8");
  const helper = readFileSync(new URL("../keep-last-good.ts", import.meta.url), "utf8");
  assert.match(safe, /fallbackWithoutCaching/);
  assert.match(reviews, /fallbackWithoutCaching/);
  assert.match(helper, /await connection\(\)/);
  assert.match(reviews, /throw new Error/);
  assert.match(reviews, /AbortSignal\.timeout\(PLACES_TIMEOUT_MS\)/);
});
