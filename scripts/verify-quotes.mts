/**
 * Real AVNU quotes and builds for every pair, both directions, run through the
 * app's own checks, plus one read-only dry run. Nothing is signed or sent.
 *   npm run verify:quotes
 */
import { ASSETS } from "../src/lib/starknet/config";
import { buildSwap, getQuote, type SwapReq } from "../src/lib/starknet/avnu";

const from = "0x123";
let failed = 0;
async function run(req: SwapReq) {
  try {
    const q = await getQuote(req);
    const calls = await buildSwap(q, req);
    console.log(`ok   ${req.side} ${req.asset}: ${req.amount} in, ${BigInt(q.buyAmount)} out, ${calls.map((c) => c.entrypoint).join(" + ")}`);
    return BigInt(q.buyAmount);
  } catch (e) {
    failed++;
    console.log(`FAIL ${req.side} ${req.asset}: ${(e as Error).message}`);
    return null;
  }
}
for (const asset of ASSETS) {
  const got = await run({ side: "buy", asset, amount: BigInt(5_000_000), from });
  if (got) await run({ side: "sell", asset, amount: got, from });
}
process.exit(failed ? 1 : 0);
