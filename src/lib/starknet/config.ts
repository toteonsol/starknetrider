/**
 * Starknet mainnet venue config. ETH, STRK and WBTC swapped against native USDC
 * through the AVNU aggregator. Tokens are identified by address, never by symbol.
 *
 * Addresses checked on 8 Dec 2026 against AVNU's own token list
 * (starknet.api.avnu.fi/v1/starknet/tokens) and the exchange against
 * docs.avnu.fi/resources/contracts.
 */
export const CHAIN_ID = "0x534e5f4d41494e"; // SN_MAIN
export const USDC = "0x033068f6539f8e6e6b131e6b2b814e6c34a5224bc66947c47dab9dfee93b35fb";
export const USDC_DECIMALS = 6;
/** AVNU Exchange. The only address the app approves, and the only contract it calls for a swap. */
export const AVNU_EXCHANGE = "0x04270219d365d6b017231b52e92b3fb5d7c8378b05e9abc97724537a80e93b0f";

export const TOKENS = {
  ETH: {
    address: "0x049d36570d4e46f48e99674bd3fcc84644ddd6b96f7c741b1562b82f9e004dc7",
    decimals: 18,
    /** a public pool read for scenery (liquidity, volume, buy and sell counts) */
    pool: "0x0160f5d987caf56d8109427919172c1e45ef366ea1d7dcf105a3c5a5e794aea3",
    poolName: "ETH / USDC on Ekubo",
  },
  STRK: {
    address: "0x04718f5a0fc34cc1af16a1cdee98ffb20c31f5cd61d6ab07201858f4287c938d",
    decimals: 18,
    pool: "0x05dfce41b432a59570b82182d3f9f37abf7aee04a3faebc96ac367c4cb12d313",
    poolName: "STRK / USDC on Ekubo",
  },
  WBTC: {
    address: "0x03fe2b97c1fd336e750087d68b9b867997fd64a2661ff3ca5a7c771641e8e7ac",
    decimals: 8,
    pool: "0x0144aeb3f417951bba73dd04b237f72d611d1b2e124fdf590528f57c704990ff",
    poolName: "WBTC / strkBTC on Ekubo",
  },
} as const;
export type Asset = keyof typeof TOKENS;
export const ASSETS = Object.keys(TOKENS) as Asset[];
export const isAsset = (s: string): s is Asset => Object.prototype.hasOwnProperty.call(TOKENS, s);
export const DEFAULT_ASSET: Asset = "ETH";

/** Most USDC one buy can spend, in dollars. */
export const MAX_BUY_USD = 50;
/** Slippage sent with every swap, and the most the app will ever accept. */
export const SLIPPAGE = 0.005;
export const MAX_SLIPPAGE = 0.01;
/** A quote this much worse than the live price is refused. */
export const MAX_PRICE_GAP = 0.03;
/** STRK pays gas. Below this the app will not arm, and Sell all keeps this much. */
export const MIN_GAS_STRK = 2;
export const KEEP_STRK = 5;

export const STARKNET_RPC = process.env.NEXT_PUBLIC_STARKNET_RPC_URL || "https://starknet-rpc.publicnode.com";
export const AVNU_API = "https://starknet.api.avnu.fi";
export const AVNU_MARKETS = "https://starknet.impulse.avnu.fi";

export const txUrl = (hash: string) => `https://voyager.online/tx/${hash}`;
export const addressUrl = (a: string) => `https://voyager.online/contract/${a}`;
export const shortHash = (h: string) => (h.length > 12 ? `${h.slice(0, 6)}…${h.slice(-4)}` : h);
