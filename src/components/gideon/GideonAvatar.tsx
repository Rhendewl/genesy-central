"use client";

import Image from "next/image";
import type { CSSProperties } from "react";
import { cn } from "@/lib/utils";
import "./gideon-avatar.css";

// ─────────────────────────────────────────────────────────────────────────────
// GideonAvatar
//
// Avatar do Gideon, o assistente de diagnósticos (visível só para
// administradores). Círculo com um arco de luz branca girando devagar no
// contorno. Usado no botão flutuante (56 px), no cabeçalho do painel (28 px) e
// ao lado das mensagens do assistente (24 px).
// ─────────────────────────────────────────────────────────────────────────────

interface GideonAvatarProps {
  /** Diâmetro em px. Padrão 56 (botão flutuante). */
  size?: number;
  /** Duração de uma volta do arco, em segundos. Padrão 6. */
  speed?: number;
  /** Texto alternativo; passe "" quando houver um rótulo ao lado. */
  alt?: string;
  className?: string;
}

export function GideonAvatar({ size = 56, speed = 6, alt = "Gideon", className }: GideonAvatarProps) {
  const line = size >= 40 ? 1.5 : 1;
  const style = {
    "--gideon-size": `${size}px`,
    "--gideon-line": `${line}px`,
    "--gideon-gap": `${size >= 40 ? 2 : 1.5}px`,
    "--gideon-speed": `${speed}s`,
  } as CSSProperties;

  return (
    <span className={cn("gideon-avatar", className)} style={style}>
      <span className="gideon-avatar__glow" aria-hidden="true" />
      <span className="gideon-avatar__track" aria-hidden="true" />
      <span className="gideon-avatar__ring" aria-hidden="true" />
      <Image
        src="/gideon/avatar.webp"
        alt={alt}
        width={size}
        height={size}
        className="gideon-avatar__img"
        priority={size >= 40}
      />
    </span>
  );
}
