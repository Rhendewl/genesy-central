import { landingPage } from "../landing-page";

// Landing "A Semana do Corretor que Vende" (genesycompany.com/semana).
// HTML estático com o banner do link (og:image) escolhido no dashboard.
export const dynamic = "force-dynamic";

export function GET(request: Request) {
  return landingPage(request, "semana", "semana-do-corretor");
}
