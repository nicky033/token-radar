// The token radar's model, version radar-2: one snapshot of the protocol universe in, one ranked
// board out.
//
// The board covers every slug in the snapshot's watchlist (the floor, never a ceiling) and adds the
// early radar: pre-token protocols below the watchlist floor, by TVL. A protocol is pre-token when its
// index entry records no token (no market cap, no CoinGecko id, no symbol); the snapshot's live-token
// protocols are kept apart and shown as the market's own values, never mixed into the ranked board.
//
// Implied value is a comparables model, computed only from the snapshot's own figures:
//
//   multiple   = the median market-cap / TVL of the live-token protocols in the same category
//                (at least 3 of them, else the median across every live-token protocol),
//                clamped to [0.05, 1.50] so one outlier category cannot set the price
//   growth     = clamp(change_7d, -60, 120) per cent
//   growthMult = 1 + (growth / 100) x 0.5
//   maturity   = 0.6 + min(age_days, 1095) / 1095 x 0.4   (age_days unknown: 365)
//   chainMult  = 1 + 0.02 x min(max(chains - 1, 0), 4): a protocol live on more chains reaches
//                more wallets, so a launch there is worth a little more, never more than 8% more
//   implied    = max(1, round(tvl_usd x multiple x growthMult x maturityMult x chainMult))
//
// The same run also reports, for every category, the comparables behind the multiple: how many
// live-token protocols price it, where the median sits, how spread out they are, and which way
// the category moved over the last seven days. Those diagnostics are data, not a second model:
// the multiple is the median, the dispersion and the momentum only say how much to trust it.
//
// Age is the time since DefiLlama first listed the protocol: how long it has run with no token. No
// protocol name is ever special-cased: the same function scores every row, and the same function runs
// in the dashboard, which recomputes each row and checks the number board.json carries.
//
// The program is deterministic: the same snapshot bytes always produce the same output bytes. No
// clock, no randomness, every sort breaks ties by slug.

/** The snapshot's protocol entry: exactly the ten fields the sealed input carries. */
export interface SnapshotProtocol {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
}

/** The whole snapshot document. */
export interface Snapshot {
  as_of: string;
  source: string;
  floor_usd: number;
  protocols: SnapshotProtocol[];
  watchlist: string[];
}

/** The model's constants, as the dashboard states them. */
export interface ModelConstants {
  growth_weight: number;
  growth_floor: number;
  growth_cap: number;
  maturity_floor: number;
  maturity_range: number;
  maturity_days: number;
  unknown_age_days: number;
  multiple_floor: number;
  multiple_cap: number;
  min_category_comps: number;
  chain_step: number;
  chain_cap: number;
}

export const MODEL: ModelConstants = {
  growth_weight: 0.5,
  growth_floor: -60,
  growth_cap: 120,
  maturity_floor: 0.6,
  maturity_range: 0.4,
  maturity_days: 1095,
  unknown_age_days: 365,
  multiple_floor: 0.05,
  multiple_cap: 1.5,
  min_category_comps: 3,
  chain_step: 0.02,
  chain_cap: 4,
};

/** The model's version label: the dashboard names it and the rules quote it. */
export const MODEL_VERSION = 'radar-2';

/** How many pre-token protocols below the watchlist floor the early radar carries, by TVL. */
export const EARLY_ROWS = 160;

/** How many live-token protocols the Live token view carries, by market cap. */
export const LIVE_ROWS = 24;

/** A farm step: the action, what it costs, and how long it takes. */
export interface FarmStep {
  text: string;
  cost: string;
  time: string;
}

/** One row of board.json: the ranked board's row. */
export interface BoardRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
  token_status: 'pre-token';
  age_days: number | null;
  implied_value_usd: number;
  model: {
    category_multiple: number;
    category_comps: number;
    growth_pct: number;
    growth_multiplier: number;
    maturity_multiplier: number;
    chain_multiplier: number;
    chain_count: number;
    age_days: number | null;
  };
  farm_steps: string[];
}

/** The dashboard's compact view of one row, with farm plans generated in the page. */
export interface RadarRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  age_days: number | null;
  implied_value_usd: number;
  category_multiple: number;
  growth_multiplier: number;
  maturity_multiplier: number;
  chain_multiplier: number;
}

