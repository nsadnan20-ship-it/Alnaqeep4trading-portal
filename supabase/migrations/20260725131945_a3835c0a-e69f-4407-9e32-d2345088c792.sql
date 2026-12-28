
-- Developer AI Platform tables

CREATE TABLE public.dev_ai_conversations (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title TEXT NOT NULL DEFAULT 'محادثة جديدة',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.dev_ai_conversations TO authenticated;
GRANT ALL ON public.dev_ai_conversations TO service_role;
ALTER TABLE public.dev_ai_conversations ENABLE ROW LEVEL SECURITY;
CREATE POLICY "dev_ai_conv_admin_all" ON public.dev_ai_conversations
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

CREATE TABLE public.dev_ai_messages (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  conversation_id UUID NOT NULL REFERENCES public.dev_ai_conversations(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('user','assistant','system','tool')),
  content TEXT NOT NULL,
  meta JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_dev_ai_messages_conv ON public.dev_ai_messages(conversation_id, created_at);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.dev_ai_messages TO authenticated;
GRANT ALL ON public.dev_ai_messages TO service_role;
ALTER TABLE public.dev_ai_messages ENABLE ROW LEVEL SECURITY;
CREATE POLICY "dev_ai_msg_admin_all" ON public.dev_ai_messages
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

CREATE TABLE public.dev_ai_patches (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  conversation_id UUID REFERENCES public.dev_ai_conversations(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  description TEXT,
  files_touched JSONB NOT NULL DEFAULT '[]'::jsonb,
  diff TEXT,
  risk_level TEXT NOT NULL DEFAULT 'low' CHECK (risk_level IN ('low','medium','high','critical')),
  category TEXT,
  status TEXT NOT NULL DEFAULT 'proposed' CHECK (status IN ('proposed','approved','rejected','pr_created','merged','applied')),
  github_pr_url TEXT,
  github_pr_number INT,
  github_branch TEXT,
  tests_status TEXT,
  tests_output TEXT,
  created_by UUID NOT NULL REFERENCES auth.users(id) ON DELETE SET DEFAULT DEFAULT '00000000-0000-0000-0000-000000000000'::uuid,
  decided_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  decision_reason TEXT,
  decided_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_dev_ai_patches_status ON public.dev_ai_patches(status, created_at DESC);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.dev_ai_patches TO authenticated;
GRANT ALL ON public.dev_ai_patches TO service_role;
ALTER TABLE public.dev_ai_patches ENABLE ROW LEVEL SECURITY;
CREATE POLICY "dev_ai_patches_admin_all" ON public.dev_ai_patches
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

CREATE TABLE public.dev_ai_settings (
  id INT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  github_owner TEXT,
  github_repo TEXT,
  github_default_branch TEXT DEFAULT 'main',
  auto_run_tests BOOLEAN NOT NULL DEFAULT true,
  require_approval BOOLEAN NOT NULL DEFAULT true,
  updated_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
INSERT INTO public.dev_ai_settings (id) VALUES (1) ON CONFLICT DO NOTHING;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.dev_ai_settings TO authenticated;
GRANT ALL ON public.dev_ai_settings TO service_role;
ALTER TABLE public.dev_ai_settings ENABLE ROW LEVEL SECURITY;
CREATE POLICY "dev_ai_settings_admin_all" ON public.dev_ai_settings
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

CREATE TABLE public.dev_ai_audit (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  actor_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  action TEXT NOT NULL,
  entity TEXT,
  entity_id TEXT,
  meta JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_dev_ai_audit_created ON public.dev_ai_audit(created_at DESC);
GRANT SELECT, INSERT ON public.dev_ai_audit TO authenticated;
GRANT ALL ON public.dev_ai_audit TO service_role;
ALTER TABLE public.dev_ai_audit ENABLE ROW LEVEL SECURITY;
CREATE POLICY "dev_ai_audit_admin_read" ON public.dev_ai_audit
  FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "dev_ai_audit_admin_insert" ON public.dev_ai_audit
  FOR INSERT TO authenticated
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

CREATE TRIGGER trg_dev_ai_conv_updated
  BEFORE UPDATE ON public.dev_ai_conversations
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();

CREATE TRIGGER trg_dev_ai_patches_updated
  BEFORE UPDATE ON public.dev_ai_patches
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();
