import type { ReactNode } from "react";

import { Faq, Points, Section, inline } from "@/components/Layout";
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
 * Methodology: the transparency guide behind the pricing page — what happens
 * to a statement between upload and export, how the balance check verifies the
 * parsed table, where accuracy is not guaranteed, and how to check a converted
 * file yourself. Copy renders as content/methodology.json freezes it.
 */
export default function MethodologyPage({ route, content, config }: PageProps) {
  const cta = content.ctas?.find((item) => item.primary) ?? content.ctas?.[0];
  return (
    <>
      <SiteHeader config={config} />
      <main id="main">
        <Section id="methodology-top" title={content.h1} level={1} lead={content.heroText} className="ss-doc-head">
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
          <Section key={section.id} id={section.id} title={section.title} level={2}>
            {rich(section.body ?? "")}
            {section.table ? <SectionTable table={section.table} /> : null}
            {section.items?.length ? (
              <Points items={(section.items as Item[]).map((item) => ({ title: item.title, text: rich(item.body ?? "") }))} />
            ) : null}
          </Section>
        ))}
        {content.faq?.length ? (
          <Section id="methodology-questions" title="Questions" level={2}>
            <Faq items={content.faq.map((item) => ({ question: item.question, answer: item.answer }))} />
          </Section>
        ) : null}
        <p className="ss-hint">
          Related:{" "}
          <a href="/how-to-convert-pdf-bank-statement/">
            How to convert a PDF bank statement to Excel
          </a>{" "}
          — the step-by-step walkthrough of the converter described on this page. Finished reading?{" "}
          <a href="/">Open the converter</a> — the whole conversion runs in your browser, and it
          prefills the balance check with the opening and closing figures it reads off your
          statement.
        </p>
      </main>
      <SiteFooter config={config} />
    </>
  );
}
