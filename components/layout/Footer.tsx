"use client";

import Link from "next/link";
import { useSession } from "next-auth/react";
import { Twitter, Linkedin, Instagram, Facebook } from "lucide-react";

const browseLinks = [
  { label: "All Businesses", href: "/listings" },
  { label: "Manhattan", href: "/boroughs/manhattan" },
  { label: "Brooklyn", href: "/boroughs/brooklyn" },
  { label: "Queens", href: "/boroughs/queens" },
  { label: "Bronx", href: "/boroughs/bronx" },
  { label: "Staten Island", href: "/boroughs/staten-island" },
];

const categoryLinks = [
  { label: "Restaurants", href: "/categories/restaurants" },
  { label: "Retail Stores", href: "/categories/retail-stores" },
  { label: "Cafes & Coffee Shops", href: "/categories/cafes-coffee-shops" },
  { label: "Bars & Nightclubs", href: "/categories/bars-nightclubs" },
  { label: "Salons & Barbershops", href: "/categories/salons-barbershops" },
  { label: "View All", href: "/listings" },
];

const resourceLinks = [
  { label: "Find an Advisor", href: "/advisors" },
  { label: "Blog", href: "/blog" },
  { label: "About", href: "/about" },
  { label: "Contact", href: "/contact" },
];

const sellerBrokerLinks = [
  { label: "List Your Business", href: "/my-listings/new" },
  { label: "Register as Advisor", href: "/register/advisor" },
];

const socialLinks = [
  { icon: Twitter, label: "Twitter", href: "#" },
  { icon: Linkedin, label: "LinkedIn", href: "#" },
  { icon: Instagram, label: "Instagram", href: "#" },
  { icon: Facebook, label: "Facebook", href: "#" },
];

function FooterLinkColumn({
  title,
  links,
}: {
  title: string;
  links: { label: string; href: string }[];
}) {
  return (
    <div>
      <h4 className="font-heading text-sm font-semibold uppercase tracking-wider text-primary-foreground/50 mb-4">
        {title}
      </h4>
      <ul className="space-y-2.5">
        {links.map((link) => (
          <li key={link.href + link.label}>
            <Link
              href={link.href}
              className="text-sm text-primary-foreground/70 hover:text-primary-foreground transition-colors"
            >
              {link.label}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function Footer() {
  const { data: session } = useSession();
  const isLoggedIn = !!session?.user;

  // FIX BUG I: Hide "Register as Advisor" and "List Your Business" auth-specific links when logged in
  const visibleSellerLinks = isLoggedIn
    ? sellerBrokerLinks.filter((l) => l.href !== "/register/advisor")
    : sellerBrokerLinks;

  return (
    <footer className="border-t bg-primary text-primary-foreground">
      <div className="container mx-auto px-4 py-14 lg:py-16">
        {/* Top section: brand + link columns */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-6 gap-10 lg:gap-8">
          {/* Brand column - takes 2 cols on lg */}
          <div className="lg:col-span-2 space-y-4">
            <Link href="/" className="inline-block">
              <h3 className="font-heading text-2xl font-bold tracking-tight">
                MercatoList
              </h3>
            </Link>
            <p className="text-sm text-primary-foreground/70 leading-relaxed max-w-xs">
              NYC&apos;s premier marketplace for buying and selling businesses
              across all five boroughs.
            </p>
            {/* Social icons */}
            <div className="flex items-center gap-3 pt-2">
              {socialLinks.map((social) => (
                <a
                  key={social.label}
                  href={social.href}
                  aria-label={social.label}
                  className="flex h-9 w-9 items-center justify-center rounded-full bg-primary-foreground/10 text-primary-foreground/70 transition-colors hover:bg-primary-foreground/20 hover:text-primary-foreground"
                >
                  <social.icon className="h-4 w-4" />
                </a>
              ))}
            </div>
          </div>

          {/* Browse */}
          <FooterLinkColumn title="Browse" links={browseLinks} />

          {/* Categories */}
          <FooterLinkColumn title="Categories" links={categoryLinks} />

          {/* Resources */}
          <FooterLinkColumn title="Resources" links={resourceLinks} />

          {/* For Sellers & Brokers */}
          <FooterLinkColumn
            title="For Sellers & Advisors"
            links={visibleSellerLinks}
          />
        </div>

        {/* Divider */}
        <div className="border-t border-primary-foreground/10 mt-12 pt-6">
          <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
            <div className="flex flex-col sm:flex-row items-center gap-4">
              <a
                href="https://apps.apple.com/us/app/mercatolist/id6834447929"
                className="inline-flex items-center gap-2 rounded-lg border border-primary-foreground/20 bg-black px-3 py-1.5 text-primary-foreground transition-colors hover:border-primary-foreground/40"
              >
                <svg viewBox="0 0 24 24" className="h-5 w-5 fill-current" aria-hidden="true">
                  <path d="M16.37 12.64c-.02-2.21 1.8-3.27 1.89-3.32-1.03-1.5-2.63-1.71-3.2-1.73-1.36-.14-2.66.8-3.35.8-.69 0-1.76-.78-2.89-.76-1.49.02-2.86.87-3.63 2.2-1.55 2.69-.4 6.67 1.11 8.85.74 1.07 1.62 2.27 2.77 2.22 1.11-.04 1.53-.72 2.88-.72 1.34 0 1.72.72 2.89.7 1.2-.02 1.96-1.08 2.69-2.16.85-1.24 1.2-2.44 1.22-2.5-.03-.01-2.34-.9-2.38-3.58zM14.17 6.15c.61-.74 1.02-1.77.91-2.8-.88.04-1.94.59-2.57 1.32-.56.65-1.06 1.7-.93 2.71.98.08 1.98-.5 2.59-1.23z" />
                </svg>
                <span className="text-left leading-none">
                  <span className="block text-[9px] uppercase tracking-wide text-primary-foreground/70">Download on the</span>
                  <span className="block text-sm font-semibold">App Store</span>
                </span>
              </a>
              <p className="text-sm text-primary-foreground/50">
                &copy; {new Date().getFullYear()} MercatoList. All rights
                reserved.
              </p>
            </div>
            <div className="flex items-center gap-6">
              <Link
                href="/privacy"
                className="text-xs text-primary-foreground/40 hover:text-primary-foreground/70 transition-colors"
              >
                Privacy Policy
              </Link>
              <Link
                href="/terms"
                className="text-xs text-primary-foreground/40 hover:text-primary-foreground/70 transition-colors"
              >
                Terms of Service
              </Link>
              <Link
                href="/accessibility"
                className="text-xs text-primary-foreground/40 hover:text-primary-foreground/70 transition-colors"
              >
                Accessibility
              </Link>
            </div>
          </div>
        </div>
      </div>
    </footer>
  );
}