/** A live-token protocol: it already trades, so the board shows the market's own value, not a model's. */
export interface LiveRow {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  mcap_usd: number | null;
  change_7d: number | null;
}

/** One category's comparables, as the model sees them: how many live-token protocols price it,
 * where the median sits, how spread out they are, and which way the category moved this week.
 * `fallback` says the category borrows the global median because it has too few of its own. */
export interface CategoryDiagnostic {
  category: string;
  comps: number;
  median_multiple: number;
  q1_multiple: number;
  q3_multiple: number;
  dispersion: number;
  min_multiple: number;
  max_multiple: number;
  fallback: boolean;
  momentum_pct: number | null;
}

/** The snapshot in one paragraph of numbers: what the model had to work with. */
export interface SnapshotSummary {
  protocols: number;
  pre_token: number;
  live_token: number;
  watchlist: number;
  categories: number;
  chains: number;
  total_tvl_usd: number;
  median_tvl_usd: number;
  watchlist_tvl_usd: number;
  live_mcap_usd: number;
}

/** The diagnostics block the dashboard and board.json carry beside the board. */
export interface RadarDiagnostics {
  summary: SnapshotSummary;
  global: CategoryDiagnostic;
  categories: CategoryDiagnostic[];
}

/** Everything the dashboard needs: the board, the live set, the multiples and the model it runs. */
export interface RadarData {
  as_of: string;
  source: string;
  floor_usd: number;
  model: ModelConstants;
  model_version: string;
  watchlist_size: number;
  board_size: number;
  early_size: number;
  live_size: number;
  multiples: { global: number; global_comps: number; by_category: Record<string, number>; comps: Record<string, number> };
  diagnostics: RadarDiagnostics;
  derivation: string[];
  rows: RadarRow[];
  live: LiveRow[];
}

/** Why the snapshot is not one this model can score. */
export class SnapshotError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SnapshotError';
  }
}

const DAY_MS = 86_400_000;

/** A finite number, else `fallback`. */
function finite(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

/** The median of a sorted copy: the upper of the two middle values when the count is even. */
function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)]!;
}

