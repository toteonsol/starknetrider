"use client";
import { useEffect } from "react";
import { WalletProvider } from "@/lib/wallet/starknet";

export function Providers({ children }: { children: React.ReactNode }) {
  useEffect(() => {
    if ("serviceWorker" in navigator && process.env.NODE_ENV === "production") {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    }
  }, []);
  return <WalletProvider>{children}</WalletProvider>;
}
