import { txUrl, shortHash } from "@/lib/starknet/config";

/** A Starknet transaction that opens on Voyager. */
export function TxLink({ hash, label }: { hash?: string; label?: string }) {
  if (!hash) return <span className="num text-mute">n/a</span>;
  return (
    <a
      href={txUrl(hash)}
      target="_blank"
      rel="noreferrer"
      className="num text-cyan underline decoration-cyan/30 underline-offset-2 hover:decoration-cyan"
    >
      {label ?? shortHash(hash)} ↗
    </a>
  );
}
