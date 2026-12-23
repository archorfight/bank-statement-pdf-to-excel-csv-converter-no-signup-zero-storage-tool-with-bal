import { Brand, Footer, Header } from "@/components/Layout";
import { uiStringsFor } from "@/lib/ui-strings";
import type { SiteConfig } from "@/lib/site-config";

type ChromeProps = { config: SiteConfig; current?: string; skipHref?: string };

const strings = uiStringsFor("en");

/**
 * The site's chrome: header and footer every page renders. The header keeps the
 * brand on the left (the way home, so the tool), the short nav row with its
 * aria-current, and the menu drawer at the right end. The footer carries every
 * inner page in its groups plus the small print. The skip link is the first
 * focusable element of the page.
 */
export function SiteHeader({ config, current, skipHref = "#main" }: ChromeProps) {
  const siteName = (config as SiteConfig & { name?: string }).name ?? "Bank Statement Converter";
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
            aria-current={current !== undefined && current === item.href ? "page" : undefined}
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
