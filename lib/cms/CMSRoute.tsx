import type { ReactNode } from "react";

import { MicrosoftClarityDisclosureSection } from "@/components/legal/MicrosoftClarityDisclosure";

import { keepsDesignedLayout } from "./designed-layout";
import { queryRoutedContentByPath } from "./query";
import { RenderRoutedContent } from "./RenderRoutedContent";
import { normalizeCmsPath } from "./url";

export async function CMSRoute({
  path,
  children,
}: {
  path: string;
  children: ReactNode;
}) {
  const cmsPath = normalizeCmsPath(path);
  const routed = await queryRoutedContentByPath(cmsPath);

  if (!routed) return children;

  // Designed pages and blog posts use the coded template passed as children.
  // Publishing the CMS document must not swap that template for RenderRoutedContent.
  if (keepsDesignedLayout(routed.collection)) return children;

  return (
    <>
      <RenderRoutedContent doc={routed.doc} collection={routed.collection} />
      {cmsPath === "/privacy-policy" ? (
        <MicrosoftClarityDisclosureSection />
      ) : null}
    </>
  );
}
