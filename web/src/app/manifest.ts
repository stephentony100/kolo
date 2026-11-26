import type { MetadataRoute } from "next";
import { APP_NAME } from "@kolo/shared";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: `${APP_NAME}: save into US stocks`,
    short_name: APP_NAME,
    description: "Savings circles and goals that buy tokenized US stocks on Base.",
    start_url: "/",
    display: "standalone",
    background_color: "#f5f6fb",
    theme_color: "#232f80",
    icons: [
      { src: "/icons/192", sizes: "192x192", type: "image/png" },
      { src: "/icons/512", sizes: "512x512", type: "image/png" },
      { src: "/icons/512", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
