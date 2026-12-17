// Funnel web app: reads gnoland-1 over RPC, signs with Adena.
"use strict";

const RPC = "https://rpc.gno.land";
const CHAIN_ID = "gnoland-1";
const ME = "g1rpcqgln2ktjzcf68ftmmay747dv2ar2nnq8wx8";
const FUNNEL = `gno.land/r/${ME}/funnel/v9`;
const FUNNEL_ADDR = "g1qcha9v2kvszu46qpacmhtm0sxzch00rmflq9dk";
const WUGNOT = "gno.land/r/gnoland/wugnot.wugnot";
const GNS = "gno.land/r/gnoswap/gns.GNS";
const GAS = { fee: 1_000_000, wanted: 900_000_000 }; // ugnot, gas units
const SLIPPAGE = 100; // bps

const $ = (id) => document.getElementById(id);
const state = { account: null, pools: [], pool: null, tokenIn: "GNOT", bps: 1000, plan: null, viewing: null };

// ---------------------------------------------------------------- RPC

function hex(s) {
  return Array.from(new TextEncoder().encode(s), (b) => b.toString(16).padStart(2, "0")).join("");
}

async function abci(path, data) {
  const u = `${RPC}/abci_query?path=%22${encodeURIComponent(path)}%22&data=0x${hex(data)}`;
  const r = await fetch(u);
  const j = await r.json();
  const res = j.result.response.ResponseBase;
  if (res.Error) {
    const log = res.Log || "";
    const m = log.match(/Data: (?:errors\.FmtError\{format:)?"?([^"\n]+)/);
    throw new Error(m ? m[1] : "query failed");
  }
  return res.Data ? new TextDecoder().decode(Uint8Array.from(atob(res.Data), (c) => c.charCodeAt(0))) : "";
}

const qeval = async (pkg, expr) => parseRepr(await abci("vm/qeval", `${pkg}.${expr}`));
const qeval1 = async (pkg, expr) => (await qeval(pkg, expr))[0];

// parseRepr reads gno's value printing, e.g. (struct{(1 int64),("a" string)} T),
// into nested arrays of strings.
function parseRepr(s) {
  let i = 0;
  const ws = () => { while (s[i] === " " || s[i] === "\n") i++; };
  function val() {
    ws();
    if (s[i] !== "(") throw new Error("bad repr");
    i++;
    let v;
    if (s.startsWith("struct{", i)) {
      i += 7; v = [];
      ws();
      while (s[i] !== "}") { v.push(val()); ws(); if (s[i] === ",") i++; ws(); }
      i++;
    } else if (s.startsWith("slice[", i)) {
      i += 6; v = [];
      ws();
      while (s[i] !== "]") { v.push(val()); ws(); if (s[i] === ",") i++; ws(); }
      i++;
    } else if (s[i] === '"') {
      let j = i + 1;
      while (s[j] !== '"') { if (s[j] === "\\") j++; j++; }
      v = JSON.parse(s.slice(i, j + 1));
      i = j + 1;
    } else {
      let j = i;
      while (s[j] !== " " && s[j] !== ")") j++;
      v = s.slice(i, j); i = j;
    }
    let depth = 0;
    while (i < s.length) {
      const c = s[i];
      if (c === "(" || c === "[" || c === "{") depth++;
      else if (c === ")") { if (depth === 0) { i++; break; } depth--; }
      else if (c === "]" || c === "}") depth--;
      i++;
    }
    return v;
  }
  const out = [];
  ws();
  while (i < s.length) { out.push(val()); ws(); }
  return out;
}

// ---------------------------------------------------------------- tokens

const decimalsCache = { [WUGNOT]: 6 };
async function decimals(key) {
  if (key in decimalsCache) return decimalsCache[key];
  try { decimalsCache[key] = Number(await qeval1("gno.land/r/nt/grc20reg/v0", `Get("${key}").GetDecimals()`)); }
  catch { decimalsCache[key] = 0; }
  return decimalsCache[key];
}
const sym = (key) => (key === WUGNOT ? "GNOT" : key.slice(key.lastIndexOf(".") + 1));
const COLORS = ["#226c57", "#080809", "#3b6fd8", "#b7791f", "#7c4dcc", "#c2410c", "#0e7490", "#be185d"];
function coinColor(key) { let h = 0; for (const c of key) h = (h * 31 + c.charCodeAt(0)) >>> 0; return key === WUGNOT ? "#080809" : key === GNS ? "#226c57" : COLORS[h % COLORS.length]; }
const coin = (key) => `<span class="coin" style="background:${coinColor(key)}">${sym(key).slice(0, 1)}</span>`;

