import { Instrument_Serif, Jost } from "next/font/google";

// Fontes da apresentação do Mova: Instrument Serif nos títulos (serifa de
// display com personalidade, regular e itálica) e Jost leve no texto.
// preload: false — só a apresentação do Mova usa.
const serifa = Instrument_Serif({ subsets: ["latin"], variable: "--font-mv-serif", display: "swap", weight: "400", style: ["normal", "italic"], preload: false });
const sans = Jost({ subsets: ["latin"], variable: "--font-mv-sans", display: "swap", weight: ["300", "400", "500"], preload: false });

export const movaFontes = `${serifa.variable} ${sans.variable}`;
