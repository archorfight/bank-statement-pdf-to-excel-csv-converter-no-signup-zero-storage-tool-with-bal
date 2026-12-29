import type { ReactNode } from "react";

import { Cards, Faq, Section, inline } from "@/components/Layout";
import { SectionTable } from "@/components/native/SectionVisuals";
import { SiteFooter, SiteHeader } from "@/components/site/SiteChrome";
import type { Route, SiteConfig } from "@/lib/site-config";
import type { PageContent } from "@/lib/content";

type PageProps = { route: Route; content: PageContent; config: SiteConfig };
type Item = { title: string; body: string };

/**
 * Approved copy, rendered as written: paragraphs, its own bullet and numbered
 * lists, its **bold** runs; markdown links stay live through the kit's inline().
 */
function rich(text: string): ReactNode {
  const runs = (chunk: string): ReactNode =>
    chunk
      .split(/(\*\*[^*]+\*\*)/g)
      .map((part, index) =>
        part.startsWith("**") && part.endsWith("**") && part.length > 4 ? (
          <strong key={index}>{part.slice(2, -2)}</strong>
        ) : (
          inline(part)
        ),
      );
  const chunks = String(text ?? "")
    .split(/\n{2,}/)
    .map((chunk) => chunk.trim())
    .filter(Boolean);
  return chunks.map((chunk, index) => {
    const lines = chunk.split("\n").map((line) => line.trim()).filter(Boolean);
    if (lines.length > 1 && lines.every((line) => line.startsWith("- "))) {
      return (
        <ul key={index}>
          {lines.map((line, i) => (
            <li key={i}>{runs(line.slice(2))}</li>
          ))}
        </ul>
      );
    }
    if (lines.length > 1 && lines.every((line) => /^\d+\.\s/.test(line))) {
      return (
        <ol key={index}>
          {lines.map((line, i) => (
            <li key={i}>{runs(line.replace(/^\d+\.\s*/, ""))}</li>
          ))}
        </ol>
      );
    }
    return <p key={index}>{runs(chunk)}</p>;
  });
}

/**
 * The how-to guide: three steps from a PDF statement to a balance-checked
 * Excel table, with the worked statement as a three-card gallery. Copy renders
 * as content/how-to-convert-pdf-bank-statement.json freezes it; a guide hands
 * the reader to the tool (its CTA) rather than embedding it again.
 */
export default function HowToConvertPdfBankStatementPage({ route, content, config }: PageProps) {
  const cta = content.ctas?.find((item) => item.primary) ?? content.ctas?.[0];
  return (
    <>
      <SiteHeader config={config} />
      <main id="main">
        <Section
          id="pdf-to-excel-top"
          title={content.h1}
          level={1}
          lead={content.heroText}
          className="ss-doc-head"
        >
          {route.lastModified ? (
            <p className="ss-smallprint">
              Last updated <time dateTime={route.lastModified}>{route.lastModified}</time>.
            </p>
          ) : null}
          {cta ? (
            <p>
              <a className="ss-primary" href={cta.href}>
                {cta.label}
              </a>
            </p>
          ) : null}
        </Section>
        {content.sections.map((section) => (
          <Section
            key={section.id}
            id={section.id}
            title={section.title}
            level={2}
          >
            {rich(section.body ?? "")}
            {/* A table only 230-390px tall leaves its aside column 800px empty
                beside the prose; it spans the columns below the prose instead. */}
            {section.table ? <SectionTable table={section.table} /> : null}
            {section.items?.length ? (
              <Cards>
                {(section.items as Item[]).map((item) => (
                  <div key={item.title}>
                    <h3>{item.title}</h3>
                    {rich(item.body ?? "")}
                  </div>
                ))}
              </Cards>
            ) : null}
          </Section>
        ))}
        {content.faq?.length ? (
          <Section id="pdf-to-excel-questions" title="Questions" level={2}>
            <Faq items={content.faq.map((item) => ({ question: item.question, answer: item.answer }))} />
          </Section>
        ) : null}
      </main>
      <SiteFooter config={config} />
    </>
  );
}