function fmtUnits(raw, dec, sig = 6) {
  let neg = false;
  let s = BigInt(raw).toString();
  if (s.startsWith("-")) { neg = true; s = s.slice(1); }
  s = s.padStart(dec + 1, "0");
  const whole = s.slice(0, s.length - dec) || "0";
  let frac = dec ? s.slice(s.length - dec) : "";
  const w = Number(whole);
  if (w >= 1000) frac = "";
  else if (w >= 1) frac = frac.slice(0, Math.max(0, sig - whole.length));
  else { const lead = frac.length - frac.replace(/^0+/, "").length; frac = frac.slice(0, lead + 4); }
  frac = frac.replace(/0+$/, "");
  return (neg ? "-" : "") + Number(whole).toLocaleString("en-US") + (frac ? "." + frac : "");
}
const amt = (raw, key) => `${fmtUnits(raw, decimalsCache[key] ?? 0)} ${sym(key)}`;
function toUnits(str, dec) {
  const [w, f = ""] = String(str).trim().split(".");
  if (!/^\d*$/.test(w) || !/^\d*$/.test(f)) return null;
  return BigInt((w || "0") + f.slice(0, dec).padEnd(dec, "0"));
}
function fmtSig(x) {
  if (!isFinite(x) || x === 0) return "0";
  if (x >= 1e6) return x.toExponential(2);
  if (x >= 100) return x.toLocaleString("en-US", { maximumFractionDigits: 1 });
  if (x >= 1) return x.toLocaleString("en-US", { maximumSignificantDigits: 4 });
  return x.toPrecision(3);
}
function compact(n) {
  const s = BigInt(n).toString();
  if (s.length <= 6) return Number(s).toLocaleString("en-US");
  return `${s[0]}.${s.slice(1, 3)}e${s.length - 1}`;
}
// price of one token0 in token1 at a tick
const priceAt = (tick, d0, d1) => Math.pow(1.0001, tick) * Math.pow(10, d0 - d1);

// ---------------------------------------------------------------- band

function bandSVG({ lower, upper, current, d0, d1, newLower, newUpper }) {
  const W = 620, H = 92, P = 28;
  const hasNew = newLower !== undefined && newLower < newUpper;
  const full = lower <= -887000 && upper >= 887000;
  let lo = Math.min(lower, current, hasNew ? newLower : Infinity);
  let hi = Math.max(upper, current, hasNew ? newUpper : -Infinity);
  if (!full) { const pad = (hi - lo) / 4 + 10; lo -= pad; hi += pad; }
  const x = (t) => P + ((W - 2 * P) * (t - lo)) / Math.max(1, hi - lo);
  const inRange = current >= lower && current < upper;
  const col = inRange ? "#226c57" : "#c2410c";
  const label = (t) => (full ? "" : fmtSig(priceAt(t, d0, d1)));
  const rect = (l, u, c, dashed, ly) => {
    const a = x(l), b = Math.max(x(u), a + 4);
    return `<rect x="${a}" y="40" width="${b - a}" height="18" rx="6" fill="${c}" fill-opacity=".16" stroke="${c}" stroke-width="1.6"${dashed ? ' stroke-dasharray="5 4"' : ""}/>` +
      (full ? "" : `<text x="${a}" y="${ly}" text-anchor="middle">${label(l)}</text><text x="${b}" y="${ly}" text-anchor="middle">${label(u)}</text>`);
  };
  const xc = x(current);
  return `<svg viewBox="0 0 ${W} ${H}" font-family="Inter,system-ui" font-size="12" fill="#74747a">
    <rect x="${P}" y="45" width="${W - 2 * P}" height="8" rx="4" fill="#ecece8"/>
    ${hasNew ? rect(lower, upper, "#9a9a95", true, 78) + rect(newLower, newUpper, "#226c57", false, 78) : rect(lower, upper, col, false, 78)}
    <line x1="${xc}" y1="28" x2="${xc}" y2="68" stroke="#080809" stroke-width="2"/>
    <circle cx="${xc}" cy="28" r="3.5" fill="#080809"/>
    <text x="${xc}" y="18" text-anchor="middle" fill="#080809" font-weight="600">now ${fmtSig(priceAt(current, d0, d1))}</text>
  </svg>`;
}

