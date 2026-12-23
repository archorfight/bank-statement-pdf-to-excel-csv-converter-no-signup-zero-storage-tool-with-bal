// This site's selling numbers, derived from the approved pricing contract
// (.shipsite/plan/pricing.md, contract monetization/1.3): free 2 pages/day;
// Plus $9/mo with a 14-day free trial (no card) as the entry offer and 120
// pages/mo; Pro $19/mo, 400 pages/mo; Pack 60 $9.99 one-time, 60 pages.
// The Worker serves the full tier list at /api/pay/plan; the paywall cards
// take the entry offer from here, and the pricing page renders TIERS.
import type { PaywallOffer } from "@/components/Paywall";

export const ENTRY_OFFER: PaywallOffer = {
  id: "plus-trial",
  tierId: "plus",
  button: "Try Plus free for 14 days",
  terms: "No card for the trial, then $9.00 a month. Cancel anytime.",
  href: "/api/pay/checkout?plan=plus",
};

/** The limit card's numbers: what free covers beside what the entry plan covers. */
export const FREE_LIMIT = { free: 2, paid: 120, unit: "pages" } as const;

/** The contract's tiers as the pricing page shows them. Ids match the
 * contract and /api/pay/plan: plus, plus-annual, pro, pro-annual, pack-60. */
export type Tier = {
  id: string;
  name: string;
  priceUsd: number;
  period: "month" | "once";
  annual?: { id: string; perMonthUsd: number; billedUsd: number };
};

export const TIERS: Tier[] = [
  { id: "free", name: "Free", priceUsd: 0, period: "month" },
  {
    id: "plus",
    name: "Plus",
    priceUsd: 9,
    period: "month",
    annual: { id: "plus-annual", perMonthUsd: 7.5, billedUsd: 90 },
  },
  {
    id: "pro",
    name: "Pro",
    priceUsd: 19,
    period: "month",
    annual: { id: "pro-annual", perMonthUsd: 15.83, billedUsd: 190 },
  },
  { id: "pack-60", name: "60-Page Pack", priceUsd: 9.99, period: "once" },
];
