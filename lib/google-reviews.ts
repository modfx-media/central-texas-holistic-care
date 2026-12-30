import { cache } from "react";
import { unstable_cache } from "next/cache";

import { fallbackWithoutCaching } from "@/lib/keep-last-good";
import {
  fiveStarReviews,
  googleReviewsMeta,
  isFiveStarReview,
  type GoogleReview,
  type GoogleReviewsMeta,
} from "./reviews";

const REVIEWS_REVALIDATE_SECONDS = 60 * 60 * 24 * 3;
const PLACES_TIMEOUT_MS = 5000;
const PLACES_FIELD_MASK = "id,rating,userRatingCount,googleMapsUri,reviews";

export type GoogleReviewsPayload = {
  reviews: GoogleReview[];
  meta: GoogleReviewsMeta;
};

type PlacesReview = {
  rating?: number;
  relativePublishTimeDescription?: string;
  text?: { text?: string };
  originalText?: { text?: string };
  authorAttribution?: { displayName?: string };
};

type PlacesDetailsResponse = {
  rating?: number;
  userRatingCount?: number;
  googleMapsUri?: string;
  reviews?: PlacesReview[];
  error?: { message?: string; status?: string };
};

function placesApiKey(): string {
  return (
    process.env.GOOGLE_PLACES_API_KEY?.trim() ||
    process.env.GOOGLE_API_KEY?.trim() ||
    ""
  );
}

function fallbackPayload(): GoogleReviewsPayload {
  return {
    reviews: fiveStarReviews,
    meta: { ...googleReviewsMeta, fiveStarCount: fiveStarReviews.length },
  };
}

function reviewKey(review: GoogleReview): string {
  return `${review.name.trim().toLowerCase()}::${review.quote.trim().toLowerCase()}`;
}

function mergeFiveStarReviews(...lists: GoogleReview[][]): GoogleReview[] {
  const merged: GoogleReview[] = [];
  const seen = new Set<string>();

  for (const list of lists) {
    for (const review of list) {
      if (!isFiveStarReview(review)) continue;
      const key = reviewKey(review);
      if (seen.has(key)) continue;
      seen.add(key);
      merged.push(review);
    }
  }

  return merged;
}

type LegacyPlaceReview = {
  rating?: number;
  text?: string;
  author_name?: string;
  relative_time_description?: string;
};

type LegacyPlaceDetailsResponse = {
  status?: string;
  error_message?: string;
  result?: {
    reviews?: LegacyPlaceReview[];
  };
};

function cleanQuote(value: string): string {
  return value.trim().replace(/["\u201C\u201D]+$/g, "").trim();
}

function mapPlaceReview(review: PlacesReview): GoogleReview | null {
  const quote = cleanQuote(review.text?.text ?? review.originalText?.text ?? "");
  const name = review.authorAttribution?.displayName?.trim() ?? "";
  const rating = review.rating ?? 0;

  // Exact 5 only. Drop 4, 4.5, empty text, and nameless authors here.
  if (rating !== 5 || !quote || !name) return null;

  return {
    quote,
    name,
    rating: 5,
    relativeTime: review.relativePublishTimeDescription,
  };
}

function mapLegacyReview(review: LegacyPlaceReview): GoogleReview | null {
  const quote = cleanQuote(review.text ?? "");
  const name = review.author_name?.trim() ?? "";
  const rating = review.rating ?? 0;

  if (rating !== 5 || !quote || !name) return null;

  return {
    quote,
    name,
    rating: 5,
    relativeTime: review.relative_time_description,
  };
}

/**
 * Place Details (legacy) newest-first set. Combined with "most relevant"
 * this surfaces additional 5-star quotes Google omits from a single sort.
 * Throws on failure so a partial review set is not cached.
 */
async function fetchNewestFiveStarReviews(
  apiKey: string,
  placeId: string,
): Promise<GoogleReview[]> {
  const params = new URLSearchParams({
    place_id: placeId,
    fields: "reviews",
    reviews_sort: "newest",
    key: apiKey,
  });
  const response = await fetch(
    `https://maps.googleapis.com/maps/api/place/details/json?${params.toString()}`,
    {
      signal: AbortSignal.timeout(PLACES_TIMEOUT_MS),
      next: {
        revalidate: REVIEWS_REVALIDATE_SECONDS,
        tags: ["google-reviews"],
      },
    },
  );
  const data = (await response.json()) as LegacyPlaceDetailsResponse;

  if (!response.ok || data.status !== "OK") {
    throw new Error(
      data.error_message ?? data.status ?? response.statusText ?? "Google Places newest reviews failed",
    );
  }

  return (data.result?.reviews ?? [])
    .map(mapLegacyReview)
    .filter((review): review is GoogleReview => review !== null);
}

/**
 * Live Places payload only. Throws on any failure so the static review count
 * is never written into the data cache.
 */
async function fetchLiveGoogleReviews(): Promise<GoogleReviewsPayload> {
  const apiKey = placesApiKey();
  const placeId =
    process.env.GOOGLE_PLACE_ID?.trim() || googleReviewsMeta.placeId;

  if (!apiKey || !placeId || placeId.startsWith("REPLACE_")) {
    throw new Error("Google Places credentials are not configured");
  }

  const response = await fetch(
    `https://places.googleapis.com/v1/places/${encodeURIComponent(placeId)}`,
    {
      headers: {
        "X-Goog-Api-Key": apiKey,
        "X-Goog-FieldMask": PLACES_FIELD_MASK,
      },
      signal: AbortSignal.timeout(PLACES_TIMEOUT_MS),
      next: {
        revalidate: REVIEWS_REVALIDATE_SECONDS,
        tags: ["google-reviews"],
      },
    },
  );

  const data = (await response.json()) as PlacesDetailsResponse;

  if (!response.ok || data.error) {
    throw new Error(
      data.error?.message ?? response.statusText ?? "Google Places request failed",
    );
  }

  if (typeof data.userRatingCount !== "number") {
    throw new Error("Google Places response did not include a review count");
  }

  const relevantReviews = (data.reviews ?? [])
    .map(mapPlaceReview)
    .filter((review): review is GoogleReview => review !== null);

  const newestReviews = await fetchNewestFiveStarReviews(apiKey, placeId);
  const liveReviews = mergeFiveStarReviews(
    relevantReviews,
    newestReviews,
    fiveStarReviews,
  );

  return {
    reviews: liveReviews.length > 0 ? liveReviews : fiveStarReviews,
    meta: {
      rating: data.rating ?? googleReviewsMeta.rating,
      reviewCount: data.userRatingCount,
      fiveStarCount: liveReviews.length > 0 ? liveReviews.length : fiveStarReviews.length,
      placeId,
      reviewsUrl: data.googleMapsUri ?? googleReviewsMeta.reviewsUrl,
    },
  };
}

const cachedLiveGoogleReviews = unstable_cache(
  fetchLiveGoogleReviews,
  ["google-reviews-live"],
  {
    revalidate: REVIEWS_REVALIDATE_SECONDS,
    tags: ["google-reviews"],
  },
);

/**
 * Public Google reviews. A failed Places read is not cached: the page falls
 * back for this request only, after connection(), so the last good count stays.
 */
export const getDisplayedGoogleReviews = cache(
  async (): Promise<GoogleReviewsPayload> => {
    try {
      return await cachedLiveGoogleReviews();
    } catch (error) {
      console.error("Google Places reviews fetch error:", error);
      return fallbackWithoutCaching(fallbackPayload());
    }
  },
);
