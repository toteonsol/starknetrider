/**
 * AVNU quote and build, with the rules the app holds them to. Nothing is signed
 * unless every check passes: the approval is built here for the exact amount,
 * and the swap call from AVNU is read field by field.
 */
import { AVNU_API, AVNU_EXCHANGE, CHAIN_ID, MAX_BUY_USD, MAX_SLIPPAGE, SLIPPAGE, TOKENS, USDC, USDC_DECIMALS, type Asset } from "./config";

export interface SwapReq {
  side: "buy" | "sell";
  asset: Asset;
  /** smallest units of the token being sold (USDC for buy, the token for sell) */
  amount: bigint;
  from: string;
}

export interface Quote {
  quoteId: string;
  sellTokenAddress: string;
  buyTokenAddress: string;
  sellAmount: string;
  buyAmount: string;
  chainId: string;
  gasFeesInUsd?: number;
}

export interface Call {
  contractAddress: string;
  entrypoint: string;
  calldata: string[];
}

export const MAX_BUY_UNITS = BigInt(MAX_BUY_USD) * BigInt(10 ** USDC_DECIMALS);
export const sellToken = (r: SwapReq): string => (r.side === "buy" ? USDC : TOKENS[r.asset].address);
export const buyToken = (r: SwapReq): string => (r.side === "buy" ? TOKENS[r.asset].address : USDC);

/** Felts and addresses compare as numbers (APIs drop leading zeros). */
export const same = (a?: string, b?: string) => {
  try {
    return !!a && !!b && BigInt(a) === BigInt(b);
  } catch {
    return false;
  }
};
const MASK = (BigInt(1) << BigInt(128)) - BigInt(1);
const u256 = (low: string, high: string) => BigInt(low) + (BigInt(high) << BigInt(128));
const hex = (n: bigint) => `0x${n.toString(16)}`;

const bad = (why: string): never => {
  throw new Error(`Swap refused: ${why}. Nothing was sent.`);
};

export function checkQuote(quote: Quote | undefined, r: SwapReq): Quote {
  if (r.amount <= BigInt(0)) bad("empty amount");
  if (r.side === "buy" && r.amount > MAX_BUY_UNITS) bad(`over the $${MAX_BUY_USD} size cap`);
  if (!quote?.quoteId) bad("no route right now");
  const q = quote!;
  if (!same(q.chainId, CHAIN_ID)) bad("wrong network");
  if (!same(q.sellTokenAddress, sellToken(r)) || !same(q.buyTokenAddress, buyToken(r))) bad("wrong token");
  if (!same(q.sellAmount, hex(r.amount))) bad("wrong amount");
  if (!(BigInt(q.buyAmount) > BigInt(0))) bad("nothing would be received");
  return q;
}

/**
 * The two calls the wallet is asked to confirm together: an approval for exactly
 * this swap, then AVNU's swap. `built` must be a single call to the AVNU
 * Exchange whose tokens, amount, minimum, receiver and fee are what was asked.
 */
export function swapCalls(built: { chainId?: string; calls?: Call[] }, quote: Quote, r: SwapReq): Call[] {
  if (built.chainId && !same(built.chainId, CHAIN_ID)) bad("wrong network");
  if (built.calls?.length !== 1) bad("unexpected number of calls");
  const swap = built.calls![0];
  if (!same(swap.contractAddress, AVNU_EXCHANGE)) bad("the called contract is not AVNU's published exchange");
  if (swap.entrypoint !== "multi_route_swap") bad("unexpected function");
  // sell, sell_amount(u256), buy, buy_amount(u256), min_amount(u256), beneficiary, integrator_bps, integrator, routes…
  const d = swap.calldata;
  if (d.length < 12) bad("incomplete swap data");
  if (!same(d[0], sellToken(r)) || !same(d[3], buyToken(r))) bad("wrong token in the swap data");
  if (u256(d[1], d[2]) !== r.amount) bad("wrong amount in the swap data");
  const out = BigInt(quote.buyAmount);
  const min = u256(d[6], d[7]);
  if (min <= BigInt(0) || min * BigInt(10_000) < out * BigInt(Math.round((1 - MAX_SLIPPAGE) * 10_000))) bad("minimum received is under the slippage cap");
  if (!same(d[8], r.from)) bad("wrong receiver");
  if (BigInt(d[9]) !== BigInt(0) || BigInt(d[10]) !== BigInt(0)) bad("unexpected extra fee");
  const approve: Call = {
    contractAddress: sellToken(r),
    entrypoint: "approve",
    calldata: [AVNU_EXCHANGE, hex(r.amount & MASK), hex(r.amount >> BigInt(128))],
  };
  return [approve, swap];
}

async function json(res: Response) {
  const body = await res.json().catch(() => null);
  if (!res.ok) throw new Error(`No route right now: ${String(body?.messages?.[0] ?? res.status).slice(0, 160)}`);
  return body;
}

export async function getQuote(r: SwapReq): Promise<Quote> {
  const p = new URLSearchParams({
    sellTokenAddress: sellToken(r),
    buyTokenAddress: buyToken(r),
    sellAmount: hex(r.amount),
    takerAddress: r.from,
    size: "1",
  });
  const body = await json(await fetch(`${AVNU_API}/swap/v3/quotes?${p}`, { cache: "no-store" }));
  return checkQuote(body?.[0], r);
}

export async function buildSwap(quote: Quote, r: SwapReq): Promise<Call[]> {
  const body = await json(
    await fetch(`${AVNU_API}/swap/v3/build`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ quoteId: quote.quoteId, takerAddress: r.from, slippage: SLIPPAGE, includeApprove: false }),
    }),
  );
  return swapCalls(body, quote, r);
}