// ---------------------------------------------------------------- pools

async function loadPools() {
  const list = await qeval1("gno.land/r/gnoswap/pool",
    'func() string { s := ""; GetPools().Iterate("", "", func(k string, _ any) bool { s += k + "\\n"; return false }); return s }()');
  const paths = list.split("\n").filter(Boolean);
  const pools = await Promise.all(paths.map(async (path) => {
    const [t0, t1, fee] = path.split(":");
    try {
      const [tick, liq, d0, d1] = await Promise.all([
        qeval1("gno.land/r/gnoswap/pool", `GetSlot0Tick("${path}")`),
        qeval1("gno.land/r/gnoswap/pool", `GetLiquidity("${path}")`),
        decimals(t0), decimals(t1),
      ]);
      return { path, t0, t1, fee: Number(fee), tick: Number(tick), liq, d0, d1 };
    } catch (e) { return { path, t0, t1, fee: Number(fee), err: e.message }; }
  }));
  pools.sort((a, b) => (BigInt(b.liq || 0) > BigInt(a.liq || 0) ? 1 : -1));
  state.pools = pools;
  $("st-pools").textContent = pools.filter((p) => p.liq && p.liq !== "0").length;
  $("st-pools").classList.remove("skeleton");
  renderPools();
  fillPoolSelect();
}

function renderPools() {
  $("pools-body").innerHTML = state.pools.map((p) => {
    const live = p.liq && p.liq !== "0";
    return `<tr>
      <td><div class="pair"><span class="coins">${coin(p.t0)}${coin(p.t1)}</span>${sym(p.t0)} / ${sym(p.t1)} <span class="fee">${p.fee / 10000}%</span></div></td>
      <td>${live ? `1 ${sym(p.t0)} = <b>${fmtSig(priceAt(p.tick, p.d0, p.d1))}</b> ${sym(p.t1)}` : '<span class="muted">no liquidity</span>'}</td>
      <td class="right mono">${p.liq ? compact(p.liq) : "—"}</td>
      <td class="right mono">${p.tick ?? "—"}</td>
      <td class="right">${live ? `<button class="btn small ghost" data-pick="${p.path}">Zap in</button>` : ""}</td>
    </tr>`;
  }).join("");
  document.querySelectorAll("[data-pick]").forEach((b) => b.addEventListener("click", () => {
    const p = state.pools.find((q) => q.path === b.dataset.pick);
    state.tokenIn = p.t0 === WUGNOT || p.t1 === WUGNOT ? "GNOT" : p.t0;
    fillTokenSelect(); $("pool").value = p.path; selectPool(p.path);
    $("zap-card").scrollIntoView({ behavior: "smooth", block: "center" });
  }));
}

function tokenKeyIn() { return state.tokenIn === "GNOT" ? WUGNOT : state.tokenIn; }

function fillTokenSelect() {
  const keys = new Set([WUGNOT, GNS]);
  state.pools.forEach((p) => { if (p.liq && p.liq !== "0") { keys.add(p.t0); keys.add(p.t1); } });
  $("token-in").innerHTML = [...keys].map((k) => {
    const v = k === WUGNOT ? "GNOT" : k;
    return `<option value="${v}" ${v === state.tokenIn ? "selected" : ""}>${sym(k)}</option>`;
  }).join("");
}

function fillPoolSelect() {
  const key = tokenKeyIn();
  const options = state.pools.filter((p) => p.liq && p.liq !== "0" && (p.t0 === key || p.t1 === key));
  $("pool").innerHTML = options.map((p) =>
    `<option value="${p.path}">${sym(p.t0)} / ${sym(p.t1)} · ${p.fee / 10000}% fee</option>`).join("") ||
    '<option value="">No pool with liquidity for this token</option>';
  const keep = options.find((p) => p.path === state.pool?.path) || options[0];
  if (keep) { $("pool").value = keep.path; selectPool(keep.path); } else { state.pool = null; renderPlan(null); }
}

