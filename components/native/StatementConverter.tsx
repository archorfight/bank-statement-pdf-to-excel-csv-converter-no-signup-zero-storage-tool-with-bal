"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { UiStrings } from "@/lib/ui-strings";
import { formatMessage } from "@/lib/ui-strings";
import { ENTRY_OFFER, FREE_LIMIT } from "@/lib/pricing";
import {
  buildCsv,
  buildQbo,
  buildXlsx,
  extractLines,
  fmtMoney,
  fmtSigned,
  money,
  parseStatementText,
  verifyBalances,
  type PdfTextItem,
  type TxRow,
} from "@/lib/statement";
import { loadPdfEngine } from "@/lib/pdf-engine";
import { LimitCard, OfferCard, type PaywallOffer } from "@/components/Paywall";
import { Dropzone, Field, Fields, PrimaryAction, ToolFrame } from "@/components/Layout";

type QuotaInfo = { remaining: number; limit: number; plan: string; signedIn: boolean };
type ConsumeResult = { covered: number; fallback: boolean };
type ConsumeData = {
  error?: string;
  covered_pages?: number;
  remaining?: number;
  daily_limit?: number;
  plan?: string;
};

const MAX_BYTES = 10 * 1024 * 1024;
const DEFAULT_OB = "";
const DEFAULT_CB = "";

