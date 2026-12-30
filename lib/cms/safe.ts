import { fallbackWithoutCaching } from "@/lib/keep-last-good";

export async function withCMS<T>(fn: () => Promise<T>, fallback: T): Promise<T> {
  try {
    return await fn();
  } catch (error) {
    console.error("[cms]", error);
    return fallbackWithoutCaching(fallback);
  }
}