/** A whole day count from `from` to `to`, clamped at zero; null when either date is absent or bad. */
export function ageDays(asOf: string, listedAt: string | null): number | null {
  if (listedAt === null) return null;
  const a = Date.parse(`${asOf}T00:00:00Z`);
  const b = Date.parse(`${listedAt}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return Math.max(0, Math.floor((a - b) / DAY_MS));
}

/**
 * The comparables multiples of the snapshot: for every category with at least
 * `min_category_comps` live-token protocols, the median market-cap / TVL of those protocols;
 * every other category falls back to the median across all live-token protocols. Both are clamped
 * to [multiple_floor, multiple_cap]. Categories are listed in slug order, so the result is stable.
 */
export function categoryMultiples(snapshot: Snapshot, model: ModelConstants = MODEL): { global: number; global_comps: number; by_category: Record<string, number>; comps: Record<string, number> } {
  // A live-token comparable needs a real market cap: mcap_usd 0 means the token is recorded but
  // no market cap is, so it prices nothing.
  const live = snapshot.protocols.filter((p) => p.mcap_usd !== null && p.mcap_usd > 0 && p.tvl_usd > 0);
  const global = Math.min(model.multiple_cap, Math.max(model.multiple_floor, median(live.map((p) => p.mcap_usd! / p.tvl_usd))));
  const byCategory: Record<string, number> = {};
  const comps: Record<string, number> = {};
  const groups = new Map<string, number[]>();
  for (const p of live) {
    const key = p.category ?? 'Other';
    const list = groups.get(key);
    if (list === undefined) groups.set(key, [p.mcap_usd! / p.tvl_usd]);
    else list.push(p.mcap_usd! / p.tvl_usd);
  }
  for (const key of [...groups.keys()].sort()) {
    const list = groups.get(key)!;
    if (list.length >= model.min_category_comps) {
      byCategory[key] = Math.min(model.multiple_cap, Math.max(model.multiple_floor, median(list)));
      comps[key] = list.length;
    }
  }
  return { global, global_comps: live.length, by_category: byCategory, comps };
}

/** The multiple one category scores with: its own median, or the global median. */
export function multipleFor(category: string | null, multiples: { global: number; global_comps: number; by_category: Record<string, number>; comps: Record<string, number> }): { multiple: number; comps: number } {
  const key = category ?? 'Other';
  const own = multiples.by_category[key];
  if (own !== undefined) return { multiple: own, comps: multiples.comps[key]! };
  return { multiple: multiples.global, comps: multiples.global_comps };
}

/** The chain-diversity factor: a protocol live on more chains reaches more wallets, so a launch
 * there is worth a little more. One chain scores 1.00; each extra chain adds `chain_step`, up to
 * `chain_cap` extra chains, so the factor tops out at 1.08 and can never set the price. The count
 * is the chains DefiLlama lists for the protocol, nothing hand-written. */
export function chainFactor(chains: string[], model: ModelConstants = MODEL): number {
  const extra = Math.min(Math.max(chains.length - 1, 0), model.chain_cap);
  return 1 + extra * model.chain_step;
}

/** The multipliers and the implied value one protocol gets under `model`. */
export function impliedValue(
  protocol: SnapshotProtocol,
  asOf: string,
  multiples: { global: number; global_comps: number; by_category: Record<string, number>; comps: Record<string, number> },
  model: ModelConstants,
): { implied: number; multiple: number; comps: number; growthPct: number; growthMult: number; maturityMult: number; chainMult: number; chainCount: number; age: number | null } {
  const age = ageDays(asOf, protocol.listed_at);
  const rawGrowth = finite(protocol.change_7d, 0);
  const growthPct = Math.min(model.growth_cap, Math.max(model.growth_floor, rawGrowth));
  const growthMult = 1 + (growthPct / 100) * model.growth_weight;
  const ageForModel = age ?? model.unknown_age_days;
  const maturityMult = model.maturity_floor + (Math.min(Math.max(ageForModel, 0), model.maturity_days) / model.maturity_days) * model.maturity_range;
  const { multiple, comps } = multipleFor(protocol.category, multiples);
  const chainMult = chainFactor(protocol.chains, model);
  const implied = Math.max(1, Math.round(protocol.tvl_usd * multiple * growthMult * maturityMult * chainMult));
  return { implied, multiple, comps, growthPct, growthMult, maturityMult, chainMult, chainCount: protocol.chains.length, age };
}

/** DefiLlama's version-marker rule: a name ending in a release is a pool of another protocol. */
const VERSIONED = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;

/** Whether a protocol records no token at all. */
export function isPreToken(p: SnapshotProtocol): boolean {
  return p.mcap_usd === null && p.gecko_id === null && p.symbol === null;
}

/** Whether a protocol is one the board may rank: pre-token, not an exchange, not a versioned pool. */
export function isRankable(p: SnapshotProtocol): boolean {
  return isPreToken(p) && p.category !== 'CEX' && !VERSIONED.test(p.name);
}

/** The snapshot's protocol by slug. */
function bySlug(protocols: SnapshotProtocol[]): Map<string, SnapshotProtocol> {
  return new Map(protocols.map((p) => [p.slug, p]));
}

/** The protocols the board ranks, strongest first, with ranks 1..n. */
export function buildBoard(snapshot: Snapshot, model: ModelConstants = MODEL): BoardRow[] {
  const multiples = categoryMultiples(snapshot, model);
  const index = bySlug(snapshot.protocols);
  const chosen = new Map<string, SnapshotProtocol>();
  // The watchlist is the floor: every slug, even one the snapshot no longer carries (it cannot, but
  // the board's coverage is the gate's row and is never gambled on a missing record).
  for (const slug of snapshot.watchlist) {
    const p = index.get(slug);
    if (p !== undefined) chosen.set(slug, p);
  }
  // The early radar: pre-token protocols below the watchlist floor, by TVL, capped. Never a
  // replacement for a watchlist row: a chosen protocol stays chosen.
  const early = snapshot.protocols
    .filter((p) => !chosen.has(p.slug) && isRankable(p) && p.tvl_usd < snapshot.floor_usd)
    .sort((a, b) => b.tvl_usd - a.tvl_usd || (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0))
    .slice(0, EARLY_ROWS);
  for (const p of early) chosen.set(p.slug, p);

  const scored = [...chosen.values()].map((p) => {
    const v = impliedValue(p, snapshot.as_of, multiples, model);
    return { p, ...v };
  });
  scored.sort((a, b) => b.implied - a.implied || (a.p.slug < b.p.slug ? -1 : a.p.slug > b.p.slug ? 1 : 0));
  return scored.map((s, i) => ({
    rank: i + 1,
    slug: s.p.slug,
    name: s.p.name,
    category: s.p.category,
    chains: s.p.chains,
    tvl_usd: s.p.tvl_usd,
    change_7d: s.p.change_7d,
    mcap_usd: s.p.mcap_usd,
    listed_at: s.p.listed_at,
    gecko_id: s.p.gecko_id,
    symbol: s.p.symbol,
    token_status: 'pre-token',
    age_days: s.age,
    implied_value_usd: s.implied,
    model: {
      category_multiple: round4(s.multiple),
      category_comps: s.comps,
      growth_pct: s.growthPct,
      growth_multiplier: round4(s.growthMult),
      maturity_multiplier: round4(s.maturityMult),
      chain_multiplier: round4(s.chainMult),
      chain_count: s.chainCount,
      age_days: s.age,
    },
    farm_steps: farmSteps(s.p, s.age).map(stepText),
  }));
}

const round4 = (n: number): number => Math.round(n * 1e4) / 1e4;

/** A step as one string: its action, then its cost and time, within the gate's 20..600 characters. */
export function stepText(step: FarmStep): string {
  let s = `${step.text} Cost: ${step.cost}. Time: ${step.time}.`;
  if (s.length > 600) s = `${s.slice(0, 596)}...`;
  if (s.length < 20) s = `${s} Hold the position and check the protocol's own page.`;
  return s;
}

/** The first chain a protocol names, or a neutral phrase. */
function chainOf(p: SnapshotProtocol): string {
  return p.chains.length > 0 ? p.chains[0]! : 'its main chain';
}

/** The second chain a protocol names, or null. */
function secondChainOf(p: SnapshotProtocol): string | null {
  return p.chains.length > 1 ? p.chains[1]! : null;
}

/** How much capital one farm position needs, from the protocol's own TVL. */
function capitalFor(p: SnapshotProtocol): number {
  if (p.tvl_usd >= 5_000_000_000) return 250;
  if (p.tvl_usd >= 1_000_000_000) return 150;
  if (p.tvl_usd >= 100_000_000) return 100;
  return 50;
}

/** How long to hold, from the protocol's age: younger protocols get a longer qualifying window. */
function holdDaysFor(age: number | null): number {
  if (age === null) return 30;
  if (age < 180) return 60;
  if (age < 365) return 45;
  return 30;
}

/** The category's one action, in the words a farmer can follow. */
function actionFor(p: SnapshotProtocol, capital: number, chain: string): string {
  const c = (p.category ?? '').toLowerCase();
  const name = p.name;
  if (c.includes('lend') || c.includes('cdp') || c.includes('collateral')) return `Supply $${capital} of USDC to ${name} on ${chain} and keep the position open.`;
  if (c.includes('dex') || c.includes('yield') || c.includes('leveraged farm')) return `Provide $${capital} of liquidity to ${name}'s main pool on ${chain} and keep the position open.`;
  if (c.includes('bridge')) return `Bridge $${capital} of USDC to ${chain} through ${name} and use the bridged funds in its app.`;
  if (c.includes('staking') || c.includes('restak')) return `Stake $${capital} of the chain's staking asset through ${name} and keep the receipt.`;
  if (c.includes('perpetual') || c.includes('derivative')) return `Deposit $${capital} of USDC as margin on ${name} and open one small hedge.`;
  if (c.includes('prediction')) return `Fund $${capital} and place one market position on ${name}.`;
  if (c.includes('curator') || c.includes('allocator')) return `Deposit $${capital} into a ${name} vault on ${chain} and keep the shares.`;
  if (c.includes('stable')) return `Mint or deposit $${capital} of the stable asset through ${name} on ${chain}.`;
  if (c.includes('rwa')) return `Mint $${capital} of the protocol's yield asset on ${chain} and hold it.`;
  if (c.includes('insurance')) return `Buy $${capital} of cover from ${name} on ${chain} and keep the policy.`;
  return `Deposit $${capital} of USDC into ${name} on ${chain} and keep the position open.`;
}

/** A second, category-specific action that deepens the same position a week later. */
function deepenFor(p: SnapshotProtocol, capital: number, chain: string, second: string | null): string {
  const c = (p.category ?? '').toLowerCase();
  const name = p.name;
  const small = Math.max(10, Math.round(capital / 4));
  if (c.includes('lend') || c.includes('cdp') || c.includes('collateral')) return `Borrow $${small} against the supply and repay it within the week to show two-sided use.`;
  if (c.includes('dex') || c.includes('yield') || c.includes('leveraged farm')) return `Add a second position of $${small} in the pool's other fee tier or a second pool on ${chain}.`;
  if (c.includes('bridge')) return second === null ? `Bridge $${small} back through ${name} so the flow is two-way.` : `Bridge $${small} on to ${second} through ${name} so the flow crosses two chains.`;
  if (c.includes('staking') || c.includes('restak')) return `Stake a second $${small} tranche a week later so the stake shows two entries.`;
  if (c.includes('perpetual') || c.includes('derivative')) return `Close the hedge and open a second small position in the opposite direction after a week.`;
  if (c.includes('prediction')) return `Place a second $${small} position on a different market after the first one settles.`;
  if (c.includes('curator') || c.includes('allocator')) return `Deposit a second $${small} into a different vault of ${name}.`;
  if (c.includes('stable')) return `Hold the stable asset through one full weekly rebalance or redemption cycle.`;
  if (c.includes('rwa')) return `Reinvest the first week's yield, about $1 to $3, back into the same asset.`;
  if (c.includes('insurance')) return `Check the policy's coverage terms after 7 days and top it up by $10 if the covered amount grew.`;
  return `Repeat the deposit with a second $${small} tranche a week later so the wallet shows two entries.`;
}

/**
 * A protocol's farm plan: seven steps, each an action with a cost and a time. The plan is derived
 * from the protocol's own record (category, chains, TVL, age), never from a hand-written list of names.
 */
export function farmSteps(p: SnapshotProtocol, age: number | null): FarmStep[] {
  const chain = chainOf(p);
  const second = secondChainOf(p);
  const capital = capitalFor(p);
  const hold = holdDaysFor(age);
  const action = actionFor(p, capital, chain);
  const deepen = deepenFor(p, capital, chain, second);
  return [
    {
      text: `Use a fresh wallet that holds only the funds you plan to farm, and keep its seed phrase offline.`,
      cost: 'under $3 of gas for the first transaction',
      time: '5 minutes',
    },
    {
      text: action,
      cost: `$${capital} of capital and about $${capital >= 150 ? 8 : 4} of gas`,
      time: '15 minutes to set up',
    },
    {
      text: deepen,
      cost: `about $${capital >= 150 ? 6 : 4} of gas and $${Math.max(10, Math.round(capital / 4))} of capital`,
      time: '15 minutes',
    },
    {
      text: `Make one qualifying action each week, such as a deposit, a borrow, a swap or a vote.`,
      cost: 'about $2 of gas a week',
      time: '10 minutes a week',
    },
    {
      text: `Hold the position for at least ${hold} days so the activity is counted in more than one snapshot.`,
      cost: `the $${capital} stays in the position`,
      time: `${hold} days`,
    },
    {
      text: `Before you withdraw, open the protocol's own points or rewards page and claim only from the link it publishes.`,
      cost: 'no fee to check, and never pay to claim',
      time: '10 minutes',
    },
    {
      text: `Write the wallet, the dates and every transaction in a farm log so you can repeat the position or unwind it.`,
      cost: 'nothing but the log',
      time: '5 minutes',
    },
  ];
}

/** A quartile of a sorted list: the value at the quarter position, clamped inside the list. */
function quartile(sorted: number[], q: number): number {
  if (sorted.length === 0) return 0;
  const at = (sorted.length - 1) * q;
  return sorted[Math.floor(at)]!;
}

/** Round to four decimals, for the diagnostics the dashboard prints. */
function r4(n: number): number {
  return Math.round(n * 1e4) / 1e4;
}

/**
 * The comparables behind every multiple, category by category: how many live-token protocols
 * price the category, where the median sits, how spread out they are, and which way the category
 * moved over the last seven days. A category with fewer than `min_category_comps` live-token
 * protocols borrows the global median and says so with `fallback`; `multiple_used` is the multiple
 * the model actually applies, the raw median and quartiles only say how much to trust it. The
 * momentum is the median seven-day TVL change of the category's live-token protocols, null when
 * none of them reports one.
 */
export function categoryDiagnostics(snapshot: Snapshot, model: ModelConstants = MODEL): { global: CategoryDiagnostic; categories: CategoryDiagnostic[] } {
  const live = snapshot.protocols.filter((p) => p.mcap_usd !== null && p.mcap_usd > 0 && p.tvl_usd > 0);
  const globalMedian = Math.min(model.multiple_cap, Math.max(model.multiple_floor, median(live.map((p) => p.mcap_usd! / p.tvl_usd))));
  const groups = new Map<string, SnapshotProtocol[]>();
  for (const p of live) {
    const key = p.category ?? 'Other';
    const list = groups.get(key);
    if (list === undefined) groups.set(key, [p]);
    else list.push(p);
  }
  const diagnose = (category: string, members: SnapshotProtocol[]): CategoryDiagnostic => {
    const multiples = members.map((p) => p.mcap_usd! / p.tvl_usd).sort((a, b) => a - b);
    const med = median(multiples);
    const q1 = quartile(multiples, 0.25);
    const q3 = quartile(multiples, 0.75);
    const changes = members.map((p) => p.change_7d).filter((c): c is number => typeof c === 'number' && Number.isFinite(c));
    const fallback = members.length < model.min_category_comps;
    return {
      category,
      comps: members.length,
      multiple_used: fallback ? globalMedian : Math.min(model.multiple_cap, Math.max(model.multiple_floor, med)),
      median_multiple: r4(med),
      q1_multiple: r4(q1),
      q3_multiple: r4(q3),
      dispersion: med === 0 ? 0 : r4((q3 - q1) / med),
      min_multiple: r4(multiples[0]!),
      max_multiple: r4(multiples[multiples.length - 1]!),
      fallback,
      momentum_pct: changes.length === 0 ? null : Math.round(median(changes) * 100) / 100,
    };
  };
  const global = diagnose('All categories', live);
  const categories = [...groups.keys()].sort().map((key) => diagnose(key, groups.get(key)!));
  return { global, categories };
}

/** The snapshot in one paragraph of numbers: what the model had to work with. */
export function snapshotSummary(snapshot: Snapshot): SnapshotSummary {
  const watchlist = new Set(snapshot.watchlist);
  let pre = 0;
  let liveCount = 0;
  let totalTvl = 0;
  let watchTvl = 0;
  let liveMcap = 0;
  const categories = new Set<string>();
  const chains = new Set<string>();
  const tvls: number[] = [];
  for (const p of snapshot.protocols) {
    totalTvl += p.tvl_usd;
    tvls.push(p.tvl_usd);
    if (p.category !== null) categories.add(p.category);
    for (const c of p.chains) chains.add(c);
    if (isPreToken(p)) pre += 1;
    else {
      liveCount += 1;
      if (p.mcap_usd !== null) liveMcap += p.mcap_usd;
    }
    if (watchlist.has(p.slug)) watchTvl += p.tvl_usd;
  }
  return {
    protocols: snapshot.protocols.length,
    pre_token: pre,
    live_token: liveCount,
    watchlist: snapshot.watchlist.length,
    categories: categories.size,
    chains: chains.size,
    total_tvl_usd: totalTvl,
    median_tvl_usd: median(tvls),
    watchlist_tvl_usd: watchTvl,
    live_mcap_usd: liveMcap,
  };
}

/** The model's derivation as plain lines, with the constants filled in: the dashboard renders
 * these beside the formula so a reader can follow the arithmetic from the snapshot to the rank. */
export function modelDerivation(model: ModelConstants = MODEL): string[] {
  return [
    `Start from the snapshot: every protocol's TVL, seven-day change, listing date, category and chains.`,
    `For each category, take the live-token protocols with a market cap and a TVL, and price the category at the median of their market-cap / TVL.`,
    `A category with fewer than ${model.min_category_comps} live-token protocols borrows the median across all of them instead.`,
    `Clamp every multiple to [${model.multiple_floor}, ${model.multiple_cap}] so one outlier category cannot set the price.`,
    `Clamp the seven-day change to [${model.growth_floor}, ${model.growth_cap}] per cent, then grow the value by ${model.growth_weight} times the change.`,
    `Score maturity from the listing date: ${model.maturity_floor} plus up to ${model.maturity_range} over ${model.maturity_days} days; an unknown listing date counts as ${model.unknown_age_days} days.`,
    `Add the chain factor: ${model.chain_step} per chain past the first, up to ${model.chain_cap} extra chains.`,
    `Multiply, round to whole dollars, and rank strongest first. No protocol name is ever special-cased.`,
  ];
}

/** The live-token protocols, by market cap, for the dashboard's Live token view. */
export function liveRows(snapshot: Snapshot): LiveRow[] {
  return snapshot.protocols
    .filter((p) => !isPreToken(p) && p.category !== 'CEX')
    .sort((a, b) => (b.mcap_usd ?? 0) - (a.mcap_usd ?? 0) || b.tvl_usd - a.tvl_usd || (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0))
    .slice(0, LIVE_ROWS)
    .map((p) => ({
      slug: p.slug,
      name: p.name,
      category: p.category,
      chains: p.chains,
      tvl_usd: p.tvl_usd,
      mcap_usd: p.mcap_usd,
      change_7d: p.change_7d,
    }));
}

/** A board row's compact form for data.js, with the farm plan generated in the page. The multiple
 * is the full-precision one from `multiples`, so the page's recomputation matches board.json. */
export function radarRow(row: BoardRow, multiples: { global: number; global_comps: number; by_category: Record<string, number>; comps: Record<string, number> }): RadarRow {
  return {
    rank: row.rank,
    slug: row.slug,
    name: row.name,
    category: row.category,
    chains: row.chains,
    tvl_usd: row.tvl_usd,
    change_7d: row.change_7d,
    mcap_usd: row.mcap_usd,
    listed_at: row.listed_at,
    age_days: row.age_days,
    implied_value_usd: row.implied_value_usd,
    category_multiple: multipleFor(row.category, multiples).multiple,
    growth_multiplier: row.model.growth_multiplier,
    maturity_multiplier: row.model.maturity_multiplier,
    chain_multiplier: row.model.chain_multiplier,
  };
}

/** Everything the dashboard renders, from the snapshot. */
export function buildRadar(snapshot: Snapshot, model: ModelConstants = MODEL): { board: BoardRow[]; radar: RadarData } {
  const multiples = categoryMultiples(snapshot, model);
  const board = buildBoard(snapshot, model);
  const live = liveRows(snapshot);
  const early = board.filter((r) => !snapshot.watchlist.includes(r.slug)).length;
  const diagnostics: RadarDiagnostics = {
    summary: snapshotSummary(snapshot),
    ...categoryDiagnostics(snapshot, model),
  };
  const radar: RadarData = {
    as_of: snapshot.as_of,
    source: snapshot.source,
    floor_usd: snapshot.floor_usd,
    model,
    model_version: MODEL_VERSION,
    watchlist_size: snapshot.watchlist.length,
    board_size: board.length,
    early_size: early,
    live_size: live.length,
    multiples,
    diagnostics,
    derivation: modelDerivation(model),
    rows: board.map((r) => radarRow(r, multiples)),
    live,
  };
  return { board, radar };
}

/** The snapshot out of a file's text, refused unless it is the shape the model scores. */
export function parseSnapshot(text: string): Snapshot {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new SnapshotError('snapshot.json is not JSON');
  }
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) throw new SnapshotError('snapshot.json is not a JSON object');
  const o = raw as Record<string, unknown>;
  if (typeof o.as_of !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(o.as_of)) throw new SnapshotError('snapshot.json has no as_of date');
  if (typeof o.source !== 'string') throw new SnapshotError('snapshot.json has no source');
  if (typeof o.floor_usd !== 'number' || !Number.isSafeInteger(o.floor_usd) || o.floor_usd <= 0) throw new SnapshotError('snapshot.json has no floor_usd');
  if (!Array.isArray(o.protocols)) throw new SnapshotError('snapshot.json has no protocols array');
  if (!Array.isArray(o.watchlist) || o.watchlist.some((s) => typeof s !== 'string')) throw new SnapshotError('snapshot.json has no watchlist of slugs');
  const protocols = o.protocols.map((v, i) => {
    if (typeof v !== 'object' || v === null || Array.isArray(v)) throw new SnapshotError(`snapshot.json's protocol ${i} is not an object`);
    const p = v as Record<string, unknown>;
    if (typeof p.slug !== 'string' || typeof p.name !== 'string' || typeof p.tvl_usd !== 'number' || !Number.isFinite(p.tvl_usd)) {
      throw new SnapshotError(`snapshot.json's protocol ${i} lacks a slug, a name or a TVL`);
    }
    return {
      slug: p.slug,
      name: p.name,
      category: typeof p.category === 'string' ? p.category : null,
      chains: Array.isArray(p.chains) ? p.chains.filter((c): c is string => typeof c === 'string') : [],
      tvl_usd: p.tvl_usd,
      change_7d: typeof p.change_7d === 'number' && Number.isFinite(p.change_7d) ? p.change_7d : null,
      mcap_usd: typeof p.mcap_usd === 'number' && Number.isFinite(p.mcap_usd) ? p.mcap_usd : null,
      listed_at: typeof p.listed_at === 'string' ? p.listed_at : null,
      gecko_id: typeof p.gecko_id === 'string' ? p.gecko_id : null,
      symbol: typeof p.symbol === 'string' ? p.symbol : null,
    };
  });
  return {
    as_of: o.as_of,
    source: o.source,
    floor_usd: o.floor_usd,
    protocols,
    watchlist: o.watchlist as string[],
  };
}

