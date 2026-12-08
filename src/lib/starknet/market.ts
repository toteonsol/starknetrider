"use client";
/**
 * Live public market data, read from the browser. Price and moves come from
 * AVNU's Starknet price feed. Liquidity, 24h volume and five-minute buy and
 * sell counts come from GeckoTerminal for one public pool per token. There is
 * no order book here; nothing is invented.
 */
import { useEffect, useRef, useState } from "react";
import { ASSETS, AVNU_MARKETS, TOKENS, isAsset, type Asset } from "./config";
import { same } from "./avnu";

export interface Pool {
  name: Asset;
  mid: number;
  liquidity: number;
  vol: number;
  /** % price change */
  move5m: number;
  move1h: number;
  move24: number;
  buys5m: number;
  sells5m: number;
  dex: string;
  pair: string;
  url: string;
  at: number;
}

type Price = Pick<Pool, "mid" | "move5m" | "move1h" | "at">;
type Depth = Pick<Pool, "liquidity" | "vol" | "buys5m" | "sells5m">;

const PRICE_MS = 12_000;
const DEPTH_MS = 30_000;
const DAY_MS = 120_000;
const STALE_MS = 60_000;

const prices: Partial<Record<Asset, Price>> = {};
const depth: Partial<Record<Asset, Depth>> = {};
const day: Partial<Record<Asset, number>> = {};
let priceAt = 0;
let depthAt = 0;
let dayAt = 0;

const get = async (url: string) => {
  const r = await fetch(url);
  if (!r.ok) throw new Error(String(r.status));
  return r.json();
};

async function loadPrices() {
  const start = new Date(Date.now() - 70 * 60_000).toISOString().slice(0, 19) + "Z";
  await Promise.allSettled(
    ASSETS.map(async (a) => {
      const line = (await get(`${AVNU_MARKETS}/v3/tokens/${TOKENS[a].address}/prices/line?resolution=1&startDate=${start}`)) as { date: string; value: number }[];
      const last = line[line.length - 1];
      if (!last || !(last.value > 0)) return;
      const t = Date.parse(last.date);
      const since = (min: number) => {
        const p = [...line].reverse().find((x) => Date.parse(x.date) <= t - min * 60_000) ?? line[0];
        return p.value > 0 ? (last.value / p.value - 1) * 100 : 0;
      };
      prices[a] = { mid: last.value, move5m: since(5), move1h: since(60), at: Date.now() };
    }),
  );
}

async function loadDay() {
  await Promise.allSettled(
    ASSETS.map(async (a) => {
      const t = await get(`${AVNU_MARKETS}/v3/tokens/${TOKENS[a].address}`);
      const c = t?.starknet?.usdPriceChangePercentage24h;
      if (typeof c === "number") day[a] = c;
    }),
  );
}

interface GeckoPool {
  attributes: { address: string; reserve_in_usd: string; volume_usd: { h24: string }; transactions: { m5: { buys: number; sells: number } } };
  relationships: { base_token: { data: { id: string } } };
}

async function loadDepth() {
  const ids = ASSETS.map((a) => TOKENS[a].pool).join(",");
  const body = await get(`https://api.geckoterminal.com/api/v2/networks/starknet-alpha/pools/multi/${ids}`);
  for (const p of (body.data ?? []) as GeckoPool[]) {
    const a = ASSETS.find((x) => same(TOKENS[x].pool, p.attributes.address));
    if (!a) continue;
    // GeckoTerminal counts buys of the pool's first token; flip when ours is the second
    const first = same(p.relationships.base_token.data.id.split("_")[1], TOKENS[a].address);
    const { buys, sells } = p.attributes.transactions.m5;
    depth[a] = {
      liquidity: Number(p.attributes.reserve_in_usd) || 0,
      vol: Number(p.attributes.volume_usd.h24) || 0,
      buys5m: first ? buys : sells,
      sells5m: first ? sells : buys,
    };
  }
}

let running: Promise<void> | null = null;
async function refresh() {
  const now = Date.now();
  const jobs: Promise<unknown>[] = [];
  if (now - priceAt >= PRICE_MS) {
    priceAt = now;
    jobs.push(loadPrices());
  }
  if (now - depthAt >= DEPTH_MS) {
    depthAt = now;
    jobs.push(loadDepth());
  }
  if (now - dayAt >= DAY_MS) {
    dayAt = now;
    jobs.push(loadDay());
  }
  await Promise.allSettled(jobs); // a failed read keeps the last good one
}

/** Every token with a price read in the last minute. One request set at a time. */
export async function fetchPools(): Promise<Partial<Record<Asset, Pool>>> {
  running ??= refresh().finally(() => {
    running = null;
  });
  await running;
  const out: Partial<Record<Asset, Pool>> = {};
  for (const a of ASSETS) {
    const p = prices[a];
    if (!p || Date.now() - p.at > STALE_MS) continue;
    out[a] = {
      name: a,
      ...p,
      move24: day[a] ?? 0,
      ...(depth[a] ?? { liquidity: 0, vol: 0, buys5m: 0, sells5m: 0 }),
      dex: TOKENS[a].poolName,
      pair: TOKENS[a].pool,
      url: `https://www.geckoterminal.com/starknet-alpha/pools/${TOKENS[a].pool}`,
    };
  }
  return out;
}

/** Share of buys against sells over five minutes, in [-1, 1]. */
export const poolFlow = (p: Pool | null) => (p && p.buys5m + p.sells5m > 0 ? (p.buys5m - p.sells5m) / (p.buys5m + p.sells5m) : 0);

export interface MarketView {
  connected: boolean;
  market: Pool | null;
  mid: number;
  /** mids, oldest to newest, one per half second */
  series: number[];
  flow: number;
}

export function useMarketFeed(asset: string): MarketView {
  const [view, setView] = useState<MarketView>({ connected: false, market: null, mid: 0, series: [], flow: 0 });
  const pool = useRef<Pool | null>(null);
  useEffect(() => {
    let dead = false;
    let series: number[] = [];
    pool.current = null;
    setView({ connected: false, market: null, mid: 0, series: [], flow: 0 });
    const read = async () => {
      const all = await fetchPools();
      if (!dead) pool.current = (isAsset(asset) && all[asset]) || null;
    };
    void read();
    const poll = setInterval(read, 3000);
    const tick = setInterval(() => {
      const p = pool.current;
      if (dead) return;
      if (!p) return setView((v) => (v.connected ? { ...v, connected: false, mid: 0 } : v));
      series = [...series, p.mid].slice(-240);
      setView({ connected: true, market: p, mid: p.mid, series, flow: poolFlow(p) });
    }, 500);
    return () => {
      dead = true;
      clearInterval(poll);
      clearInterval(tick);
    };
  }, [asset]);
  return view;
}
