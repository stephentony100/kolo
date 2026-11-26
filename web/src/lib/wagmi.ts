import { createConfig, http, cookieStorage, createStorage } from "wagmi";
import { baseAccount, injected, mock } from "wagmi/connectors";
import { APP_NAME } from "@kolo/shared";
import { chain, IS_LOCAL, RPC_URL } from "./chain";
import { DATA_SUFFIX } from "./attribution";

// anvil's unlocked dev accounts (local fork only). Account 1 is the executor, so it is left out.
const LOCAL_ACCOUNTS = [
  "0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266",
  "0x3C44CdDdB6a900fa2b585dd299e03d12FA4293BC",
  "0x90F79bf6EB2c4f870365E785982E1f101E93b906",
  "0x15d34AAf54267DB7D7c367839AAf71A00a2C6A65",
] as const;

const PAYMASTER_URL = process.env.NEXT_PUBLIC_PAYMASTER_URL;

/** Which local dev account the mock wallet uses (switchable from the dev bar). */
export function localAccountIndex(): number {
  if (typeof window === "undefined") return 0;
  try {
    return Number(window.localStorage.getItem("kolo.devAccount") ?? 0) % LOCAL_ACCOUNTS.length;
  } catch {
    return 0;
  }
}

export const LOCAL_ACCOUNT_LIST = LOCAL_ACCOUNTS;

/** The mock wallet forgets its connection on reload; remember it so dev sessions survive navigation. */
export const DEV_CONNECTED_KEY = "kolo.devConnected";
function devConnected(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.localStorage.getItem(DEV_CONNECTED_KEY) === "1";
  } catch {
    return false;
  }
}

function connectors() {
  if (IS_LOCAL) {
    const i = localAccountIndex();
    const ordered = [LOCAL_ACCOUNTS[i], ...LOCAL_ACCOUNTS.filter((_, j) => j !== i)] as const;
    return [mock({ accounts: ordered as unknown as readonly [`0x${string}`, ...`0x${string}`[]], features: { reconnect: true, defaultConnected: devConnected() } })];
  }
  return [
    // Passkey smart wallet: the default "Create account" path.
    baseAccount({
      appName: APP_NAME,
      appLogoUrl: "/icons/512",
      // Second layer of attribution: the smart wallet appends this to its executeBatch calldata.
      preference: DATA_SUFFIX ? { attribution: { dataSuffix: DATA_SUFFIX } } : undefined,
      paymasterUrls: PAYMASTER_URL ? { [chain.id]: PAYMASTER_URL } : undefined,
    }),
    // "I already have a wallet" (Coinbase Wallet in-app browser, other injected wallets).
    injected(),
  ];
}

export const wagmiConfig = createConfig({
  chains: [chain],
  connectors: connectors(),
  transports: { [chain.id]: http(RPC_URL) },
  ssr: true,
  storage: createStorage({ storage: cookieStorage }),
});

declare module "wagmi" {
  interface Register {
    config: typeof wagmiConfig;
  }
}
