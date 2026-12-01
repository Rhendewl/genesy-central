import type { Metadata, Viewport } from "next";
import { Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";
import "./calendar.css";
import { Providers }        from "@/components/layout/Providers";
import { AuthLayout }       from "@/components/layout/AuthLayout";
import { PlatformLoader }   from "@/components/layout/PlatformLoader";
import { PwaRegistration }  from "@/components/layout/PwaRegistration";

const jakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  variable: "--font-sans",
  display: "swap",
  weight: ["400", "500", "600", "700", "800"],
});

export const viewport: Viewport = {
  viewportFit: "cover",
  themeColor: "#000000",
};

export const metadata: Metadata = {
  title: "Genesy",
  description: "Plataforma operacional integrada: CRM, Financeiro e Tráfego Pago",
  manifest: "/manifest.json",
  // Ícones gerados um a um a partir do original (nítidos em 16/32/48 px).
  // O ?v= força o navegador a trocar o favicon antigo guardado em cache.
  icons: {
    icon: [
      { url: "/icons/favicon-32.png?v=3", sizes: "32x32", type: "image/png" },
      { url: "/icons/favicon-16.png?v=3", sizes: "16x16", type: "image/png" },
      { url: "/icons/favicon-48.png?v=3", sizes: "48x48", type: "image/png" },
      { url: "/icons/icon-192.png?v=3", sizes: "192x192", type: "image/png" },
    ],
    shortcut: "/favicon.ico?v=3",
    apple: "/apple-touch-icon.png?v=3",
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="pt-BR" suppressHydrationWarning>
      <head>
        {/* Aplica o tema salvo antes do primeiro paint — evita flash de tema errado */}
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){try{var t=localStorage.getItem("genesy-theme");document.documentElement.className=(t==="light"?"light":"dark");}catch(e){document.documentElement.className="dark";}})();`,
          }}
        />
      </head>
      <body className={`${jakarta.variable} font-sans antialiased`}>
        {/* SVG gradient defs for icon gradient — referenced globally via url(#icon-gradient) */}
        <svg aria-hidden="true" focusable="false" style={{ position: "absolute", width: 0, height: 0, overflow: "hidden" }}>
          <defs>
            <linearGradient id="icon-gradient" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#ffffff" />
              <stop offset="100%" stopColor="#9a9a9a" />
            </linearGradient>
          </defs>
        </svg>
        <PwaRegistration />
        <PlatformLoader />
        <Providers>
          <AuthLayout>{children}</AuthLayout>
        </Providers>
      </body>
    </html>
  );
}
