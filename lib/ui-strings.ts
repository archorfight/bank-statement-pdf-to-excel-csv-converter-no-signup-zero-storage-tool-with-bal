// Every word the site's own code writes for a visitor: the converter's
// labels, states and errors, the chrome's few words, and the contact and
// pricing controls. Pages pass uiStringsFor(language) to client tools as
// props; a client component never writes a visitor-facing literal and never
// imports lib/site-config.

const primary = {
  // chrome
  skipToContent: "Skip to content",
  menuLabel: "Menu",

  // converter — input
  toolLabel: "Bank statement converter",
  fileChoose: "Choose PDF",
  fileChange: "Replace PDF",
  dropHint: "Parsed on this device — the file never leaves your browser.",
  obLabel: "Opening balance",
  cbLabel: "Closing balance",
  obPlaceholder: "1250.00",
  cbPlaceholder: "2180.25",
  parseReady: "Verify balances",
  parseNotReady: "Add a statement PDF",
  parseWorking: "Reading the statement…",
  parseHint: "Choose your PDF above, then press Verify balances. The balances come pre-filled from the sample — type your statement's figures over them.",
  reset: "Start over",

  // converter — working & result
  idleHint: "Choose a PDF statement, then press Verify balances. Parsing runs in your browser; nothing is uploaded.",
  workingPage: "Reading page {page} of {total}…",
  rowsFound: "{count} transactions parsed from {name}",
  rowsFoundPages: "{pages} pages",
  noRowsTitle: "No transaction rows recognised",
  noRowsHint: "The PDF opened and its text was read, but no lines matched the date, description and amount shape a statement prints under its transaction table. A scanned paper statement has no text layer to read — try the text PDF from your bank's website, or tell us the bank through the contact page and we'll look at the layout.",
  autoDetected: "Read from the statement: opening {ob}, closing {cb}.",
  verifyHint: "Enter the opening and closing balances printed on the statement to run the balance check.",
  verifiedTitle: "Balances match",
  verifiedLine: "Opening {ob} + rows {sum} = closing {cb}.",
  failedTitle: "Balance check failed",
  failedLine: "The rows add to {implied} — {ob} opening + {sum} in rows — but the closing balance entered is {cb}: a difference of {diff}.",
  failedHint: "Fix the amounts in the table below, or correct the opening and closing balances, then export.",
  moreOptions: "More options",
  addRow: "Add a row",
  removeRow: "Remove row",
  dateHeader: "Date",
  descHeader: "Description",
  amountHeader: "Amount",
  balanceHeader: "Running balance",

  // converter — export
  exportCsv: "Export CSV",
  exportXlsx: "Export XLSX",
  exportQbo: "Export QBO",
  exportQboTag: "Plus",
  quotaNote: "Free pages today: {remaining} of {limit} left",
  quotaPlanNote: "{plan}: {remaining} of {limit} pages left",
  quotaFallback: "The page counter is unreachable right now, so this export was not counted against the free daily pages.",
  limitTitle: "Free covers {free} pages a day — this statement has {pages}",
  limitWorkaround: "Your export still covered the first {covered} pages; the rest is one Plus run away.",
  qboTitle: "QuickBooks export comes with Plus",
  qboB1: "QBO files QuickBooks imports straight away, built from these verified rows",
  qboB2: "120 pages a month, every export format, batches of up to 5 statements",
  qboB3: "The 14-day trial needs no card, and it can be cancelled anytime",
  qboWorkaround: "Your CSV and XLSX exports stay free — QBO is the one paid format.",
  resultTitle: "One month of statements, one run",
  resultB1: "Plus covers 120 pages a month — statements in, QBO out, no daily cap",
  resultB2: "Batches of up to 5 statements and QuickBooks-ready QBO files",
  resultB3: "Your first 14 days are free, and no card is needed to start",
  sellPending: "QuickBooks export unlocks with Plus once sign-in and checkout are connected. Your CSV and XLSX exports stay free meanwhile.",
  exportError: "The export failed before a file was written. Your rows are still here — try again.",
  retry: "Try again",

  // converter — file errors
  invalidType: "{name} is not a PDF. Choose a PDF statement from your bank.",
  tooBig: "That file is over {limit}. Statements are usually far smaller — check you picked the right file.",
  unreadable: "That file could not be read as a PDF.",
  unreadableHint: "The download may have been cut short. Save the statement again from your bank and try once more.",
  passwordHint: "This PDF is password-protected. Remove the password (printing to a new PDF works) and try again.",

  // contact form
  nameLabel: "Your name",
  emailLabel: "Your email",
  messageLabel: "Your message",
  messagePlaceholder: "The bank, the statement period, and what came out wrong…",
  sendLabel: "Send message",
  sendingLabel: "Sending…",
  sentLabel: "Message sent. A reply usually comes within two working days.",
  sendError: "The message did not reach us — your text is still here, try again.",
  sendRateLimited: "Too many messages from this address just now — try again later.",
  replyNote: "Your email address is used only to reply to you.",

  // pricing
  billingMonthly: "Monthly",
  billingAnnual: "Annual",
  saveBadge: "save 17%",
  comingSoon: "Checkout opens soon",
  bestValue: "Best value",
  pricePerMonth: "/mo",
  priceOnce: "once",
  priceFree: "$0",
  billedYearly: "billed {amount} yearly",
};

export type UiStringKey = keyof typeof primary;
export type UiStrings = Record<UiStringKey, string>;

const translations: Record<string, Partial<UiStrings>> = {};

export function uiStringsFor(language: string): UiStrings {
  const code = (language || "").trim().toLowerCase();
  const own = translations[code] ?? translations[code.split("-")[0]] ?? {};
  return { ...primary, ...own };
}

export function formatMessage(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (match, key: string) => (key in values ? String(values[key]) : match));
}

export function formatNumber(value: number, language: string, options?: Intl.NumberFormatOptions): string {
  return new Intl.NumberFormat(language || "en", options).format(value);
}

export function formatPrice(amount: number, currency: string, language: string): string {
  return new Intl.NumberFormat(language || "en", {
    style: "currency",
    currency,
    minimumFractionDigits: amount % 1 === 0 ? 0 : 2,
  }).format(amount);
}
