import type { Metadata } from "next";
import { createPublicClient, http } from "viem";
import { koloCirclesAbi, APP_NAME } from "@kolo/shared";
import { chain, CONTRACTS, RPC_URL } from "@/lib/chain";
import { CircleScreen } from "./CircleScreen";

type Props = { params: Promise<{ id: string }> };

function parseId(raw: string): bigint | undefined {
  return /^\d{1,12}$/.test(raw) ? BigInt(raw) : undefined;
}

// Rich link previews for WhatsApp / Telegram invites.
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const id = parseId((await params).id);
  if (id === undefined) return { title: "Circle not found" };
  try {
    const client = createPublicClient({ chain, transport: http(RPC_URL) });
    const name = await client.readContract({
      address: CONTRACTS.circles,
      abi: koloCirclesAbi,
      functionName: "circleName",
      args: [id],
    });
    if (!name) return { title: "Circle not found" };
    const title = `Join “${name}” on ${APP_NAME}`;
    const description = "A savings circle whose payouts are tokenized US stocks. Stocks can go down as well as up.";
    return { title, description, openGraph: { title, description } };
  } catch {
    return { title: `Join a circle on ${APP_NAME}` };
  }
}

export default async function Page({ params }: Props) {
  const raw = (await params).id;
  return <CircleScreen idParam={raw} />;
}