function selectPool(path) {
  state.pool = state.pools.find((p) => p.path === path) || null;
  if (state.pool) $("pool-price").textContent = `1 ${sym(state.pool.t0)} = ${fmtSig(priceAt(state.pool.tick, state.pool.d0, state.pool.d1))} ${sym(state.pool.t1)}`;
  quote();
}

// ---------------------------------------------------------------- quote

let quoteSeq = 0;
async function quote() {
  const seq = ++quoteSeq;
  const p = state.pool;
  if (!p) return;
  const key = tokenKeyIn();
  const other = p.t0 === key ? p.t1 : p.t0;
  const units = toUnits($("amount").value, decimalsCache[key] ?? 6);
  if (!units || units <= 0n) { renderPlan(null, "Enter an amount"); return; }
  $("breakdown").style.opacity = ".5";
  try {
    const r = await qeval1(FUNNEL, `MakePlan("${key}", ${units}, "${other}", ${p.fee}, ${state.bps})`);
    if (seq !== quoteSeq) return;
    state.plan = {
      poolPath: r[0], t0: r[1], t1: r[2], fee: Number(r[3]), zeroForOne: r[4] === "true",
      tick: Number(r[5]), lower: Number(r[7]), upper: Number(r[8]), feePips: Number(r[9]),
      swap: BigInt(r[10]), out: BigInt(r[11]), amount: units, key, other,
    };
    renderPlan(state.plan);
  } catch (e) {
    if (seq !== quoteSeq) return;
    state.plan = null;
    renderPlan(null, e.message.replace(/^funnel: /, ""));
  }
}

function renderPlan(plan, err) {
  $("breakdown").style.opacity = "1";
  const p = state.pool;
  if (!plan) {
    ["b-swap", "b-keep", "b-ticks", "b-fees"].forEach((id) => ($(id).textContent = "—"));
    $("band").innerHTML = "";
    setStatus("zap-status", err ? "err" : "", err || "");
    updateZapButton();
    return;
  }
  setStatus("zap-status", "", "");
  $("b-swap").textContent = `${amt(plan.swap, plan.key)} → ≈ ${amt(plan.out, plan.other)}`;
  $("b-keep").textContent = amt(plan.amount - plan.swap, plan.key);
  $("b-ticks").textContent = `${plan.lower} → ${plan.upper}`;
  $("b-fees").textContent = `${plan.feePips / 10000}% pool + router`;
  $("band").innerHTML = bandSVG({ lower: plan.lower, upper: plan.upper, current: plan.tick, d0: p.d0, d1: p.d1 }) +
    `<div class="band-cap"><span>${sym(p.t1)} per ${sym(p.t0)}</span><span>${state.bps ? "fees earned while the price stays in the band" : "full range: always in range"}</span></div>`;
  updateZapButton();
}

function updateZapButton() {
  const b = $("zap-btn");
  if (!state.account) { b.textContent = "Connect Adena to zap"; b.disabled = false; return; }
  if (!state.plan) { b.textContent = "Zap in"; b.disabled = true; return; }
  b.disabled = false;
  b.textContent = `Zap ${$("amount").value} ${sym(state.plan.key)} into ${sym(state.pool.t0)}/${sym(state.pool.t1)}`;
  $("steps-text").textContent = state.tokenIn === "GNOT"
    ? "One signature: wrap GNOT, approve Funnel for exactly this amount, and zap, in a single transaction. Leftovers are refunded."
    : `One signature: approve Funnel for exactly this amount of ${sym(state.plan.key)} and zap, in a single transaction. Leftovers are refunded.`;
}

// ---------------------------------------------------------------- wallet

function adena() {
  if (!window.adena) { toast('Adena is not installed. <a href="https://www.adena.app" target="_blank" rel="noopener">Get Adena ↗</a>'); return null; }
  return window.adena;
}

