import type { Metadata } from "next";
import type { ReactNode } from "react";

import { normalizeCmsPath } from "./url";

type PageParams = Record<string, string>;
type PageModule = {
  default: (props: { params: Promise<never> }) => ReactNode | Promise<ReactNode>;
  generateMetadata?: (props: {
    params: Promise<never>;
  }) => Promise<Metadata> | Metadata;
};

const STATIC_PAGES: Record<string, () => Promise<PageModule>> = {
  "/": () => import("@/app/(site)/page"),
  "/about-us": () => import("@/app/(site)/about-us/page"),
  "/accessibility": () => import("@/app/(site)/accessibility/page"),
  "/areas-we-serve": () => import("@/app/(site)/areas-we-serve/page"),
  "/blog": () => import("@/app/(site)/blog/page"),
  "/contact": () => import("@/app/(site)/contact/page"),
  "/get-financed": () => import("@/app/(site)/get-financed/page"),
  "/hormone-therapy": () => import("@/app/(site)/hormone-therapy/page"),
  "/iv-nutrition": () => import("@/app/(site)/iv-nutrition/page"),
  "/iv-nutrition/cold-and-flu": () => import("@/app/(site)/iv-nutrition/cold-and-flu/page"),
  "/iv-nutrition/hangover": () => import("@/app/(site)/iv-nutrition/hangover/page"),
  "/iv-nutrition/immune-booster": () => import("@/app/(site)/iv-nutrition/immune-booster/page"),
  "/iv-nutrition/myers-cocktail": () => import("@/app/(site)/iv-nutrition/myers-cocktail/page"),
  "/iv-nutrition/workout-recovery": () =>
    import("@/app/(site)/iv-nutrition/workout-recovery/page"),
  "/men": () => import("@/app/(site)/men/page"),
  "/men/testosterone": () => import("@/app/(site)/men/testosterone/page"),
  "/men/wellness-exams": () => import("@/app/(site)/men/wellness-exams/page"),
  "/payment-plans": () => import("@/app/(site)/payment-plans/page"),
  "/privacy-policy": () => import("@/app/(site)/privacy-policy/page"),
  "/providers/bimisa-augustin": () => import("@/app/(site)/providers/bimisa-augustin/page"),
  "/providers/larissa-garth": () => import("@/app/(site)/providers/larissa-garth/page"),
  "/reviews": () => import("@/app/(site)/reviews/page"),
  "/sitemap": () => import("@/app/(site)/sitemap/page"),
  "/stem-cells": () => import("@/app/(site)/stem-cells/page"),
  "/terms-of-service": () => import("@/app/(site)/terms-of-service/page"),
  "/women": () => import("@/app/(site)/women/page"),
  "/women/gynecological-exams": () => import("@/app/(site)/women/gynecological-exams/page"),
  "/women/menopausal-disorders": () =>
    import("@/app/(site)/women/menopausal-disorders/page"),
  "/women/menstrual-disorders": () => import("@/app/(site)/women/menstrual-disorders/page"),
};

function designedRoute(
  path: string,
): { load: () => Promise<PageModule>; params: PageParams } | null {
  const cmsPath = normalizeCmsPath(path);
  const staticLoader = STATIC_PAGES[cmsPath];
  if (staticLoader) return { load: staticLoader, params: {} };

  const segments = cmsPath.split("/").filter(Boolean);
  if (segments[0] !== "areas-we-serve") return null;
  if (segments.length === 2) {
    return {
      load: () => import("@/app/(site)/areas-we-serve/[city]/page"),
      params: { city: segments[1] },
    };
  }
  if (segments.length === 3) {
    return {
      load: () => import("@/app/(site)/areas-we-serve/[city]/[service]/page"),
      params: { city: segments[1], service: segments[2] },
    };
  }
  if (segments.length === 4) {
    return {
      load: () => import("@/app/(site)/areas-we-serve/[city]/[service]/[treatment]/page"),
      params: {
        city: segments[1],
        service: segments[2],
        treatment: segments[3],
      },
    };
  }
  return null;
}

export async function designedPageMetadata(path: string): Promise<Metadata | null> {
  const route = designedRoute(path);
  if (!route) return null;
  const mod = await route.load();
  if (!mod.generateMetadata) return {};
  return mod.generateMetadata({
    params: Promise.resolve(route.params) as Promise<never>,
  });
}

export async function renderDesignedPage(path: string): Promise<ReactNode | null> {
  const route = designedRoute(path);
  if (!route) return null;
  const mod = await route.load();
  return mod.default({
    params: Promise.resolve(route.params) as Promise<never>,
  });
}
