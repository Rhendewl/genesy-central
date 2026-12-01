// Converte o link colado pelo admin no endereço de incorporação do player.
// Aceita YouTube (inclusive não listado e Shorts), Vimeo, Panda Video,
// Bunny Stream, Loom, Wistia e Google Drive. Links que já são de embed
// passam direto; qualquer outro https vira o próprio iframe.

export type VideoProvider =
  | "youtube"
  | "vimeo"
  | "panda"
  | "bunny"
  | "loom"
  | "wistia"
  | "drive"
  | "outro";

export interface VideoEmbed {
  provider: VideoProvider;
  embedUrl: string;
}

function parseUrl(raw: string): URL | null {
  const value = raw.trim();
  if (!value) return null;
  try {
    const url = new URL(/^https?:\/\//i.test(value) ? value : `https://${value}`);
    if (url.protocol !== "https:" && url.protocol !== "http:") return null;
    return url;
  } catch {
    return null;
  }
}

function youtubeId(url: URL): string | null {
  const host = url.hostname.replace(/^www\.|^m\./, "");
  if (host === "youtu.be") return url.pathname.split("/")[1] || null;
  if (host === "youtube.com" || host === "youtube-nocookie.com") {
    if (url.pathname === "/watch") return url.searchParams.get("v");
    const match = url.pathname.match(/^\/(?:embed|shorts|live|v)\/([^/?#]+)/);
    if (match) return match[1];
  }
  return null;
}

export function resolveVideoEmbed(raw: string | null | undefined): VideoEmbed | null {
  if (!raw) return null;
  // Admin colou o código <iframe> inteiro: aproveita o src.
  const iframeSrc = raw.match(/<iframe[^>]+src=["']([^"']+)["']/i)?.[1];
  const url = parseUrl(iframeSrc ?? raw);
  if (!url) return null;
  const host = url.hostname.replace(/^www\./, "");

  const yt = youtubeId(url);
  if (yt && /^[\w-]{6,}$/.test(yt)) {
    return {
      provider: "youtube",
      embedUrl: `https://www.youtube-nocookie.com/embed/${yt}?rel=0&modestbranding=1&playsinline=1&enablejsapi=1`,
    };
  }

  if (host === "vimeo.com" || host === "player.vimeo.com") {
    if (host === "player.vimeo.com") return { provider: "vimeo", embedUrl: url.toString() };
    // vimeo.com/123456789 ou vimeo.com/123456789/abcdef (não listado com hash)
    const parts = url.pathname.split("/").filter(Boolean);
    const idIndex = parts.findIndex((part) => /^\d+$/.test(part));
    if (idIndex >= 0) {
      const id = parts[idIndex];
      const hash = parts[idIndex + 1] && /^[a-f0-9]+$/i.test(parts[idIndex + 1]) ? parts[idIndex + 1] : url.searchParams.get("h");
      const params = new URLSearchParams({ title: "0", byline: "0", portrait: "0" });
      if (hash) params.set("h", hash);
      return { provider: "vimeo", embedUrl: `https://player.vimeo.com/video/${id}?${params.toString()}` };
    }
  }

  if (host.endsWith("tv.pandavideo.com.br") || host.endsWith("pandavideo.com.br") || host.endsWith("pandavideo.com")) {
    return { provider: "panda", embedUrl: url.toString() };
  }

  if (host === "iframe.mediadelivery.net" || host === "player.mediadelivery.net") {
    const embed = new URL(url.toString());
    embed.hostname = "iframe.mediadelivery.net";
    embed.pathname = embed.pathname.replace(/^\/play\//, "/embed/");
    return { provider: "bunny", embedUrl: embed.toString() };
  }

  if (host === "loom.com") {
    const id = url.pathname.match(/^\/(?:share|embed)\/([\w-]+)/)?.[1];
    if (id) return { provider: "loom", embedUrl: `https://www.loom.com/embed/${id}` };
  }

  if (host.endsWith("wistia.com") || host.endsWith("wistia.net")) {
    const id = url.pathname.match(/\/(?:medias|iframe)\/([\w]+)/)?.[1];
    if (id) return { provider: "wistia", embedUrl: `https://fast.wistia.net/embed/iframe/${id}` };
  }

  if (host === "drive.google.com") {
    const id = url.pathname.match(/\/file\/d\/([^/]+)/)?.[1] ?? url.searchParams.get("id");
    if (id) return { provider: "drive", embedUrl: `https://drive.google.com/file/d/${id}/preview` };
  }

  if (url.protocol !== "https:") return null;
  return { provider: "outro", embedUrl: url.toString() };
}

export const VIDEO_PROVIDER_LABELS: Record<VideoProvider, string> = {
  youtube: "YouTube",
  vimeo: "Vimeo",
  panda: "Panda Video",
  bunny: "Bunny Stream",
  loom: "Loom",
  wistia: "Wistia",
  drive: "Google Drive",
  outro: "Player externo",
};
