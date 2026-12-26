import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Accessibility",
  description:
    "MercatoList's commitment to making its website and mobile apps usable by everyone, and how to report an accessibility problem.",
  alternates: { canonical: "https://mercatolist.com/accessibility" },
};

const LAST_UPDATED = "December 26, 2026";

export default function AccessibilityPage() {
  return (
    <div className="container mx-auto max-w-3xl px-4 py-12">
      <h1 className="font-heading text-3xl font-bold sm:text-4xl">Accessibility</h1>
      <p className="mt-2 text-sm text-muted-foreground">Last updated: {LAST_UPDATED}</p>

      <div className="prose prose-slate mt-8 max-w-none dark:prose-invert">
        <p>
          MercatoList wants everyone to be able to browse, list and inquire about businesses
          for sale in New York City, including people who use screen readers, keyboard
          navigation, larger text, voice control or other assistive technology.
        </p>

        <h2>Our goal</h2>
        <p>
          We are working toward the Web Content Accessibility Guidelines (WCAG) 2.1, Level AA,
          for mercatolist.com and the MercatoList mobile apps. This is ongoing work: we review
          the site and apps, fix what we find, and consider accessibility when we build new
          features.
        </p>

        <h2>What we have in place</h2>
        <ul>
          <li>Pages can be navigated by keyboard, with a &ldquo;skip to content&rdquo; link.</li>
          <li>Form fields, buttons and icons carry names for screen readers.</li>
          <li>Photos and other meaningful images have text descriptions.</li>
          <li>Text can be enlarged with your browser or device settings.</li>
          <li>Map results are also available as a list.</li>
          <li>Animations are reduced when your device asks for reduced motion.</li>
        </ul>

        <h2>Known limitations</h2>
        <ul>
          <li>
            Some text and buttons in our accent color do not yet meet the contrast level we
            are aiming for.
          </li>
          <li>
            Interactive maps are provided by a third party and are not fully usable with a
            screen reader; the same listings are available in the list view.
          </li>
          <li>
            Photos and documents uploaded by sellers and advisors may not include
            descriptions.
          </li>
        </ul>

        <h2>Tell us about a problem</h2>
        <p>
          If something on MercatoList is hard to use, or you need information in a different
          format, email{" "}
          <a href="mailto:support@mercatolist.com">support@mercatolist.com</a> and tell us the
          page or screen and what went wrong. We read every report and aim to reply within
          five business days.
        </p>
      </div>
    </div>
  );
}
