import { Fragment, type ReactNode } from "react";

import { Cards, Faq, Section, inline } from "@/components/Layout";
import { CheckReport, LedgerFlow, LimitsFigure, SectionTable } from "@/components/native/SectionVisuals";
import { SiteFooter, SiteHeader } from "@/components/site/SiteChrome";
import type { Route, SiteConfig } from "@/lib/site-config";
import type { PageContent } from "@/lib/content";

type PageProps = { route: Route; content: PageContent; config: SiteConfig };
type Item = { title: string; body: string };

/**
 * Approved copy, rendered as written: paragraphs, its own bullet and numbered
 * lists, its **bold** runs; markdown links stay live through the kit's inline().
 */
function rich(text: string, afterFirst?: ReactNode): ReactNode {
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
    let rendered: ReactNode;
    if (lines.length > 1 && lines.every((line) => line.startsWith("- "))) {
      rendered = (
        <ul>
          {lines.map((line, i) => (
            <li key={i}>{runs(line.slice(2))}</li>
          ))}
        </ul>
      );
    } else if (lines.length > 1 && lines.every((line) => /^\d+\.\s/.test(line))) {
      // A numbered list is the steps it names, so it renders as the kit's split
      // card row — one card per step, its bold lead as the card heading — rather
      // than one long list block (see the /methodology/ prose-wall repair).
      rendered = (
        <Cards>
          {lines.map((line, i) => {
            const step = line.replace(/^\d+\.\s*/, "");
            const lead = step.match(/^\*\*([^*]+)\*\*\s*([\s\S]*)$/);
            return (
              <div key={i}>
                <h3>{lead ? lead[1] : `Step ${i + 1}`}</h3>
                {lead ? runs(lead[2].trim()) : runs(step)}
              </div>
            );
          })}
        </Cards>
      );
    } else {
      rendered = <p>{runs(chunk)}</p>;
    }
    return (
      <Fragment key={index}>
        {rendered}
        {index === 0 && afterFirst ? afterFirst : null}
      </Fragment>
    );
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
        {content.sections.map((section) => {
          // Each section's figure sits in the Section's own aside column, beside
          // the prose, so no section leaves the page's right half empty.
          // A 58px diagram drowns in the aside column beside 760px of prose;
          // the pipeline's flow spans the columns below its prose instead.
          const inFlow = section.id === "pipeline";
          const visual =
            section.id === "pipeline" ? (
              <LedgerFlow
                label="The conversion pipeline drawn in code: the PDF is dropped in, the rows are read locally in the browser, the balances are verified, then export"
                steps={["Drop the PDF in", "Rows read locally", "Balances verified", "XLSX / CSV out"]}
              />
            ) : section.id === "balance-check" ? (
              <CheckReport label="An example balance-check report: the running sum of the parsed rows, the printed opening and closing balances it was checked against, and a pass" />
            ) : section.id === "limits" ? (
              <LimitsFigure label="Where accuracy is guaranteed and where it is not: a text-based statement with characters and clear columns parses row by row; a scanned, image-only statement is flagged instead of exported" />
            ) : section.id === "verify-yourself" ? (
              <LedgerFlow
                label="The four self-verification steps drawn in order: match the printed balances, confirm the check passed, spot-check rows, then check the first and last rows"
                steps={["Match balances", "Confirm the pass", "Spot-check rows", "First & last rows"]}
              />
            ) : null;
          return (
            <Section key={section.id} id={section.id} title={section.title} level={2} aside={inFlow ? null : visual}>
              {rich(section.body ?? "")}
              {inFlow ? visual : null}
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
          );
        })}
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
