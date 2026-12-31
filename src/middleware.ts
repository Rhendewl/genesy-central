import { crmNotificationAfterLogin } from "@/lib/crm/notification-url";
import { isMembrosHost, MEMBROS_PATH_PREFIX } from "@/lib/membros/host";
import { AOVIVO_PATH_PREFIX, isAoVivoHost } from "@/lib/aovivo/host";
import { LP_PATH_PREFIX, isLpHost } from "@/lib/lp/host";
import { ROTA_ACESSO_PAUSADO, situacaoDeAcesso } from "@/lib/acesso-pausado";
import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

// ─────────────────────────────────────────────────────────────────────────────
// Auth Middleware
// Protects all routes except /auth
// Refreshes session tokens automatically (Supabase SSR requirement)
// ─────────────────────────────────────────────────────────────────────────────

// Accessible without login
// api/cron/ é chamada pelo pg_cron do Supabase (sem cookie de sessão) — a
// própria rota valida o header X-Cron-Secret, então fica de fora do
// middleware de auth por sessão, como api/meta/webhook.
const PUBLIC_ROUTES = [
  "/assinar/",
  "/api/public/assinaturas/",
  "/simular/",
  "/api/public/calculadora/",
  "/auth",
  "/data-deletion",
  "/privacy-policy",
  "/brand/",
  "/portal/",
  "/api/portal/",
  "/convite/",
  "/api/invite/",
  "/api/version",
  "/api/leads",
  "/form/",
  "/api/form/",
  "/analise-comercial/",
  "/coleta/",
  "/venda/",
  "/api/public/vgv/",
  "/api/commercial-collections/",
  "/agendar/",
  "/api/agendar/",
  "/api/google-calendar/callback",
  "/api/marketing/instagram/webhook",
  // Central do WhatsApp: webhook da API oficial da Meta — a rota valida a assinatura
  // (X-Hub-Signature-256). Não inclui as rotas do painel (/api/whatsapp-central).
  "/api/whatsapp-central/webhook",
  // Link de convite para outra pessoa conectar a agenda dela: a rota confere o
  // token guardado em wa_agenda_config (uso único, com validade).
  "/api/whatsapp-central/agenda/convite/",
  "/api/cron/",
  // Coleta pública do site institucional (sessões, eventos e leads) — CORS
  // controlado em src/lib/site-analytics.ts. Não inclui /api/site-analytics.
  "/api/site/",
  "/api/conversas/webhook/",
  // Agentes de IA (Alfred, Bruce) reportando à Esteira — a rota valida o
  // segredo ESTEIRA_AGENT_SECRET. Não inclui as rotas do painel (/api/esteira).
  "/api/esteira/agente/",
  // Servidor dos agentes buscando pedidos do Gideon e devolvendo respostas — a rota
  // valida o mesmo segredo da Esteira. Não inclui as rotas do chat (/api/gideon).
  "/api/gideon/agente/",
  // Agentes respondendo na conversa da plataforma — valida o segredo da Esteira.
  // Não inclui as rotas do painel (/api/agentes/mensagens).
  "/api/agentes/agente/",
  // Conector MCP da plataforma (Alfred, Bruce e claude.ai) — a rota valida o
  // segredo GENESY_MCP_SECRET (cabeçalho Bearer ou chave no caminho).
  "/api/mcp",
  "/api/crm/conversation-intelligence/webhook",
  // Ao Vivo: página pública (inscrição e sala) e as rotas dela. O acesso à
  // sala é pelo token pessoal da inscrição, conferido em cada rota.
  "/assista/",
  "/api/assista/",
  // Landing pages: página pública e as rotas dela (cadastro e contagem de
  // visita). Não inclui as rotas do painel (/api/landing-pages).
  "/lp/",
  "/api/lp/",
  // Apresentações pelo link público (token na URL; a rota valida).
  "/apresentar/",
  "/api/public/apresentacoes/",
];
// Redirect authenticated users away from these (login page only)
const AUTH_REDIRECT_ROUTES = ["/auth"];
const PUBLIC_SHARE_ROUTES = ["/assinar/", "/simular/", "/portal/", "/form/", "/analise-comercial/", "/coleta/", "/agendar/", "/venda/", "/apresentar/"];
const PUBLIC_SHARE_API_ROUTES = ["/api/public/assinaturas/", "/api/public/calculadora/", "/api/portal/", "/api/form/", "/api/commercial-collections/", "/api/agendar/", "/api/public/vgv/", "/api/public/apresentacoes/"];

