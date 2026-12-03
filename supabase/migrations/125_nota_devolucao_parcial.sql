-- ============================================================
-- 125 — NF-e de devolução de cliente: parcial, de NFC-e e sem XML
--
-- A nota de devolução passa a sair da DEVOLUÇÃO registrada (tela
-- Devoluções), com os itens e quantidades que voltaram — e não mais da nota
-- inteira. Vale para venda com NF-e ou NFC-e.
--
--   erp_devolucoes.nota_fiscal_id   a NF-e de devolução autorizada
--   erp_devolucoes.destinatario     CPF/nome/endereço digitados quando a
--                                   venda não tinha cliente identificado
--                                   (cupom sem CPF): a NF-e 55 exige
--   erp_notas_fiscais.devolucao_id  o inverso, para achar a nota pela devolução
--   erp_notas_fiscais.itens_nota    itens como foram autorizados (nItem,
--                                   código, quantidade, valores), lidos do XML
--                                   na emissão: a devolução referencia o item
--                                   certo (DFeReferenciado) mesmo se o XML
--                                   sumir do bucket
-- ============================================================

BEGIN;
set local lock_timeout = '5s';
set local statement_timeout = '30s';

alter table erp.erp_devolucoes
  add column if not exists nota_fiscal_id uuid,
  add column if not exists destinatario jsonb;

alter table erp.erp_notas_fiscais
  add column if not exists devolucao_id uuid,
  add column if not exists itens_nota jsonb;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'erp_devolucoes_nota_fiscal_id_fkey') then
    alter table erp.erp_devolucoes add constraint erp_devolucoes_nota_fiscal_id_fkey
      foreign key (nota_fiscal_id) references erp.erp_notas_fiscais(id) on delete set null;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'erp_notas_fiscais_devolucao_id_fkey') then
    alter table erp.erp_notas_fiscais add constraint erp_notas_fiscais_devolucao_id_fkey
      foreign key (devolucao_id) references erp.erp_devolucoes(id) on delete set null;
  end if;
end $$;

create index if not exists erp_notas_fiscais_devolucao_idx
  on erp.erp_notas_fiscais (devolucao_id) where devolucao_id is not null;

COMMIT;
