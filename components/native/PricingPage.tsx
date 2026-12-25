import { Faq, Section, inline } from "@/components/Layout";
import { SiteFooter, SiteHeader } from "@/components/site/SiteChrome";
import { formatMessage, formatPrice, uiStringsFor } from "@/lib/ui-strings";
import { TIERS } from "@/lib/pricing";
import PlanCards, { type PlanCard, type PlanView } from "./PlanCards";
import type { Route, SiteConfig } from "@/lib/site-config";
import type { PageContent } from "@/lib/content";

type PageProps = { route: Route; content: PageContent; config: SiteConfig };
type PlanItem = { title: string; body: string };
type TableShape = { caption?: string; columns: string[]; rows: { cells: string[]; observedAt?: string }[]; lastCheckedAt?: string };

function itemKey(title: string): string {
  if (title.startsWith("Plus annual")) return "plus-annual";
  if (title.startsWith("Pro annual")) return "pro-annual";
  if (title.startsWith("Plus")) return "plus";
  if (title.startsWith("Pro")) return "pro";
  if (title.startsWith("60-Page")) return "pack-60";
  return "free";
}

/**
 * Pricing: the conventional scannable pricing page — headline and billing
 * toggle, the four tiers side by side with Plus marked as best value, the
 * comparison table, how payment works, and the billing FAQ. Prices come from
 * lib/pricing.ts (the contract), never hand-typed.
 */
export default function PricingPage({ route, content, config }: PageProps) {
  const strings = uiStringsFor("en");
  const plans = content.sections.find((section) => section.id === "plans");

  // The "last updated" marker comes from the comparison table's own check
  // dates (the same source PageRenderer's latestCheckedAt feeds dateModified
  // from), so the visible marker and the schema stay one date.
  const comparison = content.sections.find((section) => section.id === "comparison") as ((typeof content.sections)[number] & { table?: TableShape }) | undefined;
  const checkedDates: string[] = [];
  const addDate = (value: unknown): void => {
    if (typeof value === "string") {
      const match = value.match(/\d{4}-\d{2}-\d{2}/);
      if (match) checkedDates.push(match[0]);
    }
  };
  addDate(comparison?.table?.lastCheckedAt);
  for (const row of comparison?.table?.rows ?? []) addDate(row.observedAt);
  checkedDates.sort();
  const lastUpdated = checkedDates.at(-1) ?? null;

  const byKey = new Map<string, PlanItem>();
  for (const item of (plans?.items ?? []) as PlanItem[]) byKey.set(itemKey(item.title), item);

  const cards: PlanCard[] = [];
  for (const tier of TIERS) {
    const base = byKey.get(tier.id);
    if (!base) continue;
    const monthly: PlanView = {
      name: base.title,
      price: formatPrice(tier.priceUsd, "USD", "en"),
      per: tier.period === "month" ? strings.pricePerMonth : strings.priceOnce,
      body: <>{inline(base.body)}</>,
    };
    let annual: PlanView | undefined;
    if (tier.annual) {
      const annualItem = byKey.get(tier.annual.id);
      if (annualItem) {
        annual = {
          name: annualItem.title,
          price: formatPrice(tier.annual.perMonthUsd, "USD", "en"),
          per: strings.pricePerMonth,
          billed: formatMessage(strings.billedYearly, { amount: formatPrice(tier.annual.billedUsd, "USD", "en") }),
          body: <>{inline(annualItem.body)}</>,
        };
      }
    }
    cards.push({ key: tier.id, recommended: tier.id === "plus", paid: tier.id !== "free", monthly, annual });
  }

  return (
    <>
      <SiteHeader config={config} />
      <main id="main">
        <Section id="pricing-head" title={content.h1} level={1} lead={content.heroText} className="ss-doc-head">
          {lastUpdated ? (
            <p className="ss-smallprint">
              Last updated <time dateTime={lastUpdated}>{lastUpdated}</time>.
            </p>
          ) : null}
        </Section>
        {content.sections.map((section) => {
          if (section.id === "plans" && plans) {
            return (
              <Section key={section.id} id={plans.id} title={plans.title} level={2}>
                <PlanCards cards={cards} intro={inline(plans.body)} strings={strings} />
              </Section>
            );
          }
          if (section.id === "comparison") {
            const table = (section as unknown as { table?: TableShape }).table;
            return (
              <Section key={section.id} id={section.id} title={section.title} level={2}>
                <p>{inline(section.body)}</p>
                {table ? (
                  <>
                    <div className="ss-scroll">
                      <table className="bsc-table">
                        {table.caption ? <caption className="ss-visually-hidden">{table.caption}</caption> : null}
                        <thead>
                          <tr>
                            <th scope="col">
                              <span className="ss-visually-hidden">What changes</span>
                            </th>
                            {table.columns.map((column) => (
                              <th scope="col" key={column}>
                                {column}
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {table.rows.map((row) => (
                            <tr key={row.cells[0]}>
                              <th scope="row">{row.cells[0]}</th>
                              {row.cells.slice(1).map((cell, index) => (
                                <td key={index}>{cell}</td>
                              ))}

                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </>
                ) : null}
              </Section>
            );
          }
          if (section.id === "faq" && content.faq?.length) {
            return (
              <Section key={section.id} id={section.id} title={section.title} level={2}>
                <p>{inline(section.body)}</p>
                <Faq items={content.faq} />
              </Section>
            );
          }
          return (
            <Section key={section.id} id={section.id} title={section.title} level={2}>
              <p>{inline(section.body)}</p>
            </Section>
          );
        })}
      </main>
      <SiteFooter config={config} />
    </>
  );
}
