// Bank Statement Converter — pure parsing/export logic, no DOM, no React.
// Runs in the visitor's browser (the component feeds it pdf.js text items);
// the same functions run in checks/measure-*.mjs to re-derive answers.
// Nothing here touches the network: statements never leave the device.

import { zipSync, strToU8 } from "fflate";

export type TxRow = {
  id: number;
  date: string;
  desc: string;
  amount: number;
  balance: number | null;
  /** The 1-based PDF page the row was read from (set by the component). */
  page?: number;
};

export type ParsedStatement = {
  rows: TxRow[];
  openingDetected: number | null;
  closingDetected: number | null;
  yearDetected: string | null;
  pageCount: number;
  textSample: string;
};

export type BalanceCheck = {
  ok: boolean;
  ran: boolean;
  sum: number;
  expect: number;
  diff: number;
};

/** Minimal shape of a pdf.js text item the line builder needs. */
export type PdfTextItem = { str: string; transform: number[] };

/** "$1,250.00", "(150.00)", "+930.25", "2,180.25" → number. NaN when not money. */
export function money(value: string): number {
  const cleaned = value.replace(/[$\s,]/g, "").replace(/^\((.*)\)$/, "-$1").replace(/[+]/g, "");
  if (!/^-?\d*\.?\d+$/.test(cleaned)) return Number.NaN;
  return Number.parseFloat(cleaned);
}

