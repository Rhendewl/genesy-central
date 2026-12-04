import { Bricolage_Grotesque, Gilda_Display, Outfit } from "next/font/google";

// Fontes de título das landing pages, uma por modelo: geométrica leve
// (Lançamento), serifa de títulos (Alto padrão) e grotesca pesada (Oferta
// direta). O texto corrido usa a fonte padrão do app.
// preload: false — só uma das três é usada em cada página; sem o preload o
// navegador baixa apenas a que aparece, e o texto já surge na hora com a fonte
// de reserva ajustada (display: swap).
const geometrica = Outfit({ subsets: ["latin"], variable: "--lp-geometrica", display: "swap", weight: ["300", "500", "600"], preload: false });
// Gilda Display: serifa elegante com algarismos alinhados e legíveis (preço,
// metragem e ano não podem ficar miúdos como nas garaldes de texto).
const serifa = Gilda_Display({ subsets: ["latin"], variable: "--lp-serifa", display: "swap", weight: ["400"], preload: false });
const grotesca = Bricolage_Grotesque({ subsets: ["latin"], variable: "--lp-grotesca", display: "swap", weight: ["700", "800"], preload: false });

export const lpFontes = `${geometrica.variable} ${serifa.variable} ${grotesca.variable}`;
