/** One venue: spot swaps on Starknet through AVNU. */
export type VenueId = "starknet";

export interface VenueMeta {
  label: string;
  kind: "perps" | "spot";
  chain: string;
  appUrl: string;
  what: string;
}

export const VENUES: Record<VenueId, VenueMeta> = {
  starknet: { label: "Starknet", kind: "spot", chain: "starknet", appUrl: "https://voyager.online", what: "ETH, STRK and WBTC swapped against USDC" },
};

export const VENUE_COUNT = 1;
export const venueMeta = (v: VenueId) => VENUES[v];
