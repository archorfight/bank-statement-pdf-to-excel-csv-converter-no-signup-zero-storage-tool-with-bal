"use client";

import { useState } from "react";
import type { ReactNode } from "react";
import type { UiStrings } from "@/lib/ui-strings";

export type PlanView = { name: string; price: string; per: string; billed?: string; body: ReactNode };
export type PlanCard = { key: string; recommended?: boolean; paid: boolean; monthly: PlanView; annual?: PlanView };

/**
 * The pricing page's plan cards and the billing toggle that switches them.
 * Both views render into the HTML (the inactive one hidden), so the page
 * carries every tier in its markup and the toggle only switches which set
 * is visible. Payments are not connected on this free-first launch, so paid
 * cards carry the honest "checkout opens soon" line — no checkout control.
 */
export default function PlanCards({ cards, intro, strings }: { cards: PlanCard[]; intro: ReactNode; strings: UiStrings }) {
  const [billing, setBilling] = useState<"month" | "annual">("month");
  return (
    <div className="bsc-plans">
      <div className="bsc-billing-wrap">
        <div className="bsc-billing" role="group" aria-label={`${strings.billingMonthly} / ${strings.billingAnnual}`}>
          <button
            type="button"
            className={billing === "month" ? "is-on" : ""}
            aria-pressed={billing === "month"}
            onClick={() => setBilling("month")}
          >
            {strings.billingMonthly}
          </button>
          <button
            type="button"
            className={billing === "annual" ? "is-on" : ""}
            aria-pressed={billing === "annual"}
            onClick={() => setBilling("annual")}
          >
            {strings.billingAnnual}
            <span className="bsc-save">{strings.saveBadge}</span>
          </button>
        </div>
        {intro ? <p className="ss-hint bsc-plans-intro">{intro}</p> : null}
      </div>
      <div className="bsc-cards" data-billing={billing}>
        {cards.map((card) => (
          <article key={card.key} className={`bsc-card${card.recommended ? " bsc-recommended" : ""}`}>
            {card.recommended ? <span className="bsc-badge">{strings.bestValue}</span> : null}
            <div className="bsc-view" hidden={billing === "annual" && Boolean(card.annual)}>
              <h3>{card.monthly.name}</h3>
              <p className="bsc-price">
                <span className="bsc-price-num">{card.monthly.price}</span>
                {card.monthly.per ? <span className="bsc-price-per"> {card.monthly.per}</span> : null}
              </p>
              {card.monthly.billed ? <p className="bsc-billed">{card.monthly.billed}</p> : null}
              <div className="bsc-card-body">{card.monthly.body}</div>
              {card.paid ? <p className="bsc-soon">{strings.comingSoon}</p> : null}
            </div>
            {card.annual ? (
              <div className="bsc-view" hidden={billing !== "annual"}>
                <h3>{card.annual.name}</h3>
                <p className="bsc-price">
                  <span className="bsc-price-num">{card.annual.price}</span>
                  {card.annual.per ? <span className="bsc-price-per"> {card.annual.per}</span> : null}
                </p>
                {card.annual.billed ? <p className="bsc-billed">{card.annual.billed}</p> : null}
                <div className="bsc-card-body">{card.annual.body}</div>
                {card.paid ? <p className="bsc-soon">{strings.comingSoon}</p> : null}
              </div>
            ) : null}
          </article>
        ))}
      </div>
    </div>
  );
}
