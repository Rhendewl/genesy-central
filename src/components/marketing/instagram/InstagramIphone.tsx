"use client";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Bookmark, Camera, ChevronLeft, ChevronRight, Clapperboard, Ellipsis, Heart, House, MessageCircle, Music, Search, Send, Signal, SquarePlus, Upload, Wifi } from "lucide-react";
import type { InstagramStudioFormat, StudioImageRatio } from "@/lib/marketing/instagram-studio";

const L = 324, A = 669;
const PROPORCAO: Record<StudioImageRatio, string> = { square: "1 / 1", portrait: "4 / 5", landscape: "1.91 / 1" };

/** Prévia num iPhone com a interface do Instagram (Reels, Story ou feed), escalada pra caber no espaço. */
export function InstagramIphone({ username, avatar, format, caption, assets, ratio = "portrait", onEscolher }: {
  username: string; avatar?: string | null; format: InstagramStudioFormat; caption: string; assets: { url: string; type: string }[]; ratio?: StudioImageRatio; onEscolher?: () => void;
}) {
  const palco = useRef<HTMLDivElement>(null);
  const [escala, setEscala] = useState(0.8);
  const [i, setI] = useState(0);
  useEffect(() => setI(0), [assets.length, format]);
  useLayoutEffect(() => {
    const el = palco.current; if (!el) return;
    const medir = () => { const w = el.clientWidth, h = el.clientHeight; if (w && h) setEscala(Math.min(h / A, w / L, 1) * 0.9); };
    medir();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(medir); ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const nome = username || "seu_perfil";
  const foto = avatar ? <img src={avatar} alt="" /> : <span className="iph-inicial">{nome.slice(0, 1).toUpperCase()}</span>;
  const atual = assets[Math.min(i, Math.max(0, assets.length - 1))];
  const vertical = format === "reel" || format === "story";
  const primeira = caption.split("\n")[0];
  const midia = (cls: string) => atual
    ? atual.type.startsWith("video/") ? <video key={atual.url} className={cls} src={atual.url} autoPlay muted loop playsInline /> : <img key={atual.url} className={cls} src={atual.url} alt="" />
    : <button type="button" className={`${cls} iph-vazio`} onClick={onEscolher}><Upload size={26} /><span>{format === "reel" ? "Toque ou arraste o vídeo" : format === "story" ? "Toque ou arraste a mídia" : "Toque ou arraste a imagem"}</span></button>;
  const tab = <div className="iph-tab"><House /><Search /><SquarePlus /><Clapperboard /><span className="iph-eu">{foto}</span></div>;

  return <div ref={palco} className="iph-palco">
    <div className="iph-enc" style={{ width: L * escala, height: A * escala }}>
      <div className="iph" style={{ transform: `scale(${escala})` }}>
        <span className="iph-bt a" /><span className="iph-bt b" /><span className="iph-bt c" /><span className="iph-bt d" /><span className="iph-bt e" />
        <div className="iph-tela">
          <span className="iph-ilha" />
          <div className="iph-sb"><span>9:41</span><span className="iph-sb-dir"><Signal /><Wifi /><span className="iph-bat"><i /></span></span></div>
          {vertical ? <>
            <div className="iph-rl-midia">{midia("iph-cheio")}</div>
            <div className="iph-rl-sombra" />
            {format === "story" ? <>
              <div className="iph-st-barras">{(assets.length ? assets : [null]).map((_, k) => <i key={k} className={k <= i ? "on" : ""} />)}</div>
              <div className="iph-st-user">{foto}<b>{nome}</b><small>agora</small><Ellipsis /></div>
              <div className="iph-st-baixo"><span>Enviar mensagem</span><Heart /><Send /></div>
            </> : <>
              <div className="iph-rl-top"><span>Reels</span><Camera /></div>
              <div className="iph-rl-dir"><div><Heart /><span>0</span></div><div><MessageCircle /><span>0</span></div><div><Send /><span>0</span></div><div><Ellipsis /></div><span className="iph-rl-audio">{foto}</span></div>
              <div className="iph-rl-baixo">
                <div className="iph-rl-user">{foto}<b>{nome}</b><span>Seguir</span></div>
                <div className="iph-rl-leg">{primeira || <em>sua legenda aparece aqui</em>}{caption.length > 70 && <em> … mais</em>}</div>
                <div className="iph-rl-aud"><Music />{nome} · Áudio original</div>
              </div>
              {tab}
            </>}
          </> : <>
            <div className="iph-fd">
              <div className="iph-fd-top"><span>Instagram</span><span><Heart /><Send /></span></div>
              <div className="iph-fd-hd"><span className="iph-anel">{foto}</span><b>{nome}</b><Ellipsis /></div>
              <div className="iph-fd-img" style={{ aspectRatio: PROPORCAO[ratio] }}>
                {midia("iph-cheio")}
                {assets.length > 1 && <>
                  <span className="iph-fd-cont">{i + 1}/{assets.length}</span>
                  {i > 0 && <button type="button" className="iph-seta esq" aria-label="Imagem anterior" onClick={() => setI((v) => v - 1)}><ChevronLeft /></button>}
                  {i < assets.length - 1 && <button type="button" className="iph-seta dir" aria-label="Próxima imagem" onClick={() => setI((v) => v + 1)}><ChevronRight /></button>}
                </>}
              </div>
              <div className="iph-fd-ac"><Heart /><MessageCircle /><Send />{assets.length > 1 && <span className="iph-fd-pts">{assets.map((_, k) => <i key={k} className={k === i ? "on" : ""} />)}</span>}<Bookmark /></div>
              <div className="iph-fd-leg"><b>{nome}</b>{caption ? caption : <em>sua legenda aparece aqui</em>}</div>
              <div className="iph-fd-hora">Agora</div>
            </div>
            {tab}
          </>}
          <span className="iph-home" />
        </div>
      </div>
    </div>
  </div>;
}
