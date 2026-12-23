"use client";

import { usePathname } from "next/navigation";
import { Brand, Footer, Header } from "@/components/Layout";
import { uiStringsFor } from "@/lib/ui-strings";
import type { SiteConfig } from "@/lib/site-config";

type ChromeProps = { config: SiteConfig; currentPath?: string; skipHref?: string };

const strings = uiStringsFor("en");

/**
 * usePathname reports the path without a trailing slash; the nav and the
 * registered routes carry one. Normalise both sides so the comparison is
 * stable whichever way Next serves the page.
 */
const trimSlash = (path: string) => (path.length > 1 && path.endsWith("/") ? path.slice(0, -1) : path);

/**
 * The site's chrome: header and footer every page renders. The header keeps the
 * brand on the left (the way home, so the tool), the short nav row with its
 * aria-current, and the menu drawer at the right end. The footer carries every
 * inner page in its groups plus the small print. The skip link is the first
 * focusable element of the page. The active item comes from the router, so a
 * page never has to pass its own path; currentPath overrides it for the rare
 * page that renders the header outside the route.
 */
export function SiteHeader({ config, currentPath, skipHref = "#main" }: ChromeProps) {
  const pathname = usePathname();
  const siteName = (config as SiteConfig & { name?: string }).name ?? "Bank Statement Converter";
  const current = currentPath ?? (pathname ? trimSlash(pathname) : undefined);
  return (
    <>
      <a className="ss-skip" href={skipHref}>
        {strings.skipToContent}
      </a>
      <Header
        brand={<Brand name={siteName} logo={config.brandLogo} />}
        links={(config.nav ?? []).map((item) => (
          <a
            key={item.href}
            href={item.href}
            aria-current={current !== undefined && trimSlash(item.href) === current ? "page" : undefined}
          >
            {item.label}
          </a>
        ))}
        menuLabel={strings.menuLabel}
      />
    </>
  );
}

export function SiteFooter({ config }: { config: SiteConfig }) {
  return (
    <Footer smallprint={config.footerNote}>
      {(config.footerGroups ?? []).map((group) => (
        <div key={group.title} className="ss-footer-group">
          <h3 className="ss-footer-title">{group.title}</h3>
          <ul className="ss-footer-links">
            {group.links.map((link) => (
              <li key={link.href}>
                <a href={link.href}>{link.label}</a>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </Footer>
  );
}
