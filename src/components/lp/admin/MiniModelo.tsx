import type { LpModelo } from "@/lib/lp/types";

/** Miniatura esquemática de cada modelo (para escolher sem abrir). */
export function MiniModelo({ modelo, cor }: { modelo: LpModelo; cor: string }) {
  const b = (estilo: React.CSSProperties) => <span style={{ display: "block", borderRadius: 2, ...estilo }} />;
  if (modelo === "alto_padrao") {
    return (
      <div className="flex h-full w-full bg-white">
        <div className="flex w-[42%] flex-col justify-center gap-1.5 p-3">
          {b({ width: 18, height: 2, background: cor })}
          {b({ width: "90%", height: 7, background: "#1c1b19" })}
          {b({ width: "70%", height: 7, background: "#1c1b19" })}
          {b({ width: "80%", height: 3, background: "#c9c5bd", marginTop: 2 })}
          {b({ width: 36, height: 10, background: "#1c1b19", marginTop: 4, borderRadius: 1 })}
        </div>
        <div className="flex-1" style={{ background: "linear-gradient(135deg,#d8d2c6,#a59c8c)" }} />
      </div>
    );
  }
  if (modelo === "oferta") {
    return (
      <div className="flex h-full w-full flex-col items-center px-4 pt-3" style={{ background: cor }}>
        {b({ width: "86%", height: 9, background: "#fff" })}
        {b({ width: "64%", height: 9, background: "#fff", marginTop: 4 })}
        <div className="mt-2 flex w-[86%] gap-1">
          {[0, 1, 2].map((i) => (
            <span key={i} className="h-3 flex-1 rounded-sm" style={{ background: "rgba(255,255,255,.28)" }} />
          ))}
        </div>
        <div className="mt-2 w-[86%] flex-1 rounded-t-md bg-white p-2">
          {b({ width: "60%", height: 4, background: "#0f1614" })}
          {b({ width: "100%", height: 8, border: "1px solid #d5dad6", marginTop: 5 })}
          {b({ width: "100%", height: 8, border: "1px solid #d5dad6", marginTop: 3 })}
        </div>
      </div>
    );
  }
  return (
    <div className="flex h-full w-full flex-col" style={{ background: "linear-gradient(120deg,#0b100f 30%,#3d4a45)" }}>
      <div className="flex flex-1 items-end gap-2 p-3">
        <div className="flex flex-1 flex-col gap-1.5">
          {b({ width: 26, height: 5, background: cor, borderRadius: 4 })}
          {b({ width: "92%", height: 8, background: "#fff" })}
          {b({ width: "66%", height: 8, background: "#fff" })}
          {b({ width: "80%", height: 3, background: "rgba(255,255,255,.55)" })}
        </div>
        <div className="w-[34%] rounded bg-white p-1.5">
          {b({ width: "70%", height: 3, background: "#0f1614" })}
          {b({ width: "100%", height: 6, border: "1px solid #d5dad6", marginTop: 4 })}
          {b({ width: "100%", height: 6, border: "1px solid #d5dad6", marginTop: 2 })}
          {b({ width: "100%", height: 7, background: cor, marginTop: 3 })}
        </div>
      </div>
      <div className="flex gap-3 px-3 py-1.5" style={{ background: "#0f1614" }}>
        {[0, 1, 2, 3].map((i) => (
          <span key={i} className="h-2 flex-1 rounded-sm" style={{ background: "rgba(255,255,255,.75)" }} />
        ))}
      </div>
    </div>
  );
}
