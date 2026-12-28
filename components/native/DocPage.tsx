import { Section, Points, Faq, inline } from "@/components/Layout";
import { SiteHeader, SiteFooter } from "@/components/site/SiteChrome";
import type { PageContent, Route, SiteConfig } from "@/lib/content";

// A legal document page: the page's own header and footer, then the policy as
// one reading column — the h1 and its one-line scope, the dated smallprint,
// the policy sections in the order the copy freezes them, then any questions.
type PageProps = { route: Route; content: PageContent; config: SiteConfig };

function Paragraphs({ text }: { text: string }) {
  const chunks = String(text ?? "")
    .split(/\n\n+/)
    .map((chunk) => chunk.trim())
    .filter(Boolean);
  return (
    <>
      {chunks.map((chunk, index) => {
        const lines = chunk
          .split("\n")
          .map((line) => line.trim())
          .filter(Boolean);
        if (lines.length > 1 && lines.every((line) => line.startsWith("- "))) {
          return (
            <ul key={index}>
              {lines.map((line, i) => (
                <li key={i}>{inline(line.slice(2))}</li>
              ))}
            </ul>
          );
        }
        return <p key={index}>{inline(chunk)}</p>;
      })}
    </>
  );
}

export default function DocPage({ route, content, config }: PageProps) {
  const schema = (content.schema ?? {}) as { dateModified?: string };
  const modified = typeof schema.dateModified === "string" ? schema.dateModified : null;
  return (
    <>
      <SiteHeader config={config} />
      <main id="main">
        <Section id="doc-top" title={content.h1} level={1} lead={content.heroText} className="ss-doc-head">
          {modified ? (
            <p className="ss-smallprint">
              Last updated <time dateTime={modified}>{modified}</time>.
            </p>
          ) : null}
        </Section>
        {content.sections.map((section) => (
          <Section key={section.id} id={section.id} title={section.title} level={2}>
            <Paragraphs text={section.body} />
            {section.items?.length ? (
              <Points items={section.items.map((item) => ({ title: item.title, text: item.body }))} />
            ) : null}
          </Section>
        ))}
        {content.faq?.length ? (
          <Section id="doc-questions" title="Questions" level={2}>
            <Faq items={content.faq.map((item) => ({ question: item.question, answer: item.answer }))} />
          </Section>
        ) : null}
      </main>
      <SiteFooter config={config} />
    </>
  );
}
