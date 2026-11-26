import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  transpilePackages: ["@kolo/shared"],
  reactStrictMode: true,
  // The Base Account SDK's Node entry pulls in @coinbase/cdp-sdk and its optional x402/Solana deps.
  // The wallet only ever runs in the browser, so keep these out of the server bundle.
  serverExternalPackages: ["@base-org/account", "@coinbase/cdp-sdk"],
};

export default nextConfig;