async function connect() {
  const a = adena(); if (!a) return;
  try {
    await a.AddEstablish("Funnel");
    let acc = await a.GetAccount();
    if (acc?.data?.chainId !== CHAIN_ID) { await a.SwitchNetwork(CHAIN_ID); acc = await a.GetAccount(); }
    state.account = acc.data.address;
    $("connect").textContent = state.account.slice(0, 8) + "…" + state.account.slice(-4);
    $("connect").classList.add("ghost");
    await refreshBalance();
    updateZapButton();
    viewWallet(state.account);
  } catch (e) { toast("Could not connect: " + (e.message || e)); }
}

async function refreshBalance() {
  if (!state.account) return;
  try {
    const key = tokenKeyIn();
    let raw;
    if (state.tokenIn === "GNOT") {
      const s = await abci(`bank/balances/${state.account}`, "");
      raw = (JSON.parse(s).match(/(\d+)ugnot/) || [0, 0])[1];
    } else {
      raw = await qeval1(key.slice(0, key.lastIndexOf(".")), `BalanceOf("${state.account}")`);
    }
    $("bal").innerHTML = `Balance ${amt(raw, key)} <span class="maxlink" id="max">Max</span>`;
    $("max").onclick = () => {
      let v = BigInt(raw);
      if (state.tokenIn === "GNOT") v -= 2_000_000n; // keep gas
      $("amount").value = fmtUnits(v > 0n ? v : 0n, decimalsCache[key], 12).replace(/,/g, "");
      quote();
    };
  } catch { $("bal").textContent = "Balance —"; }
}

const call = (pkg, fn, args, send = "") => ({
  type: "/vm.m_call",
  value: { caller: state.account, send, pkg_path: pkg, func: fn, args: args.map(String) },
});

async function sign(messages, label, statusId) {
  const a = adena(); if (!a) return null;
  setStatus(statusId, "info", `Confirm "${label}" in Adena…`);
  try {
    const r = await a.DoContract({ messages, gasFee: GAS.fee, gasWanted: GAS.wanted, memo: "Funnel" });
    if (r.status !== "success") throw new Error(r.message || r.data?.message || "rejected");
    const hash = r.data?.hash;
    setStatus(statusId, "ok", `${label} confirmed${hash ? ` · tx <span class="mono">${hash.slice(0, 10)}…</span>` : ""}`);
    toast(`${label} confirmed.`);
    return r;
  } catch (e) {
    setStatus(statusId, "err", `${label} failed: ${e.message || e}`);
    return null;
  }
}

async function zap() {
  if (!state.account) return connect();
  const p = state.plan; if (!p) return;
  const msgs = [];
  if (state.tokenIn === "GNOT") msgs.push(call("gno.land/r/gnoland/wugnot", "Deposit", [], `${p.amount}ugnot`));
  msgs.push(call(p.key.slice(0, p.key.lastIndexOf(".")), "Approve", [FUNNEL_ADDR, p.amount]));
  msgs.push(call(FUNNEL, "ZapIn", [p.key, p.amount, p.other, p.fee, state.bps, p.tick, SLIPPAGE, 0]));
  const r = await sign(msgs, "Zap in", "zap-status");
  if (r) { await refreshBalance(); viewWallet(state.account); loadActivity(); }
}

// ---------------------------------------------------------------- positions

