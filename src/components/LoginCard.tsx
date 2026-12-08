"use client";
import { BRAMBLE_URL, useWallet } from "@/lib/wallet/starknet";

/** Connect the rider's own browser wallet. Bramble is listed first. */
export function LoginCard({ compact = false }: { compact?: boolean }) {
  const w = useWallet();
  const hasBramble = w.wallets.some((x) => x.id === "bramble");
  return (
    <section className={`card px-5 ${compact ? "py-4" : "py-6"}`}>
      <div className="label">Starknet wallet</div>
      <h2 className="font-display mt-1 text-2xl font-bold">Connect your browser wallet</h2>
      <p className="mt-1 text-sm text-lavender/80">
        Starknet Rider never holds a key or your funds. Your wallet shows the approval and the swap together, and nothing moves unless you
        confirm it.
      </p>
      <div className="mt-4 space-y-2">
        {!hasBramble && (
          <a href={BRAMBLE_URL} target="_blank" rel="noreferrer" className="btn btn-ghost block w-full text-center">
            Get Bramble for Chrome ↗
          </a>
        )}
        {w.wallets.map((x) => (
          <button key={x.id} className="btn btn-primary w-full !py-4" disabled={!!w.busy} onClick={() => void w.connect(x.id)}>
            {w.busy ? "Waiting for your wallet…" : `Connect ${x.name}`}
          </button>
        ))}
        {!w.wallets.length && (
          <p className="border-2 border-steel px-3 py-3 text-sm text-flat">
            No Starknet wallet found in this browser. Practice needs no wallet.
          </p>
        )}
      </div>
      <p className="mt-3 text-xs text-mute">
        Bramble also offers private balances. This game does not use them: rides spend and receive your public balance, and every swap is
        visible on chain.
      </p>
      {w.error && <p className="mt-2 text-sm text-pink">{w.error}</p>}
    </section>
  );
}
