"use client";

import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { LOCAL_ACCOUNT_LIST, localAccountIndex } from "@/lib/wagmi";
import { RPC_URL } from "@/lib/chain";
import { shortAddress } from "@/lib/format";

/** Local-fork only: switch the mock wallet between anvil accounts and move chain time forward. */
export function DevBar() {
  const [idx, setIdx] = useState(localAccountIndex);
  const qc = useQueryClient();

  async function rpc(method: string, params: unknown[]) {
    await fetch(RPC_URL, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
    });
  }
  async function warp(days: number) {
    await rpc("evm_increaseTime", [Math.round(days * 86400)]);
    await rpc("evm_mine", []);
    await qc.invalidateQueries();
  }
  function switchTo(i: number) {
    try {
      localStorage.setItem("kolo.devAccount", String(i));
    } catch {}
    setIdx(i);
    location.reload();
  }

  return (
    <div className="flex flex-wrap items-center gap-2 bg-[#0b0f2e] px-3 py-1.5 text-xs text-white/80">
      <span className="font-bold text-gold">local fork</span>
      <label className="flex items-center gap-1">
        as
        <select
          value={idx}
          onChange={(e) => switchTo(Number(e.target.value))}
          className="rounded bg-white/10 px-1 py-0.5 text-xs text-white"
          style={{ fontSize: 12 }}
        >
          {LOCAL_ACCOUNT_LIST.map((a, i) => (
            <option key={a} value={i} className="text-[#0b0f2e]">
              dev {i} {shortAddress(a)}
            </option>
          ))}
        </select>
      </label>
      <button onClick={() => warp(1)} className="rounded bg-white/10 px-2 py-0.5" style={{ fontSize: 12 }}>
        +1 day
      </button>
      <button onClick={() => warp(7)} className="rounded bg-white/10 px-2 py-0.5" style={{ fontSize: 12 }}>
        +1 week
      </button>
    </div>
  );
}
