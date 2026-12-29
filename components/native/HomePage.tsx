import { Closing, Faq, HeroTool, Section, inline } from "@/components/Layout";
import {
  LedgerFlow,
  SectionFigure,
  SectionTable,
} from "@/components/native/SectionVisuals";
import { SiteFooter, SiteHeader } from "@/components/site/SiteChrome";
import { uiStringsFor } from "@/lib/ui-strings";
import StatementConverter from "./StatementConverter";
import type { Route, SiteConfig } from "@/lib/site-config";
import type { PageContent } from "@/lib/content";

type PageProps = { route: Route; content: PageContent; config: SiteConfig };
type SectionT = PageContent["sections"][number];

/**
 * A step's body split after its first sentence: the gist scans as one line
 * under the step's bold title, the rest sets smaller as the detail.
 */
function sentenceParts(body: string): [string, string?] {
  const match = body.match(/^([\s\S]*?[.!?])(\s+[\s\S]+)?$/);
  return match ? [match[1], match[2]?.trim()] : [body];
}
const stepGist = (body: string) => sentenceParts(body)[0];
const stepDetail = (body: string) => sentenceParts(body)[1];

function Body({ text }: { text: string }) {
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

type Block =
  | { kind: "duo"; main: SectionT; aside: SectionT }
  | { kind: "steps"; section: SectionT }
  | { kind: "rows"; section: SectionT }
  | { kind: "table"; section: SectionT }
  | { kind: "faq"; section: SectionT }
  | { kind: "prose"; section: SectionT };

/**
 * The page's sections in the array's order, each carried the way its shape
 * asks. A steps section takes the desk's main column and the prose section
 * after it becomes its sticky margin note; an items section renders as ruled
 * ledger rows; the last prose section, when the page has FAQ entries, carries
 * the questions under its own heading.
 */
function sectionBlocks(sections: SectionT[], hasFaq: boolean): Block[] {
  const blocks: Block[] = [];
  // A prose section with a table is its own exhibit, never the steps' margin
  // note, and never consumed as one.
  const isProse = (s: SectionT) => !s.steps?.length && !s.items?.length && !s.table;
  for (let i = 0; i < sections.length; i++) {
    const section = sections[i];
    if (section.steps?.length) {
      const next = sections[i + 1];
      const aside = next && isProse(next) ? next : undefined;
      if (aside) i++;
      blocks.push(
        aside
          ? { kind: "duo", main: section, aside }
          : { kind: "steps", section },
      );
    } else if (section.items?.length) {
      blocks.push({ kind: "rows", section });
    } else if (section.table?.rows.length) {
      blocks.push({ kind: "table", section });
    } else if (hasFaq && i === sections.length - 1) {
      blocks.push({ kind: "faq", section });
    } else {
      blocks.push({ kind: "prose", section });
    }
  }
  return blocks;
}

/**
 * The home page: the converter itself is the first screen (HeroTool renders the
 * one headline line and the tool). Below it the desk continues: how it works
 * as ruled ledger steps with the zero-storage note as a sticky margin note,
 * the export formats as ruled rows, the questions, and the closing action back
 * to the tool. Every word comes from content/home.json.
 */
export default function HomePage({ route, content, config }: PageProps) {
  const strings = uiStringsFor("en");
  const [primaryCta, secondaryCta] = content.ctas;
  const primaryLabel = primaryCta?.label ?? "Convert a statement";
  const blocks = sectionBlocks(content.sections, Boolean(content.faq?.length));
  return (
    <>
      <SiteHeader config={config} />
      <HeroTool id="tool" title={content.h1} intro={content.heroText}>
        <StatementConverter strings={strings} />
      </HeroTool>
      <main id="main">
        {blocks.map((block, index) => {
          if (block.kind === "duo" || block.kind === "steps") {
            const main = block.kind === "steps" ? block.section : block.main;
            const aside = block.kind === "duo" ? block.aside : undefined;
            return (
              <div
                className={aside ? "ss-container bsc-duo" : "ss-container"}
                key={main.id ?? index}
              >
                <Section id={main.id} title={main.title} level={2}>
                  <Body text={main.body} />
                  <ol className="bsc-ledger-steps">
                    {main.steps?.map((step, n) => (
                      <li key={step.title}>
                        <span className="bsc-step-no">{n + 1}</span>
                        <span className="bsc-step-body">
                          <strong>{step.title}</strong>
                          <span className="bsc-step-gist">{inline(stepGist(step.body))}</span>
                          {stepDetail(step.body) ? (
                            <span className="bsc-step-detail">{inline(stepDetail(step.body))}</span>
                          ) : null}
                        </span>
                      </li>
                    ))}
                  </ol>
                  <LedgerFlow
                    label="The conversion pipeline drawn in code: drop the PDF in, the rows are read locally, the balances are verified, then export to XLSX or CSV"
                    steps={["Drop the PDF in", "Rows read locally", "Balances verified", "XLSX / CSV out"]}
                  />
                </Section>
                {aside ? (
                  <div className="bsc-margin-note">
                    <Section id={aside.id} title={aside.title} level={2}>
                      {aside.image ? <SectionFigure image={aside.image} eager /> : null}
                      <Body text={aside.body} />
                    </Section>
                  </div>
                ) : null}
              </div>
            );
          }
          if (block.kind === "table") {
            const s = block.section;
            return (
              <Section key={s.id ?? index} id={s.id} title={s.title} level={2}>
                <Body text={s.body} />
                {s.table ? <SectionTable table={s.table} /> : null}
                {s.table?.note ? <p className="ss-smallprint">{s.table.note}</p> : null}
              </Section>
            );
          }
          const s = block.section;
          return (
            <Section key={s.id ?? index} id={s.id} title={s.title} level={2}>
              {s.image ? <SectionFigure image={s.image} /> : null}
              <Body text={s.body} />
              {s.id === "privacy" ? (
                <LedgerFlow
                  label="The no-upload path drawn in code: the statement stays in your browser tab, the balances are checked in the browser, nothing is sent or stored"
                  steps={["Stays in your tab", "Balances checked", "Nothing uploaded"]}
                />
              ) : null}
              {block.kind === "rows" && s.items?.length ? (
                <dl className="bsc-format-rows">
                  {s.items.map((item) => (
                    <div className="bsc-format-row" key={item.title}>
                      <dt>{item.title}</dt>
                      <dd>{inline(item.body)}</dd>
                    </div>
                  ))}
                </dl>
              ) : null}
              {block.kind === "faq" && content.faq?.length ? (
                <>
                  <Faq items={content.faq.map((entry) => ({ question: entry.question, answer: entry.answer }))} />
                  {route.lastModified ? (
                    <p className="ss-smallprint">
                      Last updated <time dateTime={route.lastModified}>{route.lastModified}</time>.
                    </p>
                  ) : null}
                </>
              ) : null}
            </Section>
          );
        })}
        <Closing
          id="convert"
          title={primaryLabel}
          line={secondaryCta ? `[${secondaryCta.label}](${secondaryCta.href})` : undefined}
          action={
            <a className="ss-primary" href="#tool">
              {primaryLabel}
            </a>
          }
        />
      </main>
      <SiteFooter config={config} />
    </>
  );
}
