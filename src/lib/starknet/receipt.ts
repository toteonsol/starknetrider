/** What arrived, read from the Transfer events of a confirmed transaction. */
import { hash } from "starknet";
import { same } from "./avnu";

export interface Event {
  from_address: string;
  keys: string[];
  data: string[];
}

const TRANSFER = hash.getSelectorFromName("Transfer");

/** Total of `token` sent to `owner`. Both Starknet event layouts are read. */
export function received(events: Event[], token: string, owner: string): bigint {
  let total = BigInt(0);
  for (const e of events) {
    if (!same(e.from_address, token) || !same(e.keys[0], TRANSFER)) continue;
    const keyed = e.keys.length >= 3;
    const to = keyed ? e.keys[2] : e.data[1];
    const at = keyed ? 0 : 2;
    if (same(to, owner)) total += BigInt(e.data[at]) + (BigInt(e.data[at + 1] ?? 0) << BigInt(128));
  }
  return total;
}
