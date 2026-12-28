import type { PageImage, PageTable } from "@/lib/content";

/**
 * Shared in-code visuals for the content pages: a section's frozen table and
 * figure render through one component each, so every page that carries a
 * worked example or a decorative band reads the same kit treatment. Tables
 * scroll inside the kit's .ss-scroll frame; the flow diagram is the
 * conversion pipeline drawn in code (the design direction's ruled-ledger
 * language, no pictures of product output).
 */
export function SectionTable({ table }: { table: PageTable }) {
  return (
    <div className="ss-scroll">
      <table className="data-table">
        {table.caption ? <caption>{table.caption}</caption> : null}
        <thead>
          <tr>
            {table.columns.map((column) => (
              <th key={column} scope="col">
                {column}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {table.rows.map((row) => (
            <tr key={row.cells.join("|")}>
              {row.cells.map((cell, index) =>
                index === 0 ? (
                  <th key={index} scope="row">
                    {cell}
                  </th>
                ) : (
                  <td key={index}>{cell}</td>
                ),
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function SectionFigure({ image, eager }: { image: PageImage; eager?: boolean }) {
  return (
    <figure className="bsc-motif-figure">
      <img
        src={image.src}
        alt={image.alt}
        width={1600}
        height={200}
        loading={eager ? "eager" : "lazy"}
      />
      {image.caption ? <figcaption>{image.caption}</figcaption> : null}
    </figure>
  );
}

export function CheckReport({ label }: { label: string }) {
  const lines: [string, string][] = [
    ["Printed opening balance", "$1,000.00"],
    ["Running sum of parsed rows", "$4,812.50"],
    ["Printed closing balance", "matches the running sum"],
  ];
  return (
    <figure className="bsc-check-report" role="img" aria-label={label}>
      {lines.map(([name, value]) => (
        <div key={name} className="bsc-check-line">
          <span>{name}</span>
          <strong>{value}</strong>
        </div>
      ))}
      <p className="bsc-check-result">Pass — the sum lands exactly on the printed closing balance.</p>
      <figcaption>
        An example of the report the balance check shows beside your table before export.
      </figcaption>
    </figure>
  );
}

export function LimitsFigure({ label }: { label: string }) {
  return (
    <figure className="bsc-limits" role="img" aria-label={label}>
      <div className="bsc-limit">
        <strong>Text-based statement</strong>
        <span>Table rows stored as characters, with clear columns — parsed row by row.</span>
      </div>
      <div className="bsc-limit bsc-limit-flag">
        <strong>Scanned or image-only statement</strong>
        <span>A picture of a page, with no characters to read — flagged, never exported.</span>
      </div>
    </figure>
  );
}

export function LedgerFlow({ steps, label }: { steps: string[]; label: string }) {
  const width = 560;
  const height = 96;
  const boxWidth = 120;
  const boxHeight = 42;
  const top = 18;
  const gap = (width - steps.length * boxWidth) / (steps.length - 1);
  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      role="img"
      aria-label={label}
      className="bsc-flow"
    >
      {steps.map((step, index) => {
        const x = index * (boxWidth + gap);
        return (
          <g key={step}>
            <rect
              x={x}
              y={top}
              width={boxWidth}
              height={boxHeight}
              rx={10}
              fill="var(--accent-soft)"
              stroke="var(--accent)"
              strokeWidth="1.5"
            />
            <text
              x={x + boxWidth / 2}
              y={top + boxHeight / 2 + 4.5}
              textAnchor="middle"
              fontSize="13"
              fill="var(--text)"
            >
              {step}
            </text>
            {index < steps.length - 1 ? (
              <path
                d={`M ${x + boxWidth + 4} ${top + boxHeight / 2} h ${gap - 14} m -6 -5 l 8 5 l -8 5`}
                stroke="var(--accent)"
                fill="none"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            ) : null}
          </g>
        );
      })}
    </svg>
  );
}
