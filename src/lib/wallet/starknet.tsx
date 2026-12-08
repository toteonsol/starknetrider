"use client";
/**
 * The rider's own Starknet browser wallet, found with get-starknet-core. This
 * app never holds a key: every approval and swap is confirmed in the wallet.
 * Rides use the wallet's ordinary (public) balances only.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import getStarknet from "@starknet-io/get-starknet-core";
import { WalletAccount } from "starknet";
import { ASSETS, CHAIN_ID, TOKENS, USDC, USDC_DECIMALS, type Asset } from "@/lib/starknet/config";
import { balanceOf, provider } from "@/lib/starknet/rpc";
import { same } from "@/lib/starknet/avnu";
import { formatUnits } from "@/lib/units";

type Injected = Awaited<ReturnType<typeof getStarknet.getAvailableWallets>>[number];

export const BRAMBLE_URL = "https://bramble.fi";

export interface WalletChoice {
  id: string;
  name: string;
}

let active: Injected | null = null;

const findWallets = async (): Promise<Injected[]> => {
  const all = await getStarknet.getAvailableWallets().catch(() => [] as Injected[]);
  return all.sort((a, b) => Number(b.id === "bramble") - Number(a.id === "bramble"));
};

async function onMainnet(w: Injected) {
  if (same(await w.request({ type: "wallet_requestChainId" }), CHAIN_ID)) return;
  await w.request({ type: "wallet_switchStarknetChain", params: { chainId: CHAIN_ID } }).catch(() => {});
  if (!same(await w.request({ type: "wallet_requestChainId" }), CHAIN_ID)) throw new Error("Switch your wallet to Starknet mainnet first.");
}

/** An account that signs in the connected wallet, checked to be `owner` on mainnet. */
export async function accountFor(owner: string): Promise<WalletAccount> {
  const w = active;
  if (!w) throw new Error("Connect your wallet first.");
  await onMainnet(w);
  const [a] = await w.request({ type: "wallet_requestAccounts", params: { silent_mode: true } });
  if (!same(a, owner)) throw new Error("Your wallet switched accounts. Connect again.");
  return new WalletAccount({ provider, walletProvider: w as unknown as ConstructorParameters<typeof WalletAccount>[0]["walletProvider"], address: owner, cairoVersion: "1" });
}

export interface StarkWallet {
  wallets: WalletChoice[];
  walletName: string;
  owner: string | null;
  /** STRK balance, which pays the network fee */
  gas: number | null;
  usdc: number | null;
  tokens: Partial<Record<Asset, bigint>>;
  busy: string;
  error: string;
  connect: (id: string) => Promise<void>;
  disconnect: () => void;
  refresh: () => Promise<void>;
}

const Ctx = createContext<StarkWallet | null>(null);
const WALLET_KEY = "sr-wallet";

export function WalletProvider({ children }: { children: React.ReactNode }) {
  const [wallets, setWallets] = useState<WalletChoice[]>([]);
  const [walletName, setWalletName] = useState("");
  const [owner, setOwner] = useState<string | null>(null);
  const [gas, setGas] = useState<number | null>(null);
  const [usdc, setUsdc] = useState<number | null>(null);
  const [tokens, setTokens] = useState<Partial<Record<Asset, bigint>>>({});
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const unlisten = useRef<() => void>(() => {});

  const clear = useCallback(() => {
    setGas(null);
    setUsdc(null);
    setTokens({});
  }, []);

  const disconnect = useCallback(() => {
    unlisten.current();
    active = null;
    setOwner(null);
    setWalletName("");
    clear();
    try {
      localStorage.removeItem(WALLET_KEY);
    } catch {}
  }, [clear]);

  const adopt = useCallback(
    (w: Injected, address: string) => {
      unlisten.current();
      active = w;
      const changed = (accounts?: string[]) => {
        clear();
        if (accounts?.[0]) setOwner(accounts[0]);
        else disconnect();
      };
      w.on("accountsChanged", changed);
      unlisten.current = () => w.off("accountsChanged", changed);
      setOwner(address);
      setWalletName(w.name);
      localStorage.setItem(WALLET_KEY, w.id);
    },
    [clear, disconnect],
  );

  useEffect(() => {
    let dead = false;
    const look = async () => {
      const found = await findWallets();
      if (dead) return;
      setWallets(found.map((w) => ({ id: w.id, name: w.name })));
      const last = localStorage.getItem(WALLET_KEY);
      const w = found.find((x) => x.id === last);
      if (!w || active) return;
      const [a] = await w.request({ type: "wallet_requestAccounts", params: { silent_mode: true } }).catch(() => [] as string[]);
      if (a && !dead) adopt(w, a);
    };
    // wallets inject a moment after load
    void look();
    const t = setTimeout(look, 900);
    return () => {
      dead = true;
      clearTimeout(t);
    };
  }, [adopt]);

  const refresh = useCallback(async () => {
    if (!owner) return;
    const [u, ...t] = await Promise.all([balanceOf(USDC, owner).catch(() => null), ...ASSETS.map((n) => balanceOf(TOKENS[n].address, owner).catch(() => null))]);
    if (u !== null) setUsdc(Number(formatUnits(u, USDC_DECIMALS)));
    const strk = t[ASSETS.indexOf("STRK")];
    if (strk !== null) setGas(Number(formatUnits(strk, TOKENS.STRK.decimals)));
    setTokens((cur) => {
      const next = { ...cur };
      ASSETS.forEach((n, i) => {
        if (t[i] !== null) next[n] = t[i] as bigint;
      });
      return next;
    });
  }, [owner]);

  useEffect(() => {
    if (!owner) return;
    void refresh();
    const t = setInterval(() => void refresh(), 20_000);
    return () => clearInterval(t);
  }, [owner, refresh]);

  const connect = useCallback(
    async (id: string) => {
      setBusy("connecting");
      setError("");
      try {
        const w = (await findWallets()).find((x) => x.id === id);
        if (!w) throw new Error("That wallet was not found in this browser.");
        const [a] = await w.request({ type: "wallet_requestAccounts" });
        if (!a) throw new Error("The wallet did not share an account.");
        await onMainnet(w);
        clear();
        adopt(w, a);
      } catch (e) {
        const m = (e as { message?: string })?.message ?? String(e);
        setError(m.split("\n")[0].slice(0, 200));
      } finally {
        setBusy("");
      }
    },
    [adopt, clear],
  );

  const value = useMemo(
    () => ({ wallets, walletName, owner, gas, usdc, tokens, busy, error, connect, disconnect, refresh }),
    [wallets, walletName, owner, gas, usdc, tokens, busy, error, connect, disconnect, refresh],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useWallet(): StarkWallet {
  const v = useContext(Ctx);
  if (!v) throw new Error("useWallet outside WalletProvider");
  return v;
}

export const tokenUnits = (asset: Asset, u: bigint | undefined) => (u === undefined ? null : Number(formatUnits(u, TOKENS[asset].decimals)));
