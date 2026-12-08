import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Starknet Rider",
    short_name: "Starknet Rider",
    description: "A driving game on live ETH, STRK and wrapped Bitcoin prices on Starknet.",
    start_url: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#0c0c4f",
    theme_color: "#0c0c4f",
    icons: [
      { src: "/icons/192", sizes: "192x192", type: "image/png" },
      { src: "/icons/512", sizes: "512x512", type: "image/png" },
      { src: "/icons/512", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
