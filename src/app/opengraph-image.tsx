import { ImageResponse } from "next/og";

export const alt = "Sabrina AI: Rebalance your private fund portfolio in seconds";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OgImage() {
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", background: "#090b10", color: "#f3f5fa", padding: 72 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 16, fontSize: 36 }}>
          <div style={{ width: 52, height: 52, borderRadius: 14, background: "#4a72f5", color: "#f4f7fc", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 34 }}>S</div>
          Sabrina
        </div>
        <div style={{ display: "flex", flexDirection: "column", fontSize: 84, lineHeight: 1.05, letterSpacing: -2 }}>
          <span>Rebalance your private fund</span>
          <span>portfolio <span style={{ color: "#4a72f5", marginLeft: 20 }}>in seconds.</span></span>
        </div>
        <div style={{ fontSize: 28, color: "#3b4560" }}>Ranked, explainable secondary-sale strategies.</div>
      </div>
    ),
    size,
  );
}