async function viewWallet(addr) {
  state.viewing = addr;
  $("viewaddr").value = addr;
  const box = $("positions-list");
  box.innerHTML = `<div class="empty"><span class="skeleton">Reading positions…</span></div>`;
  let ids = [];
  try {
    const r = await qeval1(FUNNEL, `PositionsOf("${addr}")`);
    ids = Array.isArray(r) ? [...new Set(r.map(Number))].reverse() : [];
  } catch (e) { box.innerHTML = `<div class="empty">${e.message}</div>`; return; }
  if (!ids.length) {
    box.innerHTML = `<div class="empty">No Funnel positions for <span class="mono">${addr.slice(0, 10)}…</span> yet. <a href="#zap-card">Zap in</a> to make one.</div>`;
    return;
  }
  const views = await Promise.all(ids.slice(0, 20).map((id) => readPosition(id, addr)));
  const open = views.filter((v) => v.open);
  const closed = views.filter((v) => !v.open);
  box.innerHTML = (open.length ? `<div class="positions">${open.map(posCard).join("")}</div>`
    : `<div class="empty">No open positions. <a href="#zap-card">Zap in</a> to make one.</div>`) +
    (closed.length ? `<div class="closed-list">Closed or moved: ${closed.map((v) => `<span class="tag closed">#${v.id}</span>`).join(" ")}</div>` : "");
  box.querySelectorAll("[data-act]").forEach((b) => b.addEventListener("click", () => act(b.dataset.act, Number(b.dataset.id), b.dataset.arg)));
}

async function readPosition(id, addr) {
  try {
    const pool = await qeval1("gno.land/r/gnoswap/position", `GetPositionPoolKey(${id})`);
    const [t0] = pool.split(":");
    const e = await qeval1(FUNNEL, `MakeExitPlan(${id}, "${t0}")`);
    const v = {
      id, owner: e[1], pool: e[2], t0: e[3], t1: e[4], fee: Number(e[5]), lower: Number(e[6]), upper: Number(e[7]),
      tick: Number(e[8]), liq: e[9], a0: BigInt(e[10]), a1: BigInt(e[11]),
    };
    await Promise.all([decimals(v.t0), decimals(v.t1)]);
    v.open = v.owner === addr;
    return v;
  } catch { return { id, open: false }; }
}

function posCard(v) {
  const inRange = v.tick >= v.lower && v.tick < v.upper;
  const d0 = decimalsCache[v.t0], d1 = decimalsCache[v.t1];
  const ro = state.viewing !== state.account;
  const primary = inRange
    ? `<button class="btn small green" data-act="compound" data-id="${v.id}" ${ro ? "disabled" : ""}>Compound fees</button>`
    : `<button class="btn small green" data-act="rebalance" data-id="${v.id}" data-arg="1000" ${ro ? "disabled" : ""}>Rebalance ±10%</button>`;
  return `<div class="pos">
    <div class="pos-top"><b><span class="coins">${coin(v.t0)}${coin(v.t1)}</span> #${v.id} · ${sym(v.t0)}/${sym(v.t1)} <span class="fee">${v.fee / 10000}%</span></b>
      <span class="tag ${inRange ? "in" : "out"}">${inRange ? "In range" : "Out of range"}</span></div>
    <div class="band">${bandSVG({ lower: v.lower, upper: v.upper, current: v.tick, d0, d1 })}</div>
    <div class="worth">Worth now <b>${amt(v.a0, v.t0)} + ${amt(v.a1, v.t1)}</b>, uncollected fees on top.</div>
    <div class="actions">${primary}
      <button class="btn small ghost" data-act="exit" data-id="${v.id}" data-arg="${v.t0}" ${ro ? "disabled" : ""}>Exit to ${sym(v.t0)}</button>
      <button class="btn small ghost" data-act="exit" data-id="${v.id}" data-arg="${v.t1}" ${ro ? "disabled" : ""}>Exit to ${sym(v.t1)}</button>
      <button class="btn small ghost" data-act="rebalance" data-id="${v.id}" data-arg="300" ${ro ? "disabled" : ""}>Rebalance ±3%</button>
    </div>
    <div class="status" id="st-${v.id}"></div>
  </div>`;
}

async function act(kind, id, arg) {
  if (!state.account) return connect();
  const sid = `st-${id}`;
  try {
    const pool = await qeval1("gno.land/r/gnoswap/position", `GetPositionPoolKey(${id})`);
    const tick = Number(await qeval1("gno.land/r/gnoswap/pool", `GetSlot0Tick("${pool}")`));
    const approve = call("gno.land/r/gnoswap/gnft", "Approve", [FUNNEL_ADDR, id]);
    let msg, label;
    if (kind === "exit") { msg = call(FUNNEL, "ZapOut", [id, arg, tick, SLIPPAGE, 0]); label = `Exit #${id} to ${sym(arg)}`; }
    if (kind === "rebalance") { msg = call(FUNNEL, "Rebalance", [id, arg, tick, SLIPPAGE, 0]); label = `Rebalance #${id}`; }
    if (kind === "compound") {
      msg = call(FUNNEL, "Compound", [id, tick, SLIPPAGE, 0]); label = `Compound #${id}`;
    }
    const r = await sign([approve, msg], label, sid);
    if (r) { viewWallet(state.account); loadActivity(); refreshBalance(); }
  } catch (e) { setStatus(sid, "err", e.message); }
}

// ---------------------------------------------------------------- activity

async function loadActivity() {
  try {
    const [md, zaps, exits, rebal, comp] = await Promise.all([
      qeval1(FUNNEL, 'Render("")'), qeval1(FUNNEL, "TotalZaps()"), qeval1(FUNNEL, "TotalExits()"),
      qeval1(FUNNEL, "TotalRebalances()"), qeval1(FUNNEL, "TotalCompounds()"),
    ]);
    $("st-actions").textContent = [zaps, exits, rebal, comp].reduce((a, b) => a + Number(b), 0);
    $("st-actions").classList.remove("skeleton");
    const rows = [...md.matchAll(/^- \*\*(.+?)\*\* #(\d+) · (.+?) · (.+?) · `(.+?)` at height (\d+)$/gm)];
    $("feed").innerHTML = rows.length ? rows.map((m) => {
      const kind = { "zap in": "in", "zap out": "out", rebalance: "rebalance", compound: "compound", "add to": "add" }[m[1]] || "in";
      const detail = m[4].replace(/, refund.*$/, "").replace(/ticks (-?\d+) → (-?\d+)/, "ticks $1→$2");
      return `<div class="feed-row"><span class="kind ${kind}"><i></i>${m[1][0].toUpperCase() + m[1].slice(1)}</span>
        <span class="mono">#${m[2]}</span><span>${m[3]} · <span class="muted">${detail}</span></span>
        <span class="mono muted right">${m[5]} · ${Number(m[6]).toLocaleString("en-US")}</span></div>`;
    }).join("") : `<div class="feed-row"><span class="muted">No activity yet.</span></div>`;
  } catch (e) { $("feed").innerHTML = `<div class="feed-row"><span class="muted">${e.message}</span></div>`; }
}

// ---------------------------------------------------------------- ui bits

function setStatus(id, kind, html) {
  const el = $(id); if (!el) return;
  el.className = "status" + (html ? ` show ${kind}` : "");
  el.innerHTML = html;
}
let toastTimer;
function toast(html) {
  const t = $("toast"); t.innerHTML = html; t.classList.add("show");
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove("show"), 5000);
}

async function checkNetwork() {
  try {
    const r = await fetch(`${RPC}/status`).then((x) => x.json());
    const h = Number(r.result.sync_info.latest_block_height);
    $("netdot").classList.remove("off");
    $("nettext").textContent = `gnoland-1 · #${h.toLocaleString("en-US")}`;
  } catch { $("nettext").textContent = "gnoland-1 · offline"; }
}

function init() {
  $("foot-path").textContent = FUNNEL;
  $("realm-link").href = `https://gno.land/r/${ME}/funnel/v9`;
  $("connect").onclick = () => (state.account ? viewWallet(state.account) : connect());
  $("zap-btn").onclick = zap;
  $("token-in").onchange = (e) => { state.tokenIn = e.target.value; fillPoolSelect(); refreshBalance(); };
  $("pool").onchange = (e) => selectPool(e.target.value);
  let t; $("amount").oninput = () => { clearTimeout(t); t = setTimeout(quote, 300); };
  document.querySelectorAll(".chip").forEach((c) => c.addEventListener("click", () => {
    document.querySelectorAll(".chip").forEach((x) => x.classList.remove("on"));
    c.classList.add("on"); state.bps = Number(c.dataset.bps);
    $("range-label").textContent = state.bps ? `±${state.bps / 100}%` : "Full range";
    quote();
  }));
  $("viewform").onsubmit = (e) => { e.preventDefault(); const a = $("viewaddr").value.trim(); if (/^g1[0-9a-z]{38}$/.test(a)) viewWallet(a); };
  fillTokenSelect();
  checkNetwork(); setInterval(checkNetwork, 15000);
  loadPools().then(fillTokenSelect).then(fillPoolSelect).catch((e) => toast("Could not read pools: " + e.message));
  loadActivity();
  const q = new URLSearchParams(location.search).get("addr");
  if (q) viewWallet(q);
}
init();
