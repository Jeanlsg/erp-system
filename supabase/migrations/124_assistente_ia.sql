-- ============================================================
-- 124 — Assistente de IA da equipe (n8n + GPT-6 Luna)
--
-- O balão de chat do ERP chama a edge erp-assistente, que chama o agente
-- no n8n. Quando o agente precisa de dados, ele chama a edge
-- erp-assistente-consulta com o id de uma SESSÃO — nunca com o token do
-- usuário. A consulta roda como o próprio usuário (JWT curto assinado na
-- edge), então a RLS decide o que ele vê: o caixa não enxerga o que o
-- cargo dele não enxerga, nem pelo assistente.
--
-- Nada aqui é lido pela anon nem pelo authenticated: só a service_role.
-- ============================================================

BEGIN;
set local lock_timeout = '5s';
set local statement_timeout = '30s';

create table if not exists erp.erp_assistente_sessoes (
  id          uuid primary key default gen_random_uuid(),
  usuario_id  uuid not null references erp.erp_usuarios(id) on delete cascade,
  loja_id     uuid references erp.erp_lojas(id) on delete set null,
  rota        text,
  criado_em   timestamptz not null default now(),
  expira_em   timestamptz not null default now() + interval '30 minutes'
);
create index if not exists erp_assistente_sessoes_expira_idx on erp.erp_assistente_sessoes (expira_em);
alter table erp.erp_assistente_sessoes enable row level security;
revoke all on erp.erp_assistente_sessoes from anon, authenticated;
grant all on erp.erp_assistente_sessoes to service_role;

-- histórico: o que perguntaram e o que foi respondido (o usuário vê o seu;
-- o admin vê de todos, para corrigir respostas ruins)
create table if not exists erp.erp_assistente_mensagens (
  id          uuid primary key default gen_random_uuid(),
  usuario_id  uuid not null references erp.erp_usuarios(id) on delete cascade,
  conversa_id text,
  rota        text,
  pergunta    text not null,
  resposta    text,
  erro        text,
  criado_em   timestamptz not null default now()
);
create index if not exists erp_assistente_mensagens_usuario_idx on erp.erp_assistente_mensagens (usuario_id, criado_em desc);
alter table erp.erp_assistente_mensagens enable row level security;
revoke all on erp.erp_assistente_mensagens from anon;
grant select on erp.erp_assistente_mensagens to authenticated;
grant all on erp.erp_assistente_mensagens to service_role;

drop policy if exists assistente_mensagens_ler on erp.erp_assistente_mensagens;
create policy assistente_mensagens_ler on erp.erp_assistente_mensagens
  for select to authenticated
  using (
    usuario_id = auth.uid()
    or exists (select 1 from erp.erp_usuarios u where u.id = auth.uid() and u.role = 'admin' and u.ativo)
  );

-- Segredos do assistente ficam no Vault (como a service key da ponte do CRM):
--   assistente_n8n_url   → URL do canal API do agente no n8n
--   assistente_chave     → chave trocada nos dois sentidos (header X-Assistente-Chave)
-- Criados à mão, fora do git:
--   select vault.create_secret('<valor>', 'assistente_chave');
create or replace function erp.assistente_segredo(p_nome text)
returns text
language sql
security definer
set search_path = ''
as $$
  select decrypted_secret from vault.decrypted_secrets
  where name = p_nome and p_nome in ('assistente_n8n_url', 'assistente_chave')
$$;
revoke all on function erp.assistente_segredo(text) from public, anon, authenticated;
grant execute on function erp.assistente_segredo(text) to service_role;

-- a página do assistente entra no controle de páginas (ligada)
insert into erp.erp_feature_flags (chave, path, titulo, descricao, categoria, ordem, ativo, is_system)
values ('assistente_ia', '/assistente', 'Assistente de IA',
        'Balão de chat que tira dúvidas de uso e consulta vendas, estoque, contas e notas com as permissões de quem pergunta.',
        'administracao', 99, true, true)
on conflict (chave) do nothing;

COMMIT;
