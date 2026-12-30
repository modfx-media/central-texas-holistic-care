const MICROSOFT_PRIVACY_STATEMENT =
  "https://privacy.microsoft.com/en-US/privacystatement";

/**
 * Standard Microsoft Clarity / Microsoft Advertising disclosure used on the
 * public privacy policy. Rendered from the coded page and, if CMS content
 * replaces that template, appended by CMSRoute.
 */
export default function MicrosoftClarityDisclosure({
  heading = true,
}: {
  heading?: boolean;
}) {
  return (
    <>
      {heading ? (
        <h3 className="font-heading text-lg font-semibold text-[#1a3a0a]">
          Microsoft Clarity
        </h3>
      ) : null}
      <p>
        We partner with Microsoft Clarity and Microsoft Advertising to capture
        how you use and interact with our website through behavioral metrics,
        heatmaps, and session replay to improve and market our products/services.
      </p>
      <p>
        Website usage data is captured using first- and third-party cookies and
        other tracking technologies to determine the popularity of
        products/services and online activity.
      </p>
      <p>
        We also use this information for site optimization, fraud/security
        purposes, and advertising.
      </p>
      <p>
        For more information about how Microsoft collects and uses your data,
        visit the Microsoft Privacy Statement at{" "}
        <a
          href={MICROSOFT_PRIVACY_STATEMENT}
          target="_blank"
          rel="noopener noreferrer"
          className="text-[#2D5016] underline-offset-4 hover:underline"
        >
          {MICROSOFT_PRIVACY_STATEMENT}
        </a>
        .
      </p>
    </>
  );
}

export function MicrosoftClarityDisclosureSection() {
  return (
    <section
      id="microsoft-clarity"
      aria-labelledby="microsoft-clarity-title"
      className="bg-[color:var(--color-cream-soft)] py-12 sm:py-16"
    >
      <div className="mx-auto max-w-3xl px-4 sm:px-6">
        <div className="rounded-3xl border border-[#1a3a0a]/10 bg-white p-7 text-[15px] leading-relaxed text-stone-700 sm:p-10 sm:text-base">
          <h2
            id="microsoft-clarity-title"
            className="font-heading text-xl font-semibold text-[#1a3a0a] sm:text-2xl"
          >
            Microsoft Clarity
          </h2>
          <div className="mt-4 space-y-4">
            <MicrosoftClarityDisclosure heading={false} />
          </div>
        </div>
      </div>
    </section>
  );
}
