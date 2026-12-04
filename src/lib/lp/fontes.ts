import { Bricolage_Grotesque, Fraunces } from "next/font/google";

// Fontes de título das landing pages: grotesca (Lançamento e Oferta direta) e
// serifa (Alto padrão). O texto corrido usa a fonte padrão do app.
const grotesca = Bricolage_Grotesque({ subsets: ["latin"], variable: "--lp-grotesca", display: "swap", weight: ["700", "800"] });
const serifa = Fraunces({ subsets: ["latin"], variable: "--lp-serifa", display: "swap", weight: ["400"], style: ["normal", "italic"] });

export const lpFontes = `${grotesca.variable} ${serifa.variable}`;
