import { createPublicClient, createWalletClient, http, type Address } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { base } from "viem/chains";
import { Attribution } from "ox/erc8021";
import { config } from "./config.ts";

export const dataSuffix = Attribution.toDataSuffix({ codes: [config.builderCode] });

export const publicClient = createPublicClient({ chain: base, transport: http(config.rpcUrl) });

const account = config.executorKey ? privateKeyToAccount(config.executorKey) : config.executorUnlocked!;

/** Every agent transaction carries the Builder Code (ERC-8021) via the client-level dataSuffix. */
export const walletClient = createWalletClient({
  chain: base,
  transport: http(config.rpcUrl),
  account,
  dataSuffix,
});

export const executorAddress: Address = typeof account === "string" ? account : account.address;
