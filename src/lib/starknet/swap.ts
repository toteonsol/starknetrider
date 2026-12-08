"use client";
/**
 * One spot swap, signed by the rider's own wallet:
 *   quote → checks → price check → build → checks → simulate →
 *   one wallet confirmation for approve and swap → read what actually arrived.
 */
import { formatUnits } from "@/lib/units";
import { MAX_PRICE_GAP, TOKENS, USDC_DECIMALS, type Asset } from "./config";
import { buildSwap, buyToken, getQuote, type SwapReq } from "./avnu";
import { received, type Event } from "./receipt";
import { provider, simulate } from "./rpc";
import { fetchPools } from "./market";
import { accountFor } from "@/lib/wallet/starknet";

export interface SwapResult {
  hash: string;
  /** token units bought or sold */
  units: bigint;
  /** USDC spent or received, in dollars */
  usd: number;
  /** dollars per token actually paid or received */
  px: number;
  /** network fee in dollars, from the receipt */
  gasUsd: number;
}

export async function swap(side: "buy" | "sell", asset: Asset, amount: bigint, owner: string): Promise<SwapResult> {
  const req: SwapReq = { side, asset, amount, from: owner };
  const decimals = TOKENS[asset].decimals;
  const account = await accountFor(owner);

  const quote = await getQuote(req);
  const pools = await fetchPools();
  const live = pools[asset];
  if (!live) throw new Error("No live price to check the quote against. Nothing was sent.");
  const inUnits = Number(formatUnits(amount, side === "buy" ? USDC_DECIMALS : decimals));
  const outUnits = Number(formatUnits(BigInt(quote.buyAmount), side === "buy" ? decimals : USDC_DECIMALS));
  const quoted = side === "buy" ? inUnits / outUnits : outUnits / inUnits;
  const gap = side === "buy" ? quoted / live.mid - 1 : 1 - quoted / live.mid;
  if (!(gap <= MAX_PRICE_GAP)) throw new Error(`Swap refused: ${(gap * 100).toFixed(1)}% worse than the live price. Nothing was sent.`);

  const calls = await buildSwap(quote, req);

  let reverted: string | null;
  try {
    reverted = await simulate(owner, calls);
  } catch {
    throw new Error("The swap could not be simulated (is this account deployed on Starknet?). Nothing was sent.");
  }
  if (reverted !== null) throw new Error("This swap would fail on chain right now (balance or price move). Nothing was sent.");

  const { transaction_hash } = await account.execute(calls);
  const receipt = (await provider.waitForTransaction(transaction_hash)) as unknown as {
    execution_status?: string;
    events?: Event[];
    actual_fee?: { amount: string };
  };
  if (receipt.execution_status === "REVERTED") throw new Error("The swap reverted on chain. Only the network fee was spent.");

  const got = received(receipt.events ?? [], buyToken(req), owner);
  if (got === BigInt(0)) throw new Error(`The swap confirmed but its amounts could not be read. Check it on Voyager: ${transaction_hash}`);
  const units = side === "buy" ? got : amount;
  const usd = Number(formatUnits(side === "buy" ? amount : got, USDC_DECIMALS));
  // the fee is paid in STRK
  const gasUsd = receipt.actual_fee ? Number(formatUnits(BigInt(receipt.actual_fee.amount), 18)) * (pools.STRK?.mid ?? 0) : (quote.gasFeesInUsd ?? 0);
  return { hash: transaction_hash, units, usd, px: usd / Number(formatUnits(units, decimals)), gasUsd };
}