// ─────────────────────────────────────────────────────────────────────────────
// Área de membros (membros.genesycompany.com)
// As páginas vivem em /membros; no subdomínio elas aparecem sem o prefixo.
// O login do aluno é separado da equipe: aqui só renovamos a sessão, e cada
// página/rota confere se o usuário é aluno ativo (src/lib/membros/server.ts).
// ─────────────────────────────────────────────────────────────────────────────
async function membrosHostMiddleware(request: NextRequest) {
  const pathname = request.nextUrl.pathname;

  // Arquivos estáticos da pasta public (manifest, sw.js, imagens).
  if (/\.[a-z0-9]+$/i.test(pathname) && !pathname.startsWith("/api/")) {
    return NextResponse.next();
  }

  if (pathname.startsWith("/api/") && !pathname.startsWith("/api/membros/aluno/")) {
    return NextResponse.json({ error: "Não encontrado" }, { status: 404 });
  }

  // Endereço canônico sem o prefixo /membros.
  if (pathname === MEMBROS_PATH_PREFIX || pathname.startsWith(`${MEMBROS_PATH_PREFIX}/`)) {
    const url = request.nextUrl.clone();
    url.pathname = pathname.slice(MEMBROS_PATH_PREFIX.length) || "/";
    return NextResponse.redirect(url, 308);
  }

  const target = pathname.startsWith("/api/") ? null : request.nextUrl.clone();
  if (target) target.pathname = pathname === "/" ? MEMBROS_PATH_PREFIX : `${MEMBROS_PATH_PREFIX}${pathname}`;

  const build = () => (target ? NextResponse.rewrite(target, { request }) : NextResponse.next({ request }));
  let response = build();

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          response = build();
          cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        },
      },
    },
  );
  await supabase.auth.getUser();
  return response;
}

// ─────────────────────────────────────────────────────────────────────────────
// Ao Vivo (aovivo.genesycompany.com)
// As páginas vivem em /assista; no subdomínio aparecem sem o prefixo
// (/minha-aula e /s/<token>). Só as rotas /api/assista/ respondem aqui.
// ─────────────────────────────────────────────────────────────────────────────
function aoVivoHostMiddleware(request: NextRequest) {
  const pathname = request.nextUrl.pathname;
  if (/\.[a-z0-9]+$/i.test(pathname) && !pathname.startsWith("/api/")) return NextResponse.next();
  if (pathname.startsWith("/api/")) {
    return pathname.startsWith("/api/assista/") ? NextResponse.next() : NextResponse.json({ error: "Não encontrado" }, { status: 404 });
  }
  if (pathname === AOVIVO_PATH_PREFIX || pathname.startsWith(`${AOVIVO_PATH_PREFIX}/`)) {
    const url = request.nextUrl.clone();
    url.pathname = pathname.slice(AOVIVO_PATH_PREFIX.length) || "/";
    return NextResponse.redirect(url, 308);
  }
  const target = request.nextUrl.clone();
  target.pathname = pathname === "/" ? AOVIVO_PATH_PREFIX : `${AOVIVO_PATH_PREFIX}${pathname}`;
  return NextResponse.rewrite(target);
}

// ─────────────────────────────────────────────────────────────────────────────
// Landing pages (lp.genesycompany.com)
// As páginas vivem em /lp/<endereço>; no subdomínio aparecem sem o prefixo.
// Só as rotas /api/lp/ respondem aqui.
// ─────────────────────────────────────────────────────────────────────────────
function lpHostMiddleware(request: NextRequest) {
  const pathname = request.nextUrl.pathname;
  if (/\.[a-z0-9]+$/i.test(pathname) && !pathname.startsWith("/api/")) return NextResponse.next();
  if (pathname.startsWith("/api/")) {
    return pathname.startsWith("/api/lp/") ? NextResponse.next() : NextResponse.json({ error: "Não encontrado" }, { status: 404 });
  }
  if (pathname === LP_PATH_PREFIX || pathname.startsWith(`${LP_PATH_PREFIX}/`)) {
    const url = request.nextUrl.clone();
    url.pathname = pathname.slice(LP_PATH_PREFIX.length) || "/";
    return NextResponse.redirect(url, 308);
  }
  const target = request.nextUrl.clone();
  target.pathname = pathname === "/" ? LP_PATH_PREFIX : `${LP_PATH_PREFIX}${pathname}`;
  return NextResponse.rewrite(target);
}

