/** Whole-unit and smallest-unit conversion for token amounts. */
export function formatUnits(v: bigint, decimals: number): string {
  const neg = v < BigInt(0);
  const s = (neg ? -v : v).toString().padStart(decimals + 1, "0");
  const frac = s.slice(s.length - decimals).replace(/0+$/, "");
  return `${neg ? "-" : ""}${s.slice(0, s.length - decimals)}${frac ? `.${frac}` : ""}`;
}

export function parseUnits(v: string, decimals: number): bigint {
  const [i, f = ""] = v.split(".");
  return BigInt(i + f.slice(0, decimals).padEnd(decimals, "0"));
}