/** 2180.25 → "2,180.25"; NaN/Infinity → "—". */
export function fmtMoney(value: number): string {
  if (!Number.isFinite(value)) return "—";
  return value.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

/** Signed money for sums and differences: "-150.00", "+930.25". */
export function fmtSigned(value: number): string {
  if (!Number.isFinite(value)) return "—";
  const abs = Math.abs(value);
  return `${value < 0 ? "-" : "+"}${abs.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

/**
 * Rebuild one string per visual line from pdf.js text items: group by the
 * item's y (transform[5]) with a small tolerance, order each line by x,
 * and join runs with single spaces.
 */
export function extractLines(items: readonly PdfTextItem[]): string[] {
  type Run = { x: number; y: number; str: string };
  const runs: Run[] = [];
  for (const item of items) {
    const str = typeof item.str === "string" ? item.str : "";
    if (!str) continue;
    runs.push({ x: item.transform?.[4] ?? 0, y: item.transform?.[5] ?? 0, str });
  }
  if (!runs.length) return [];
  const ys = runs.map((r) => r.y);
  const size = Math.max(...ys) - Math.min(...ys) || 1;
  const tol = Math.max(2, Math.min(6, size / 200));
  const sorted = [...runs].sort((a, b) => (b.y - a.y) || (a.x - b.x));
  const lines: string[] = [];
  let current: Run[] = [];
  let currentY = Number.NaN;
  const flush = () => {
    if (!current.length) return;
    current.sort((a, b) => a.x - b.x);
    let text = "";
    for (const run of current) {
      if (!text) { text = run.str; continue; }
      const prevEndsOpen = /\s$/.test(text);
      const startsSpaced = /^\s/.test(run.str);
      text += prevEndsOpen || startsSpaced ? "" : " ";
      text += run.str;
    }
    lines.push(text.replace(/\s+/g, " ").trim());
    current = [];
  };
  for (const run of sorted) {
    if (!Number.isNaN(currentY) && Math.abs(run.y - currentY) > tol) { flush(); }
    current.push(run);
    currentY = run.y;
  }
  flush();
  return lines;
}

const DATE_PREFIX = /^(\d{1,2}[/-]\d{1,2}(?:[-/.]\d{2,4})?|\d{1,2}[.]\d{1,2}[.]\d{2,4})\b\s*/;
const MONEY_TOKEN = /([+-]?)\$?\s?(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d{2}))?(?![\d,]*\d*[a-zA-Z/%])/g;

type MoneyMatch = { value: number; start: number; end: number };

function scanMoney(text: string): MoneyMatch[] {
  // Accountants write negatives as (150.00): normalise before scanning.
  const normalised = text.replace(/\(\s*([+-]?\$?\s?\d[\d,]*(?:\.\d{1,2})?)\s*\)/g, "(-$1)");
  const found: MoneyMatch[] = [];
  MONEY_TOKEN.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = MONEY_TOKEN.exec(normalised))) {
    const hasCents = m[3] !== undefined;
    const grouped = m[2].includes(",");
    // A bare integer without cents only counts as money when it is
    // thousands-grouped (1,030); avoids swallowing years and quantities.
    if (!hasCents && !grouped) continue;
    const value = money(`${m[1]}${m[2]}${hasCents ? `.${m[3]}` : ""}`);
    if (!Number.isNaN(value)) {
      found.push({ value, start: m.index, end: m.index + m[0].length });
    }
  }
  return found;
}

/** "05/12", "5/3/26", "05.12.2026" → { month, day, year? } or null. */
export function parseDate(token: string): { month: number; day: number; year?: number } | null {
  const m = /^(\d{1,2})[-/.](\d{1,2})(?:[-/.](\d{2,4}))?$/.exec(token);
  if (!m) return null;
  const month = Number(m[1]);
  const day = Number(m[2]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  let year: number | undefined;
  if (m[3]) {
    const raw = Number(m[3]);
    year = m[3].length <= 2 ? 2000 + raw : raw;
  }
  return { month, day, year };
}

/** Statement date → OFX DTPOSTED (yyyyMMdd), falling back to the statement year or today. */
export function ofxDate(date: string, fallbackYear: string | null, today: Date): string {
  const parsed = parseDate(date);
  const y = parsed?.year ?? Number(fallbackYear ?? today.getFullYear());
  const m = parsed?.month ?? today.getMonth() + 1;
  const d = parsed?.day ?? today.getDate();
  const pad = (n: number, w = 2) => String(n).padStart(w, "0");
  return `${pad(y, 4)}${pad(m)}${pad(d)}`;
}

function xmlEscape(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

/** Parse the extracted text of one statement into rows and detected balances. */
export function parseStatementText(text: string, pageCount: number): ParsedStatement {
  const lines = text.split("\n").map((l) => l.replace(/\s+/g, " ").trim()).filter(Boolean);
  const rows: TxRow[] = [];
  let openingDetected: number | null = null;
  let closingDetected: number | null = null;
  const yearMatch = /\b(20\d{2})\b/.exec(text);
  const yearDetected = yearMatch ? yearMatch[1] : null;

  for (const line of lines) {
    const openM = /(?:opening|beginning)\s*balance\b[^0-9\n-]{0,40}?([+-]?[(]?\$?\s?\d[\d,]*(?:\.\d{1,2})?[)]?)/i.exec(line);
    if (openM && openingDetected === null) {
      const v = money(openM[1]);
      if (!Number.isNaN(v)) openingDetected = v;
    }
    const closeM = /(?:closing|ending)\s*balance\b[^0-9\n-]{0,40}?([+-]?[(]?\$?\s?\d[\d,]*(?:\.\d{1,2})?[)]?)/i.exec(line);
    if (closeM && closingDetected === null) {
      const v = money(closeM[1]);
      if (!Number.isNaN(v)) closingDetected = v;
    }

    const dateM = DATE_PREFIX.exec(line);
    if (!dateM) continue;
    if (!parseDate(dateM[1])) continue;
    let rest = line.slice(dateM[0].length).replace(/\s*\b(CR|DR|DB)\b\.?\s*$/i, "");
    const tokens = scanMoney(rest);
    if (!tokens.length) continue;
    const last = tokens[tokens.length - 1];
    const prev = tokens.length >= 2 ? tokens[tokens.length - 2] : null;
    const amount = prev ? prev.value : last.value;
    const balance = prev ? last.value : null;
    const cutAt = prev ? prev.start : last.start;
    let desc = rest.slice(0, cutAt).replace(/[\s,;|·\-–]+$/g, "").replace(/\s{2,}/g, " ").trim();
    if (!desc) desc = "Transaction";
    rows.push({ id: rows.length + 1, date: dateM[1], desc, amount, balance });
  }

  return { rows, openingDetected, closingDetected, yearDetected, pageCount, textSample: text.slice(0, 4000) };
}

export function sumRows(rows: readonly TxRow[]): number {
  return rows.reduce((acc, r) => acc + (Number.isFinite(r.amount) ? r.amount : 0), 0);
}

/** opening + Σamount = closing within a cent (bankers' rounding tolerance). */
export function verifyBalances(rows: readonly TxRow[], opening: number, closing: number): BalanceCheck {
  const sum = sumRows(rows);
  const expect = closing - opening;
  const diff = sum - expect;
  return { ran: true, ok: Math.abs(diff) < 0.005, sum, expect, diff };
}

/** Rows → CSV (Date, Description, Amount). CRLF, quoted descriptions. */
export function buildCsv(rows: readonly TxRow[]): string {
  const esc = (s: string) => `"${s.replace(/"/g, '""')}"`;
  const head = "Date,Description,Amount";
  const body = rows.map((r) => `${esc(r.date)},${esc(r.desc)},${r.amount.toFixed(2)}`);
  return `${[head, ...body].join("\r\n")}\r\n`;
}

