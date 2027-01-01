-- Posts de concorrentes que a equipe guardou como referência. Leitura e escrita só pelo servidor
-- (/api/marketing/competitors valida sessão, acesso e organização). Sem esta tabela a tela funciona;
-- só o botão "Guardar" não aparece.
CREATE TABLE IF NOT EXISTS public.marketing_competitor_saved (
  profile_id      uuid NOT NULL,
  post_id         text NOT NULL,
  organization_id uuid NOT NULL,
  saved_by        uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at      timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (profile_id, post_id),
  FOREIGN KEY (profile_id, organization_id) REFERENCES public.marketing_competitors(id, organization_id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS marketing_competitor_saved_org_idx ON public.marketing_competitor_saved (organization_id, created_at DESC);
ALTER TABLE public.marketing_competitor_saved ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.marketing_competitor_saved FROM anon, authenticated;
GRANT ALL ON public.marketing_competitor_saved TO service_role;
NOTIFY pgrst, 'reload schema';
