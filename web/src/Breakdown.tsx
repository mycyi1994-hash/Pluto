import { useState } from "react";
import { ChartNoAxesColumn, Table2 } from "lucide-react";
import { fmt, type Market, type Band } from "./math";
import { labels, poolPrice } from "./sdk";
import { Coin, num } from "./Assets";
import { RangeScale } from "./RangeScale";
import { containsSpot, priceLabel, tokenShare, weightPct } from "./allocation";
import "./breakdown.css";

const spanText = (r: Band) => priceLabel(r.lo) + " – " + priceLabel(r.hi);
const weight = (n: bigint, total: bigint) =>
  n > 0 && weightPct(n, total) < 0.01
    ? "<0.01%"
    : num(weightPct(n, total), 2) + "%";
function Mix({ r, p }: { r: Band; p: number }) {
  const share = tokenShare(r.x, r.y, p);
  const empty = !r.x && !r.y;
  const dominant =
    empty || num(share, 1) === num(100 - share, 1)
      ? undefined
      : share > 50
        ? 0
        : 1;
  return (
    <div className="token-allocation">
      <div
        className="asset-ring"
        data-dominant={dominant}
        aria-hidden
        style={
          {
            "--allocation-share": share + "%",
            background: empty
              ? "#333530"
              : "conic-gradient(var(--lime) var(--allocation-share),var(--violet) 0)",
          } as React.CSSProperties
        }
      >
        <div>{dominant !== undefined && <Coin i={dominant} />}</div>
      </div>
      <dl>
        {[r.x, r.y].map((value, i) => (
          <div key={i}>
            <dt>
              <Coin i={i} />
              {labels[i]}{" "}
              <span>{empty ? "—" : num(i ? 100 - share : share, 1) + "%"}</span>
            </dt>
            <dd>{fmt(value)}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
type Details = {
  rows: Band[];
  m: Market;
  amount: bigint;
  input: number;
  single: boolean;
};
export function Breakdown({ rows, amount, input, m, single }: Details) {
  const [selected, select] = useState<number>();
  const [table, showTable] = useState(false);
  const funded = rows.filter((r) => r.amount > 0n).length;
  const spot = rows.find((r) => containsSpot(r, m.tick));
  const focus = rows.find((r) => r.index === selected) ?? spot ?? rows[0];
  const max = rows.reduce((a, b) => (a > b.amount ? a : b.amount), 0n);
  const hasPeak =
    max > 0n &&
    rows.some((r) => weight(r.amount, amount) !== weight(max, amount));
  const p = poolPrice(m);
  const token = labels[input];
  const focusType =
    focus === spot
      ? "At spot"
      : focus.hi <= m.tick
        ? "Below spot"
        : "Above spot";
  return (
    <div className="allocation">
      <div className="allocation-top row wrap">
        <div>
          <strong>
            {fmt(amount)} {token}
          </strong>
          <span>
            {single
              ? "Single range"
              : funded + (funded === 1 ? " funded range" : " funded ranges")}
          </span>
        </div>
        {!single && (
          <div className="seg" role="group" aria-label="Allocation display">
            <button aria-pressed={!table} onClick={() => showTable(false)}>
              <ChartNoAxesColumn size={16} />
              Allocation
            </button>
            <button aria-pressed={table} onClick={() => showTable(true)}>
              <Table2 size={16} />
              All amounts
            </button>
          </div>
        )}
      </div>
      {single ? (
        <div className="single-allocation">
          <RangeScale band={focus} tick={m.tick} spot={p} />
          <Mix r={focus} p={p} />
        </div>
      ) : table ? (
        <table className="amount-grid" aria-label="All range amounts">
          <caption>Prices in GNS · Budgets in {token}</caption>
          <thead>
            <tr>
              {[
                "Range",
                "Price range · GNS",
                "Weight",
                "Budget · " + token,
                ...labels,
              ].map((x) => (
                <th scope="col" key={x}>
                  {x}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.index} className={r === spot ? "at-spot" : ""}>
                <th scope="row">
                  #{r.index + 1} {r === spot && <span>At spot</span>}
                </th>
                <td>{spanText(r)}</td>
                <td>{weight(r.amount, amount)}</td>
                <td data-label="Budget">{fmt(r.amount)}</td>
                <td data-label="wugnot">{fmt(r.x)}</td>
                <td data-label="GNS">{fmt(r.y)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <div className="block-browser">
          <div
            className="block-options"
            role="group"
            aria-label="Inspect range amounts"
          >
            <div className="allocation-head">
              <span>Price range · GNS</span>
              <span>Deposit weight</span>
            </div>
            <div className="bar-options">
              {rows.map((r) => (
                <button
                  key={r.index}
                  data-peak={
                    hasPeak && weight(r.amount, amount) === weight(max, amount)
                  }
                  data-spot={r === spot}
                  onClick={() => select(r.index)}
                  aria-pressed={r === focus}
                  aria-label={
                    "Range " +
                    (r.index + 1) +
                    ", " +
                    spanText(r) +
                    " GNS, " +
                    weight(r.amount, amount) +
                    (r === spot ? ", at spot" : "") +
                    (hasPeak && weight(r.amount, amount) === weight(max, amount)
                      ? ", highest weight"
                      : "")
                  }
                >
                  <span className="row-index">#{r.index + 1}</span>
                  <span className="band-price">{spanText(r)}</span>
                  <span className="band-graph">
                    <i
                      style={
                        {
                          "--size": weightPct(r.amount, max) + "%",
                        } as React.CSSProperties
                      }
                    />
                  </span>
                  <b>{weight(r.amount, amount)}</b>
                </button>
              ))}
            </div>
          </div>
          <div className="block-inspector" aria-live="polite">
            <div className="row wrap">
              <h3>Range #{focus.index + 1}</h3>
              <span className={focus === spot ? "spot-chip" : ""}>
                {focusType}
              </span>
            </div>
            <p>{spanText(focus)} GNS per wugnot</p>
            <div className="band-budget">
              <strong>
                {fmt(focus.amount)} {token}
              </strong>
              <span>{weight(focus.amount, amount)} of deposit</span>
            </div>
            <Mix r={focus} p={p} />
          </div>
        </div>
      )}
      <p className="allocation-note">
        {!single && !table ? "Select a range to see its token mix. " : ""}
        {!table || single ? "Shares use the spot price. " : ""}Prices and
        rounding can affect amounts. Unused tokens stay in your wallet.
      </p>
    </div>
  );
}
