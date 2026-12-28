import { randomUUID } from "node:crypto";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
  ? new URL(process.env.NEXT_PUBLIC_SUPABASE_URL)
  : null;

/** @type {import('next').NextConfig} */
const nextConfig = {
  distDir: process.env.NEXT_BUILD_DIR || ".next",
  env: {
    NEXT_PUBLIC_APP_VERSION: [process.env.VERCEL_DEPLOYMENT_ID, process.env.VERCEL_URL, process.env.VERCEL_GIT_COMMIT_SHA]
      .map((value) => value?.trim()).find(Boolean)
      || (process.env.NODE_ENV === "production" ? randomUUID() : "development"),
  },
  // Tipos e lint são conferidos no GitHub a cada PR (.github/workflows/checagem.yml),
  // não no build do servidor: era a fase que estourava a memória da VPS no deploy.
  typescript: { ignoreBuildErrors: true },
  eslint: { ignoreDuringBuilds: true },
  // lucide-react 1.x ships .mjs icon files; SWC loader needs .mjs support
  transpilePackages: ["lucide-react"],
  // unpdf (leitura de PDF dos documentos da IA) e tesseract.js (OCR dos criativos, com worker e
  // arquivos de idioma próprios) rodam direto do node_modules, sem passar pelo webpack.
  experimental: { serverComponentsExternalPackages: ["unpdf", "tesseract.js"] },
  images: {
    formats: ["image/avif", "image/webp"],
    minimumCacheTTL: 86400,
    remotePatterns: [
      {
        protocol: "https",
        hostname: "**.supabase.co",
        pathname: "/storage/v1/object/public/**",
      },
      ...(supabaseUrl?.protocol === "https:" ? [{
        protocol: "https",
        hostname: supabaseUrl.hostname,
        port: supabaseUrl.port,
        pathname: "/storage/v1/object/public/**",
      }] : []),
    ],
  },
  webpack: (config) => {
    // Allow webpack 5 to resolve .mjs imports from ESM packages in node_modules
    config.module.rules.push({
      test: /\.mjs$/,
      include: /node_modules/,
      type: "javascript/auto",
    });
    return config;
  },
};

export default nextConfig;
