/**
 * Spot executor. "Open" buys a capped USDC amount of the token; "close" sells
 * exactly what this ride bought back to USDC. Spot only: there is no short.
 * Tokens you held before the ride are never touched.
 */
import type { ExecResult, Executor } from "./engine";
import { swap } from "@/lib/starknet/swap";
import { balanceOf } from "@/lib/starknet/rpc";
import { MAX_BUY_USD, TOKENS, USDC, USDC_DECIMALS, type Asset } from "@/lib/starknet/config";
import { formatUnits, parseUnits } from "@/lib/units";

export class SpotExecutor implements Executor {
  readonly kind = "spot" as const;
  private held = BigInt(0);
  private cost = 0;

  constructor(
    private owner: string,
    private asset: Asset,
  ) {}

  async open(side: 1 | -1, usd: number): Promise<ExecResult> {
    try {
      if (side !== 1) return { ok: false, error: "Spot only: there is no short." };
      if (this.held > BigInt(0)) return { ok: false, error: "This ride already holds the token." };
      const amount = parseUnits(Math.min(usd, MAX_BUY_USD).toFixed(2), USDC_DECIMALS);
      if ((await balanceOf(USDC, this.owner)) < amount) return { ok: false, error: "Not enough USDC on Starknet for this buy." };
      const r = await swap("buy", this.asset, amount, this.owner);
      this.held = r.units;
      this.cost = r.usd;
      return { ok: true, px: r.px, size: Number(formatUnits(r.units, TOKENS[this.asset].decimals)), fee: r.gasUsd, txid: r.hash };
    } catch (e) {
      return { ok: false, error: short(e) };
    }
  }

  async close(mid: number): Promise<ExecResult> {
    try {
      const have = await balanceOf(TOKENS[this.asset].address, this.owner);
      const amount = have < this.held ? have : this.held;
      if (amount === BigInt(0)) {
        // sold outside the game: nothing left for this ride to sell
        this.held = BigInt(0);
        return { ok: true, px: mid, size: 0, fee: 0, netPnl: 0 };
      }
      const r = await swap("sell", this.asset, amount, this.owner);
      const netPnl = r.usd - this.cost;
      this.held = BigInt(0);
      this.cost = 0;
      return { ok: true, px: r.px, size: Number(formatUnits(r.units, TOKENS[this.asset].decimals)), fee: r.gasUsd, netPnl, txid: r.hash };
    } catch (e) {
      return { ok: false, error: short(e) };
    }
  }
}

function short(e: unknown): string {
  const m = (e as { message?: string })?.message ?? String(e);
  return /rejected|denied|abort|refused_op/i.test(m) ? "You declined it in your wallet." : m.split("\n")[0].slice(0, 220);
}
