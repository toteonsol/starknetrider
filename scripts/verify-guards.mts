/** The swap guards, checked offline on a built call.  npm test */
import { AVNU_EXCHANGE, CHAIN_ID, TOKENS, USDC } from "../src/lib/starknet/config";
import { checkQuote, swapCalls, type Call, type Quote, type SwapReq } from "../src/lib/starknet/avnu";
import { received } from "../src/lib/starknet/receipt";
import { formatUnits, parseUnits } from "../src/lib/units";
import { hash } from "starknet";

let failed = 0;
const check = (name: string, ok: boolean) => {
  console.log(`${ok ? "✓" : "✗"} ${name}`);
  if (!ok) failed++;
};
const throws = (f: () => unknown) => {
  try {
    f();
    return false;
  } catch {
    return true;
  }
};

const req: SwapReq = { side: "buy", asset: "ETH", amount: BigInt(5_000_000), from: "0x123" };
const quote: Quote = { quoteId: "q", sellTokenAddress: USDC, buyTokenAddress: TOKENS.ETH.address, sellAmount: "0x4c4b40", buyAmount: "0x2710", chainId: CHAIN_ID };
const data = [USDC, "0x4c4b40", "0x0", TOKENS.ETH.address, "0x2710", "0x0", "0x26ac", "0x0", "0x123", "0x0", "0x0", "0x1"];
const call: Call = { contractAddress: AVNU_EXCHANGE, entrypoint: "multi_route_swap", calldata: data };
const build = (c: Partial<Call> = {}, at?: [number, string]) => ({
  calls: [{ ...call, ...c, calldata: at ? data.map((v, i) => (i === at[0] ? at[1] : v)) : data }],
});

const calls = swapCalls(build(), quote, req);
check("good swap gives approve then swap", calls.length === 2 && calls[0].entrypoint === "approve" && calls[1].entrypoint === "multi_route_swap");
check("approval is exact and for the AVNU exchange", calls[0].calldata.join() === [AVNU_EXCHANGE, "0x4c4b40", "0x0"].join() && calls[0].contractAddress === USDC);
check("refuses another contract", throws(() => swapCalls(build({ contractAddress: "0x999" }), quote, req)));
check("refuses another function", throws(() => swapCalls(build({ entrypoint: "transfer" }), quote, req)));
check("refuses an extra call", throws(() => swapCalls({ calls: [call, call] }, quote, req)));
check("refuses a wrong amount", throws(() => swapCalls(build({}, [1, "0x4c4b41"]), quote, req)));
check("refuses a wrong token", throws(() => swapCalls(build({}, [3, "0x1"]), quote, req)));
check("refuses a low minimum", throws(() => swapCalls(build({}, [6, "0x2000"]), quote, req)));
check("refuses another receiver", throws(() => swapCalls(build({}, [8, "0x124"]), quote, req)));
check("refuses an integrator fee", throws(() => swapCalls(build({}, [9, "0x1e"]), quote, req)));
check("refuses a buy over the cap", throws(() => checkQuote({ ...quote, sellAmount: "0x30a32c1" }, { ...req, amount: BigInt(51_000_001) })));
check("refuses the wrong chain", throws(() => checkQuote({ ...quote, chainId: "0x1" }, req)));
const T = hash.getSelectorFromName("Transfer");
check(
  "reads both Transfer layouts",
  received([{ from_address: USDC, keys: [T, "0x9", "0x123"], data: ["0x5", "0x0"] }, { from_address: USDC, keys: [T], data: ["0x9", "0x123", "0x7", "0x0"] }, { from_address: USDC, keys: [T, "0x123", "0x9"], data: ["0x3", "0x0"] }], USDC, "0x123") === BigInt(12),
);
check("unit conversion round trips", formatUnits(parseUnits("12.34", 6), 6) === "12.34" && formatUnits(BigInt(5), 8) === "0.00000005");
process.exit(failed ? 1 : 0);
