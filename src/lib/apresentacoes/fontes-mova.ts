import { Cormorant_Garamond, Jost } from "next/font/google";

// Fontes da apresentação do Mova (identidade do book: serifa clássica nos
// títulos e sans geométrica leve no texto). preload: false — só a apresentação
// do Mova usa; nas outras o navegador não baixa nada.
const serifa = Cormorant_Garamond({ subsets: ["latin"], variable: "--font-mv-serif", display: "swap", weight: ["400", "500"], style: ["normal", "italic"], preload: false });
const sans = Jost({ subsets: ["latin"], variable: "--font-mv-sans", display: "swap", weight: ["300", "400", "500"], preload: false });

export const movaFontes = `${serifa.variable} ${sans.variable}`;
