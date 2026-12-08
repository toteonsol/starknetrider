"use client";
/**
 * Money: what the rider's own wallet holds on Starknet, and a way to sell any
 * stock left over from a ride. Nothing here is held by the app.
 */
import { useState } from "react";
import { useWallet, tokenUnits } from "@/lib/wallet/starknet";
import { TOKENS, ASSETS, KEEP_STRK, addressUrl, type Asset } from "@/lib/starknet/config";
import { parseUnits } from "@/lib/units";
import { swap } from "@/lib/starknet/swap";
import { usd, qty, short } from "@/lib/fmt";
import { LoginCard } from "./LoginCard";
import { Logbook } from "./Logbook";
import { ActionStatus, type ActionState } from "./ActionStatus";
import { logActivity } from "@/lib/activity";

export function MoneyScreen() {
  const w = useWallet();
  const [st, setSt] = useState<ActionState>({ phase: "idle" });
  if (!w.owner) {
    return (
      <div className="mx-auto w-full max-w-lg space-y-4 px-4 py-4">
        <LoginCard />
        <HowItFlows />
        <Logbook owner={null} />
      </div>
    );
  }
  const owner = w.owner;

  // STRK pays the network fee, so Sell all keeps a little of it back
  const sellable = (a: Asset) => {
    const have = w.tokens[a] ?? BigInt(0);
    const keep = a === "STRK" ? parseUnits(String(KEEP_STRK), TOKENS.STRK.decimals) : BigInt(0);
    return have > keep ? have - keep : BigInt(0);
  };

  const sell = async (asset: Asset) => {
    const amount = sellable(asset);
    if (!amount) return;
    setSt({ phase: "busy", step: "Confirm in your wallet…" });
    try {
      const r = await swap("sell", asset, amount, owner);
      logActivity({ owner, kind: "swap", route: "passkey", title: `Sold ${asset}`, side: "sell", amountIn: 0, out: r.usd, txs: [{ label: `sell ${asset}`, hash: r.hash }] });
      setSt({ phase: "done", title: `Sold ${asset}`, lines: [`Received ${usd(r.usd)} USDC.`], txs: [{ label: "swap", hash: r.hash }] });
    } catch (e) {
      setSt({ phase: "error", message: e instanceof Error ? e.message.split("\n")[0] : "It did not go through.", hint: "Check your wallet and try again." });
    }
    void w.refresh();
  };

  return (
    <div className="mx-auto grid w-full max-w-5xl gap-4 px-4 py-4 lg:grid-cols-2">
      <div className="space-y-4">
        <section className="card px-5 py-4">
          <div className="flex items-center justify-between">
            <span className="label">Your wallet · Starknet</span>
            <button className="label hover:text-lavender" onClick={w.disconnect}>
              Disconnect
            </button>
          </div>
          <a href={addressUrl(owner)} target="_blank" rel="noreferrer" className="num mt-1 block truncate text-sm text-lavender">
            {short(owner)} ↗
          </a>
          <div className="mt-3 grid grid-cols-2 gap-3">
            <div>
              <div className="label !text-[10px]">USDC</div>
              <div className="num text-2xl font-semibold">{w.usdc == null ? "…" : usd(w.usdc)}</div>
            </div>
            <div>
              <div className="label !text-[10px]">STRK for fees</div>
              <div className="num text-2xl font-semibold">{w.gas == null ? "…" : qty(w.gas, 3)}</div>
            </div>
          </div>
          <button className="btn btn-ghost mt-3 w-full" onClick={() => void w.refresh()}>
            Refresh
          </button>
        </section>

        <section className="card px-5 py-4">
          <span className="label">Ride tokens in this wallet</span>
          <div className="mt-2 space-y-2">
            {ASSETS.map((n) => {
              const have = tokenUnits(n, w.tokens[n]);
              return (
                <div key={n} className="flex items-center justify-between gap-2">
                  <a href={addressUrl(TOKENS[n].address)} target="_blank" rel="noreferrer" className="display text-[13px] font-bold text-bone">
                    {n} ↗
                  </a>
                  <span className="num ml-auto text-sm">{have == null ? "…" : qty(have, 6)}</span>
                  <button className="btn btn-ghost !px-3 !py-1.5" disabled={!sellable(n) || st.phase === "busy"} onClick={() => void sell(n)}>
                    Sell all
                  </button>
                </div>
              );
            })}
          </div>
          <p className="mt-3 text-xs text-mute">
            Sell all swaps your whole balance of that token to USDC, including any you held before riding. For STRK it keeps {KEEP_STRK} back to pay network fees.
          </p>
          <ActionStatus s={st} onClear={() => setSt({ phase: "idle" })} />
        </section>
      </div>

      <div className="space-y-4">
        <HowItFlows />
        <Logbook owner={owner} />
      </div>
    </div>
  );
}

function HowItFlows() {
  return (
    <section className="card px-5 py-4 text-sm leading-relaxed">
      <div className="label mb-2">How the money flows</div>
      <ol className="list-decimal space-y-1 pl-5 text-lavender/90">
        <li>Connect your own wallet and hold a little USDC and STRK on Starknet.</li>
        <li>Right lane buys a capped amount of the token you picked. Your wallet asks you to confirm.</li>
        <li>Centre and left sell what the ride bought, back to USDC. There is no short.</li>
        <li>The approval is for the exact amount and goes in the same confirmation as the swap.</li>
        <li>If you decline a sell or close the tab, the token stays in your wallet. Sell it here.</li>
      </ol>
    </section>
  );
}