/** Rows → QuickBooks-importable OFX SGML (QBO). */
export function buildQbo(rows: readonly TxRow[], fallbackYear: string | null, today = new Date()): string {
  const dates = rows.map((r) => ofxDate(r.date, fallbackYear, today));
  const start = dates.length ? dates.reduce((a, b) => (a < b ? a : b)) : ofxDate("", fallbackYear, today);
  const end = dates.length ? dates.reduce((a, b) => (a > b ? a : b)) : ofxDate("", fallbackYear, today);
  const pad = (n: number, w = 2) => String(n).padStart(w, "0");
  const stamp = (d: string) => `${d}${pad(today.getHours())}${pad(today.getMinutes())}${pad(today.getSeconds())}`;
  const body = rows.map((r, i) => {
    const name = (r.desc || "Transaction").slice(0, 60).replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c] as string));
    return [
      "<STMTTRN>",
      `<TRNTYPE>${r.amount < 0 ? "DEBIT" : "CREDIT"}</TRNTYPE>`,
      `<DTPOSTED>${dates[i]}120000</DTPOSTED>`,
      `<TRNAMT>${r.amount.toFixed(2)}</TRNAMT>`,
      `<FITID>${i + 1}</FITID>`,
      `<NAME>${name}</NAME>`,
      "</STMTTRN>",
    ].join("\n");
  }).join("\n");
  return [
    "OFXHEADER:100",
    "DATA:OFXSGML",
    "VERSION:102",
    "SECURITY:NONE",
    "ENCODING:USASCII",
    "CHARSET:1252",
    "COMPRESSION:NONE",
    "OLDFILEUID:NONE",
    "NEWFILEUID:NONE",
    "",
    "<OFX>",
    "<BANKMSGSRSV1>",
    "<STMTTRNRS>",
    "<TRNUID>1</TRNUID>",
    "<STMTRS>",
    "<CURDEF>USD</CURDEF>",
    "<BANKACCTFROM>",
    "<BANKID>000000000</BANKID>",
    "<ACCTID>PDF-STATEMENT</ACCTID>",
    "<ACCTTYPE>CHECKING</ACCTTYPE>",
    "</BANKACCTFROM>",
    "<BANKTRANLIST>",
    `<DTSTART>${stamp(start)}</DTSTART>`,
    `<DTEND>${stamp(end)}</DTEND>`,
    body,
    "</BANKTRANLIST>",
    "</STMTRS>",
    "</STMTTRNRS>",
    "</BANKMSGSRSV1>",
    "</OFX>",
    "",
  ].join("\n");
}

const XLSX_ESC = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** Rows → a real Excel workbook (OpenXML), zipped with fflate, stored (no compression). */
export function buildXlsx(rows: readonly TxRow[]): Uint8Array {
  const col = (n: number) => String.fromCharCode(65 + n); // A, B, C, D
  const cellText = (r: number, c: number, text: string) =>
    `<c r="${col(c)}${r}" t="inlineStr" xml:space="preserve"><is><t>${XLSX_ESC(text)}</t></is></c>`;
  const cellNum = (r: number, c: number, value: number) =>
    `<c r="${col(c)}${r}"><v>${value.toFixed(2)}</v></c>`;
  const dataRows = rows.map((row, i) => {
    const r = i + 2;
    const cells = [cellText(r, 0, row.date), cellText(r, 1, row.desc), cellNum(r, 2, row.amount)];
    if (row.balance !== null && Number.isFinite(row.balance)) cells.push(cellNum(r, 3, row.balance));
    return `<row r="${r}">${cells.join("")}</row>`;
  }).join("");
  const headerCells = `<row r="1">${["Date", "Description", "Amount"].map((h, c) => cellText(1, c, h)).join("")}</row>`;
  const hasBalances = rows.some((r) => r.balance !== null);
  if (hasBalances) {
    // rewrite header with the 4th column when any row carries a running balance
    const headerCells4 = `<row r="1">${["Date", "Description", "Amount", "Running balance"].map((h, c) => cellText(1, c, h)).join("")}</row>`;
    const sheet = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${headerCells4}${dataRows}</sheetData></worksheet>`;
    return buildXlsxZip(sheet, "Transactions");
  }
  const sheet = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${headerCells}${dataRows}</sheetData></worksheet>`;
  return buildXlsxZip(sheet, "Transactions");
}

function buildXlsxZip(sheetXml: string, sheetName: string): Uint8Array {
  const files = {
    "[Content_Types].xml": strToU8(
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>`
    ),
    "_rels/.rels": strToU8(
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`
    ),
    "xl/workbook.xml": strToU8(
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="${XLSX_ESC(sheetName)}" sheetId="1" r:id="rId1"/></sheets></workbook>`
    ),
    "xl/_rels/workbook.xml.rels": strToU8(
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>`
    ),
    "xl/worksheets/sheet1.xml": strToU8(sheetXml),
  };
  return zipSync(files, { level: 0 });
}