function download(name: string, data: BlobPart, mime: string) {
  const blob = new Blob([data], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
}

async function sha256Hex(buffer: ArrayBuffer): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", buffer);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export default function StatementConverter({
  strings: s,
  offer = ENTRY_OFFER,
}: {
  strings: UiStrings;
  offer?: PaywallOffer;
}) {
  const [fileName, setFileName] = useState<string | null>(null);
  const [ob, setOb] = useState(DEFAULT_OB);
  const [cb, setCb] = useState(DEFAULT_CB);
  const [rows, setRows] = useState<TxRow[] | null>(null);
  const [pageCount, setPageCount] = useState(0);
  const [autoFilled, setAutoFilled] = useState<{ ob: string; cb: string } | null>(null);
  const [fallbackYear, setFallbackYear] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<{ page: number; total: number } | null>(null);
  const [err, setErr] = useState<{ code: string; message: string } | null>(null);
  const [quota, setQuota] = useState<QuotaInfo | null>(null);
  const [sellReady, setSellReady] = useState<boolean | null>(null);
  const [limitHit, setLimitHit] = useState<{ pages: number; covered: number } | null>(null);
  const [exportNote, setExportNote] = useState<string | null>(null);
  const [showQboCard, setShowQboCard] = useState(false);
  const [over, setOver] = useState(false);

  const bytesRef = useRef<ArrayBuffer | null>(null);
  const hashRef = useRef<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const resultRef = useRef<HTMLDivElement | null>(null);

  const obNum = ob.trim() === "" ? null : money(ob);
  const cbNum = cb.trim() === "" ? null : money(cb);
  const check = useMemo(
    () =>
      rows && rows.length > 0 && obNum !== null && Number.isFinite(obNum) && cbNum !== null && Number.isFinite(cbNum)
        ? verifyBalances(rows, obNum, cbNum)
        : null,
    [rows, obNum, cbNum],
  );

  const state = busy
    ? "working"
    : err
      ? "error"
      : rows === null
        ? "idle"
        : check === null
          ? "result"
          : check.ok
            ? "success"
            : "error";
  const errorReason = state === "error" ? (err?.code ?? (check && !check.ok ? "balance_mismatch" : undefined)) : undefined;

  // One paid choice at a time: a hit limit wins (it is the moment just met),
  // then the QBO ask, then the one result card on a fully covered free run.
  const paidCard: "limit" | "qbo" | "result" | null =
    sellReady !== true
      ? null
      : limitHit
        ? "limit"
        : showQboCard
          ? "qbo"
          : state === "success"
            ? "result"
            : null;

  useEffect(() => {
    let alive = true;
    fetch("/api/quota")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!alive || !d) return;
        const remaining =
          typeof d.anonymous_remaining_pages === "number"
            ? d.anonymous_remaining_pages
            : typeof d.account_remaining_pages === "number"
              ? d.account_remaining_pages
              : null;
        if (remaining !== null) {
          setQuota({
            remaining,
            limit: typeof d.daily_limit === "number" ? d.daily_limit : FREE_LIMIT.free,
            plan: typeof d.plan === "string" ? d.plan : "free",
            signedIn: Boolean(d.signed_in),
          });
        }
      })
      .catch(() => {});
    fetch("/api/pay/status")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!alive) return;
        setSellReady(Boolean(d && d.keysBound === true && (d.mode === "live" || d.mode === "test")));
      })
      .catch(() => {
        if (alive) setSellReady(false);
      });
    return () => {
      alive = false;
    };
  }, []);

  // Keep the result in view of the action when it renders below the fold.
  useEffect(() => {
    if (!rows || !resultRef.current) return;
    const rect = resultRef.current.getBoundingClientRect();
    if (rect.top > window.innerHeight - 80) {
      resultRef.current.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
  }, [rows]);

  const onPick = (file: File | null | undefined) => {
    if (!file) return;
    setErr(null);
    if (!/\.pdf$/i.test(file.name) && file.type !== "application/pdf") {
      setErr({ code: "invalid_type", message: formatMessage(s.invalidType, { name: file.name }) });
      return;
    }
    if (file.size > MAX_BYTES) {
      setErr({ code: "too_big", message: formatMessage(s.tooBig, { limit: "10 MB" }) });
      return;
    }
    file
      .arrayBuffer()
      .then((buffer) => {
        bytesRef.current = buffer;
        hashRef.current = null;
        setFileName(file.name);
        setRows(null);
        setPageCount(0);
        setAutoFilled(null);
        setLimitHit(null);
        setExportNote(null);
        setShowQboCard(false);
      })
      .catch(() => setErr({ code: "read_failed", message: s.unreadable }));
  };

  const runParse = useCallback(async () => {
    const bytes = bytesRef.current;
    if (!bytes || busy) return;
    setBusy(true);
    setErr(null);
    setRows(null);
    setAutoFilled(null);
    setLimitHit(null);
    setExportNote(null);
    setShowQboCard(false);
    try {
      const pdfjs = await loadPdfEngine();
      const params = {
        data: new Uint8Array(bytes.slice(0)),
        cMapUrl: "/pdfjs/cmaps/",
        cMapPacked: true,
        standardFontDataUrl: "/pdfjs/standard_fonts/",
        wasmUrl: "/pdfjs/wasm/",
      };
      const doc = await pdfjs.getDocument(params as Parameters<typeof pdfjs.getDocument>[0]).promise;
      const total = doc.numPages;
      setPageCount(total);
      const all: TxRow[] = [];
      const allLines: string[] = [];
      let nextId = 1;
      for (let p = 1; p <= total; p++) {
        setProgress({ page: p, total });
        const page = await doc.getPage(p);
        const textContent = await page.getTextContent();
        const lines = extractLines(textContent.items as unknown as PdfTextItem[]);
        allLines.push(...lines);
        const parsed = parseStatementText(lines.join("\n"), 1);
        for (const row of parsed.rows) all.push({ ...row, id: nextId++, page: p });
        page.cleanup();
      }
      await (doc as unknown as { destroy?: () => Promise<unknown> }).destroy?.();
      void doc.cleanup();
      const full = parseStatementText(allLines.join("\n"), total);
      setFallbackYear(full.yearDetected);
      const obStr = ob.trim() === "" && full.openingDetected !== null ? String(full.openingDetected) : null;
      const cbStr = cb.trim() === "" && full.closingDetected !== null ? String(full.closingDetected) : null;
      if (obStr !== null) setOb(obStr);
      if (cbStr !== null) setCb(cbStr);
      if (obStr !== null || cbStr !== null) {
        setAutoFilled({
          ob: fmtMoney(full.openingDetected ?? Number.NaN),
          cb: fmtMoney(full.closingDetected ?? Number.NaN),
        });
      }
      setRows(all);
    } catch (error: unknown) {
      const name = (error as { name?: string } | null)?.name ?? "";
      if (name === "PasswordException" || /password/i.test(String(error))) {
        setErr({ code: "password", message: s.passwordHint });
      } else {
        setErr({ code: "unreadable", message: s.unreadable });
      }
    } finally {
      setBusy(false);
      setProgress(null);
    }
  }, [busy, ob, cb, s]);

  const ensureHash = async (): Promise<string> => {
    if (hashRef.current) return hashRef.current;
    if (!bytesRef.current) return "no-file";
    hashRef.current = await sha256Hex(bytesRef.current);
    return hashRef.current;
  };

  const consume = async (pages: number): Promise<ConsumeResult> => {
    try {
      const res = await fetch("/api/quota/consume", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ file_hash: await ensureHash(), pages }),
      });
      const data = (await res.json().catch(() => null)) as ConsumeData | null;
      if (!res.ok || !data || data.error) return { covered: pages, fallback: true };
      const covered = typeof data.covered_pages === "number" ? data.covered_pages : pages;
      if (typeof data.remaining === "number") {
        const remaining = data.remaining;
        const dailyLimit = typeof data.daily_limit === "number" ? data.daily_limit : FREE_LIMIT.free;
        const plan = typeof data.plan === "string" ? data.plan : "free";
        setQuota((q) => ({
          remaining,
          limit: dailyLimit,
          plan,
          signedIn: q?.signedIn ?? false,
        }));
      }
      return { covered, fallback: false };
    } catch {
      return { covered: pages, fallback: true };
    }
  };

  const rowsFor = (covered: number, pages: number): TxRow[] => {
    if (!rows) return [];
    return covered < pages ? rows.filter((r) => (r.page ?? 1) <= covered) : rows;
  };

  const baseName = (fileName ?? "statement").replace(/\.pdf$/i, "");

  const doExport = async (kind: "csv" | "xlsx") => {
    if (!rows || !check?.ok || busy) return;
    try {
      const pages = Math.max(1, pageCount || 1);
      const q = await consume(pages);
      const outRows = rowsFor(q.covered, pages);
      if (!outRows.length) {
        setExportNote(s.exportError);
        return;
      }
      if (kind === "csv") {
        download(`${baseName}-transactions.csv`, buildCsv(outRows), "text/csv;charset=utf-8");
      } else {
        download(
          `${baseName}-transactions.xlsx`,
          buildXlsx(outRows) as BlobPart,
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        );
      }
      setLimitHit(q.covered < pages ? { pages, covered: q.covered } : null);
      setExportNote(q.fallback ? s.quotaFallback : null);
    } catch {
      setExportNote(s.exportError);
    }
  };

  const handleQbo = async () => {
    if (!rows || !check?.ok || busy) return;
    if (sellReady === false) {
      setShowQboCard(true);
      return;
    }
    let entitled = false;
    try {
      const res = await fetch("/api/pay/entitlements");
      if (res.ok) {
        const data = (await res.json()) as {
          signed_in?: boolean;
          plan?: string;
          features?: { qbo_export?: boolean };
        };
        entitled =
          data.features?.qbo_export === true ||
          Boolean(data.signed_in && typeof data.plan === "string" && data.plan !== "free" && data.plan !== "");
      }
    } catch {
      entitled = false;
    }
    if (entitled) {
      try {
        const pages = Math.max(1, pageCount || 1);
        const q = await consume(pages);
        const outRows = rowsFor(q.covered, pages);
        if (!outRows.length) {
          setExportNote(s.exportError);
          return;
        }
        download(`${baseName}-transactions.qbo`, buildQbo(outRows, fallbackYear), "application/vnd.intu.PFX");
        setLimitHit(q.covered < pages ? { pages, covered: q.covered } : null);
        setExportNote(q.fallback ? s.quotaFallback : null);
        return;
      } catch {
        setExportNote(s.exportError);
        return;
      }
    }
    setShowQboCard(true);
  };

  const updateRow = (id: number, patch: Partial<Pick<TxRow, "date" | "desc" | "amount">>) => {
    setRows((current) => (current ? current.map((r) => (r.id === id ? { ...r, ...patch } : r)) : current));
  };
  const addRow = () => {
    setRows((current) =>
      current
        ? [...current, { id: (current[current.length - 1]?.id ?? 0) + 1, date: "", desc: "", amount: 0, balance: null }]
        : current,
    );
  };
  const removeRow = (id: number) => {
    setRows((current) => (current ? current.filter((r) => r.id !== id) : current));
  };

  const reset = () => {
    setFileName(null);
    setRows(null);
    setErr(null);
    setOb(DEFAULT_OB);
    setCb(DEFAULT_CB);
    setPageCount(0);
    setAutoFilled(null);
    setFallbackYear(null);
    setLimitHit(null);
    setExportNote(null);
    setShowQboCard(false);
    bytesRef.current = null;
    hashRef.current = null;
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const fileInput = (
    <input
      ref={fileInputRef}
      type="file"
      accept="application/pdf,.pdf"
      className="ss-file-input"
      data-tool-input="file"
      aria-label={s.fileChoose}
      onChange={(e) => onPick(e.target.files && e.target.files[0])}
    />
  );

  const inputPart = (
    <div className="bsc-input">
      <div
        className="bsc-drop-wrap"
        onDragOver={(e) => {
          e.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setOver(false);
          onPick(e.dataTransfer.files && e.dataTransfer.files[0]);
        }}
      >
        <Dropzone over={over} choose={fileName ? s.fileChange : s.fileChoose} file={fileInput}>
          <svg className="bsc-dash" aria-hidden="true" focusable="false">
            <rect />
          </svg>
          <p className={fileName ? "bsc-file-name" : "bsc-drop-title"}>
            {fileName ?? s.dropHint}
          </p>
        </Dropzone>
      </div>
      <Fields columns={2}>
        <Field label={s.obLabel} htmlFor="bsc-ob">
          <input
            id="bsc-ob"
            data-tool-input="ob"
            className="ss-input"
            inputMode="decimal"
            autoComplete="off"
            value={ob}
            placeholder={s.obPlaceholder}
            onChange={(e) => setOb(e.target.value)}
          />
        </Field>
        <Field label={s.cbLabel} htmlFor="bsc-cb">
          <input
            id="bsc-cb"
            data-tool-input="cb"
            className="ss-input"
            inputMode="decimal"
            autoComplete="off"
            value={cb}
            placeholder={s.cbPlaceholder}
            onChange={(e) => setCb(e.target.value)}
          />
        </Field>
      </Fields>
      <div className="capability-actions">
        <PrimaryAction
          className="primary"
          data-jtbd-action="verify-balances"
          aria-disabled={busy || !fileName ? true : undefined}
          hint={!fileName && !busy ? s.parseHint : undefined}
          onClick={() => {
            if (busy) return;
            if (!fileName) {
              fileInputRef.current?.click();
              return;
            }
            void runParse();
          }}
        >
          {busy ? s.parseWorking : fileName ? s.parseReady : s.parseNotReady}
        </PrimaryAction>
        <button type="button" className="ss-ghost" onClick={reset}>
          {s.reset}
        </button>
      </div>
    </div>
  );

  const outputPart = (
    <div ref={resultRef} data-tool-output="" data-state={rows ? undefined : "empty"}>
      {rows === null ? (
        err ? (
          <div className="ss-error" role="alert">
            <p>{err.message}</p>
            <p className="ss-hint">{s.unreadableHint}</p>
            <button type="button" className="ss-ghost" onClick={() => void runParse()}>
              {s.retry}
            </button>
          </div>
        ) : busy ? (
          <div role="progressbar" aria-valuemin={1} aria-valuemax={progress?.total ?? 1} aria-valuenow={progress?.page ?? 0}>
            <p className="ss-tool-empty">
              {progress && progress.total > 0
                ? formatMessage(s.workingPage, { page: progress.page, total: progress.total })
                : s.parseWorking}
            </p>
            <div className="bsc-bar" aria-hidden="true">
              <span
                style={{
                  transform: `scaleX(${progress && progress.total > 0 ? progress.page / progress.total : 0.04})`,
                }}
              />
            </div>
          </div>
        ) : (
          <p className="ss-tool-empty">{s.idleHint}</p>
        )
      ) : (
        <>
          <p className="bsc-summary">
            <strong>{formatMessage(s.rowsFound, { count: rows.length, name: fileName ?? "" })}</strong>
            {pageCount > 1 ? <span> · {formatMessage(s.rowsFoundPages, { pages: pageCount })}</span> : null}
          </p>
          {autoFilled ? (
            <p className="ss-hint">{formatMessage(s.autoDetected, { ob: autoFilled.ob, cb: autoFilled.cb })}</p>
          ) : null}
          {rows.length === 0 ? (
            <div className="ss-notice">
              <p>
                <strong>{s.noRowsTitle}</strong>
              </p>
              <p>{s.noRowsHint}</p>
            </div>
          ) : check === null ? (
            <p className="ss-hint">{s.verifyHint}</p>
          ) : check.ok ? (
            <p className="ss-balance-strip ss-reveal">
              <strong>{s.verifiedTitle}.</strong>{" "}
              {formatMessage(s.verifiedLine, {
                ob: fmtMoney(obNum ?? Number.NaN),
                sum: fmtSigned(check.sum),
                cb: fmtMoney(cbNum ?? Number.NaN),
              })}
            </p>
          ) : (
            <div className="ss-balance-strip warn" role="alert">
              <p>
                <strong>{s.failedTitle}.</strong>{" "}
                {formatMessage(s.failedLine, {
                  implied: fmtMoney((obNum ?? 0) + check.sum),
                  ob: fmtMoney(obNum ?? Number.NaN),
                  sum: fmtSigned(check.sum),
                  cb: fmtMoney(cbNum ?? Number.NaN),
                  diff: fmtSigned(check.diff),
                })}
              </p>
              <p className="ss-hint">{s.failedHint}</p>
            </div>
          )}
          {rows.length > 0 ? (
            <div className="ss-scroll bsc-table-scroll" tabIndex={0}>
              <table className="ss-ledger">
                <thead>
                  <tr>
                    <th scope="col">{s.dateHeader}</th>
                    <th scope="col">{s.descHeader}</th>
                    <th scope="col">{s.amountHeader}</th>
                    <th scope="col">{s.balanceHeader}</th>
                    <th scope="col">
                      <span className="ss-visually-hidden">{s.removeRow}</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => (
                    <tr key={row.id}>
                      <td>
                        <input
                          className="ss-input bsc-cell"
                          value={row.date}
                          aria-label={`${s.dateHeader} ${row.id}`}
                          onChange={(e) => updateRow(row.id, { date: e.target.value })}
                        />
                      </td>
                      <td>
                        <input
                          className="ss-input bsc-cell bsc-cell-desc"
                          value={row.desc}
                          aria-label={`${s.descHeader} ${row.id}`}
                          onChange={(e) => updateRow(row.id, { desc: e.target.value })}
                        />
                      </td>
                      <td>
                        <input
                          className="ss-input bsc-cell bsc-cell-amount"
                          inputMode="decimal"
                          value={Number.isFinite(row.amount) ? String(row.amount) : ""}
                          aria-label={`${s.amountHeader} ${row.id}`}
                          onChange={(e) => updateRow(row.id, { amount: money(e.target.value) })}
                        />
                      </td>
                      <td className="bsc-balance">{row.balance !== null ? fmtMoney(row.balance) : "—"}</td>
                      <td>
                        <button
                          type="button"
                          className="ss-ghost bsc-row-del"
                          aria-label={`${s.removeRow} ${row.id}`}
                          onClick={() => removeRow(row.id)}
                        >
                          ×
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null}
          {check?.ok ? (
            <>
              <div className="bsc-actions-row">
                <button type="button" className="ss-ghost" onClick={addRow}>
                  {s.addRow}
                </button>
                <div className="bsc-exports">
                  <button type="button" className="ss-secondary" onClick={() => void doExport("csv")}>
                    {s.exportCsv}
                  </button>
                  <button type="button" className="ss-secondary" onClick={() => void doExport("xlsx")}>
                    {s.exportXlsx}
                  </button>
                  <button type="button" className="ss-secondary" onClick={() => void handleQbo()}>
                    {s.exportQbo} <span className="bsc-tag">{s.exportQboTag}</span>
                  </button>
                </div>
              </div>
              {exportNote ? <p className="ss-hint ss-warn-text">{exportNote}</p> : null}
              {quota ? (
                <p className="ss-hint">
                  {quota.signedIn
                    ? formatMessage(s.quotaPlanNote, { plan: quota.plan, remaining: quota.remaining, limit: quota.limit })
                    : formatMessage(s.quotaNote, { remaining: quota.remaining, limit: quota.limit })}
                </p>
              ) : null}
              {paidCard === "limit" && limitHit ? (
                <LimitCard
                  offer={offer}
                  title={formatMessage(s.limitTitle, { free: FREE_LIMIT.free, pages: limitHit.pages })}
                  limit={{ free: FREE_LIMIT.free, paid: FREE_LIMIT.paid, unit: FREE_LIMIT.unit }}
                  freeLabel="Free"
                  paidLabel="Plus"
                  workaround={formatMessage(s.limitWorkaround, { covered: limitHit.covered })}
                />
              ) : null}
              {paidCard === "qbo" ? (
                <OfferCard moment="export" offer={offer} title={s.qboTitle} bullets={[s.qboB1, s.qboB2, s.qboB3]} workaround={s.qboWorkaround} />
              ) : null}
              {paidCard === "result" ? (
                <OfferCard moment="result" offer={offer} title={s.resultTitle} bullets={[s.resultB1, s.resultB2, s.resultB3]} />
              ) : null}
              {limitHit && sellReady === false ? (
                <div className="ss-notice">
                  <p>
                    <strong>{formatMessage(s.limitTitle, { free: FREE_LIMIT.free, pages: limitHit.pages })}</strong>{" "}
                    {formatMessage(s.limitWorkaround, { covered: limitHit.covered })}
                  </p>
                </div>
              ) : null}
              {showQboCard && sellReady === false ? (
                <div className="ss-notice">
                  <p>{s.sellPending}</p>
                </div>
              ) : null}
            </>
          ) : null}
        </>
      )}
    </div>
  );

  return (
    <div
      className="bsc-root"
      data-capability="statement-converter"
      data-operation="tool-spec"
      data-state={state}
      data-error={errorReason}
    >
      <ToolFrame id="tool" label={s.toolLabel} input={inputPart} state={state} error={errorReason}>
        {outputPart}
      </ToolFrame>
    </div>
  );
}
