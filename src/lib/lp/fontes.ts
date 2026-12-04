import { Bricolage_Grotesque, Cormorant_Garamond, Outfit } from "next/font/google";

// Fontes de título das landing pages, uma por modelo: geométrica leve
// (Lançamento), serifa clássica (Alto padrão) e grotesca pesada (Oferta
// direta). O texto corrido usa a fonte padrão do app.
// preload: false — só uma das três é usada em cada página; sem o preload o
// navegador baixa apenas a que aparece, e o texto já surge na hora com a fonte
// de reserva ajustada (display: swap).
const geometrica = Outfit({ subsets: ["latin"], variable: "--lp-geometrica", display: "swap", weight: ["300", "500", "600"], preload: false });
const serifa = Cormorant_Garamond({ subsets: ["latin"], variable: "--lp-serifa", display: "swap", weight: ["500"], style: ["normal", "italic"], preload: false });
const grotesca = Bricolage_Grotesque({ subsets: ["latin"], variable: "--lp-grotesca", display: "swap", weight: ["700", "800"], preload: false });

export const lpFontes = `${geometrica.variable} ${serifa.variable} ${grotesca.variable}`;
