import { ImageResponse } from "next/og";

// App icon: the kolo (clay money box) reduced to its slot and belly, in adire indigo.
export async function GET(_req: Request, { params }: { params: Promise<{ size: string }> }) {
  const s = Number((await params).size) === 192 ? 192 : 512;
  return new ImageResponse(
    (
      <div style={{ width: s, height: s, display: "flex", alignItems: "center", justifyContent: "center", background: "#232f80" }}>
        <div
          style={{
            width: s * 0.56,
            height: s * 0.5,
            borderRadius: s * 0.28,
            background: "#e9a93b",
            display: "flex",
            alignItems: "flex-start",
            justifyContent: "center",
            paddingTop: s * 0.09,
          }}
        >
          <div style={{ width: s * 0.2, height: s * 0.045, borderRadius: s, background: "#232f80" }} />
        </div>
      </div>
    ),
    { width: s, height: s },
  );
}
