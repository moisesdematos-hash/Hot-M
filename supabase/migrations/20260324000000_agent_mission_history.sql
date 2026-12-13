-- ============================================================================
-- HOT-M: Histórico Persistente de Missões dos Agentes & Super Agente CEO
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.agent_mission_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  agent_id TEXT NOT NULL,
  agent_name TEXT NOT NULL,
  agent_emoji TEXT NOT NULL DEFAULT '🤖',
  prompt TEXT NOT NULL,
  reply TEXT NOT NULL,
  mode TEXT NOT NULL DEFAULT 'GROQ_AI',
  skills_executed JSONB NOT NULL DEFAULT '[]'::jsonb,
  sub_agents_mobilized JSONB NOT NULL DEFAULT '[]'::jsonb,
  action_result JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_agent_mission_history_user_created
  ON public.agent_mission_history (user_id, created_at DESC);

ALTER TABLE public.agent_mission_history ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "agent_mission_history_select_own" ON public.agent_mission_history;
CREATE POLICY "agent_mission_history_select_own"
  ON public.agent_mission_history
  FOR SELECT
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "agent_mission_history_insert_own" ON public.agent_mission_history;
CREATE POLICY "agent_mission_history_insert_own"
  ON public.agent_mission_history
  FOR INSERT
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "agent_mission_history_delete_own" ON public.agent_mission_history;
CREATE POLICY "agent_mission_history_delete_own"
  ON public.agent_mission_history
  FOR DELETE
  USING (auth.uid() = user_id);