/** Why a board is not one the gate will take, or null: coverage, ranks, order, one shared implied value, and farm steps. */
export function boardIssue(board: BoardRow[], snapshot: Snapshot): string | null {
  const slugs = new Set(board.map((r) => r.slug));
  const missing = snapshot.watchlist.filter((s) => !slugs.has(s));
  if (missing.length > 0) return `the board misses ${missing.length} watchlist slug${missing.length === 1 ? '' : 's'}: ${missing.slice(0, 5).join(', ')}`;
  const ranks = board.map((r) => r.rank).sort((a, b) => a - b);
  for (let i = 0; i < ranks.length; i++) if (ranks[i] !== i + 1) return `rank ${i + 1} is ${ranks[i]}`;
  for (let i = 1; i < board.length; i++) if (board[i]!.implied_value_usd > board[i - 1]!.implied_value_usd) return `row ${i + 1} outranks row ${i} on implied value`;
  if (board.length >= 2 && board[0]!.implied_value_usd === board[board.length - 1]!.implied_value_usd) {
    return `all ${board.length} rows share the same implied value $${board[0]!.implied_value_usd}: a board that ranks nothing by value is not a ranking`;
  }
  for (const r of board) {
    const steps = r.farm_steps;
    if (steps.length < 3 || steps.length > 12) return `${r.slug} has ${steps.length} farm steps`;
    for (const s of steps) if (s.length < 20 || s.length > 600) return `${r.slug} has a farm step of ${s.length} characters`;
    if (!Number.isSafeInteger(r.implied_value_usd) || r.implied_value_usd <= 0) return `${r.slug} has implied value ${r.implied_value_usd}`;
  }
  return null;
}

/** A compact data.js: the dashboard's whole dataset as one script, no fetch and no network. */
export function dataScript(radar: RadarData): string {
  return `window.RADAR=${JSON.stringify(radar)};\n`;
}
