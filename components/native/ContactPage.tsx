import { Section, inline } from "@/components/Layout";
import { SiteFooter, SiteHeader } from "@/components/site/SiteChrome";
import { uiStringsFor } from "@/lib/ui-strings";
import ContactForm from "./ContactForm";
import type { Route, SiteConfig } from "@/lib/site-config";
import type { PageContent } from "@/lib/content";

type PageProps = { route: Route; content: PageContent; config: SiteConfig };

/**
 * Contact: the working form is the eye's first landing (the h1's own
 * section carries it), with what to include and the page's limits beside it
 * as the quiet aside. On a phone the form comes first and full-width.
 */
export default function ContactPage({ route, content, config }: PageProps) {
  const strings = uiStringsFor("en");
  return (
    <>
      <SiteHeader config={config} />
      <main id="main">
        <Section id="contact-top" title={content.h1} level={1} lead={content.heroText} className="ss-doc-head">
          <div className="bsc-contact-row">
            <ContactForm strings={strings} />
            <div className="bsc-contact-aside">
              {content.sections.map((section) => (
                <section key={section.id} id={section.id} className="bsc-guidance-group">
                  <h2>{section.title}</h2>
                  <p>{inline(section.body)}</p>
                  {section.items?.length ? (
                    <ul className="bsc-guidance">
                      {section.items.map((item) => (
                        <li key={item.title}>
                          <h3>{item.title}</h3>
                          <p>{inline(item.body)}</p>
                        </li>
                      ))}
                    </ul>
                  ) : null}
                </section>
              ))}
            </div>
          </div>
          {route.lastModified ? (
            <p className="ss-smallprint">
              Last updated <time dateTime={route.lastModified}>{route.lastModified}</time>.
            </p>
          ) : null}
        </Section>
      </main>
      <SiteFooter config={config} />
    </>
  );
}