export async function middleware(request: NextRequest) {
  const pathname = request.nextUrl.pathname;
  if (isLpHost(request.headers.get("x-forwarded-host") ?? request.nextUrl.hostname)) {
    return lpHostMiddleware(request);
  }
  if (isAoVivoHost(request.headers.get("x-forwarded-host") ?? request.nextUrl.hostname)) {
    return aoVivoHostMiddleware(request);
  }
  if (isMembrosHost(request.headers.get("x-forwarded-host") ?? request.nextUrl.hostname)) {
    return membrosHostMiddleware(request);
  }
  const isPublicRoute = PUBLIC_ROUTES.some((r) => pathname.startsWith(r));
  const isAuthRedirectRoute = AUTH_REDIRECT_ROUTES.some((r) => pathname.startsWith(r));
  const isPublicShareHost = request.nextUrl.hostname === "go.genesycompany.com";

  if (isPublicShareHost) {
    if (pathname === "/") {
      const landingUrl = request.nextUrl.clone();
      landingUrl.pathname = "/acesso-publico";
      return NextResponse.rewrite(landingUrl);
    }

    const isAllowedShareRoute = PUBLIC_SHARE_ROUTES.some((route) => pathname.startsWith(route));
    const isAllowedShareApi = PUBLIC_SHARE_API_ROUTES.some((route) => pathname.startsWith(route));
    if (!isAllowedShareRoute && !isAllowedShareApi) {
      const landingUrl = request.nextUrl.clone();
      landingUrl.pathname = "/";
      landingUrl.search = "";
      return NextResponse.redirect(landingUrl, 307);
    }
  }

  // Mantém o dashboard como superfície interna. Links públicos antigos seguem
  // funcionando, mas passam para o domínio de compartilhamento preservando
  // slug, query string e eventuais tokens de acesso.
  if (request.nextUrl.hostname === "dash.genesycompany.com" && PUBLIC_SHARE_ROUTES.some((route) => pathname.startsWith(route))) {
    const publicUrl = request.nextUrl.clone();
    publicUrl.hostname = "go.genesycompany.com";
    publicUrl.protocol = "https:";
    return NextResponse.redirect(publicUrl, 308);
  }

  // Rotas públicas não precisam criar o cliente Supabase nem inspecionar a
  // sessão. Isso reduz o trabalho no edge e permite cache de CDN no HTML dos
  // formulários. /auth continua abaixo para redirecionar usuários logados.
  if (isPublicRoute && !isAuthRedirectRoute) {
    return NextResponse.next();
  }

  let supabaseResponse = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value)
          );
          supabaseResponse = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options)
          );
        },
      },
    }
  );

  // getUser valida o JWT no servidor do Supabase. Depois, o perfil ativo é
  // conferido para impedir que contas desativadas ou removidas continuem
  // usando uma sessão antiga.
  const {
    data: { user },
  } = await supabase.auth.getUser();

  let hasActiveAccess = false;
  let isPaused = false;
  if (user) {
    const { data: profiles, error: profileError } = await supabase
      .from("user_profiles")
      .select("is_active, pausado_em")
      .eq("auth_user_id", user.id);
    const situacao = profileError ? "sem_acesso" : situacaoDeAcesso(profiles);
    hasActiveAccess = situacao === "ativo";
    isPaused = situacao === "pausado";

    if (!hasActiveAccess && !isPaused) {
      // Limpa os cookies no carregamento da página de login. Em uma rota
      // protegida, o redirecionamento chega aqui logo na requisição seguinte.
      await supabase.auth.signOut({ scope: "local" });
    }
  }

  // Acesso pausado: a sessão continua, mas só para a pessoa ver o aviso escolhido
  // pelo administrador. Leva junto os cookies renovados, senão a sessão cairia.
  if (isPaused && pathname !== ROTA_ACESSO_PAUSADO) {
    const resposta = pathname.startsWith("/api/")
      ? NextResponse.json({ error: "Seu acesso está pausado" }, { status: 403 })
      : NextResponse.redirect(new URL(ROTA_ACESSO_PAUSADO, request.nextUrl.origin));
    supabaseResponse.cookies.getAll().forEach((cookie) => resposta.cookies.set(cookie));
    return resposta;
  }
  if (isPaused) return supabaseResponse;
  if (user && hasActiveAccess && pathname === ROTA_ACESSO_PAUSADO) {
    return NextResponse.redirect(new URL("/", request.nextUrl.origin));
  }

  // Not authenticated + trying to access a protected route → redirect to login
  if ((!user || !hasActiveAccess) && !isPublicRoute) {
    const url = request.nextUrl.clone();
    url.pathname = "/auth";
    if (user && !hasActiveAccess) url.searchParams.set("reason", "access_disabled");
    return NextResponse.redirect(url);
  }

  // Authenticated + trying to access /auth → redirect to dashboard
  if (user && hasActiveAccess && isAuthRedirectRoute) {
    const url = request.nextUrl.clone();
    const destination=crmNotificationAfterLogin(url.search);
    return NextResponse.redirect(new URL(destination,url.origin));
  }

  return supabaseResponse;
}

export const config = {
  matcher: [
    /*
     * Match all request paths except:
     * - _next/static (static files)
     * - _next/image (image optimization)
     * - favicon.ico
     * - public assets
     * - Meta/Instagram webhooks (Meta crawler has no auth cookies — must bypass auth middleware)
     */
    "/((?!_next/static|_next/image|favicon.ico|api/meta/webhook|api/marketing/instagram/webhook|api/leads|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ttf|otf|woff|woff2)$).*)",
  ],
};
