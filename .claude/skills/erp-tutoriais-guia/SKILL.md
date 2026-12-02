---
name: erp-tutoriais-guia
description: Gerar e atualizar os tutoriais com print de cada tela do ERP X-Life e o guia "Primeiros passos" em PDF para o cliente — dados de demonstração, captura com Playwright, limpeza depois, e as regras para nenhum dado real aparecer. Use quando uma tela mudou e o tutorial ficou velho, quando faltar tutorial de uma página, ou para regerar o PDF do cliente.
---

# Tutoriais e guia do cliente

## Peças

| Peça | Onde |
|---|---|
| Conteúdo dos tutoriais (gerado, **não editar à mão**) | `src/content/tutoriais.json` |
| Imagens | `public/tutorial/*.jpeg` |
| Texto do "?" de cada página (objetivo curado) | `src/lib/ajuda-paginas.ts` |
| Gerador | `scripts/gerar-tutoriais.mjs` |
| Máscara de dados (troca dado real por fictício no navegador, barra escrita) | `scripts/tutoriais/mascara.mjs` |
| Passo a passo curado (texto à mão + print por passo, dados de exemplo) | `scripts/tutoriais/roteiros.mjs` |
| Base do assistente de IA (tutoriais + FAQ) | `public/tutorial/conhecimento.json`, gerada por `scripts/tutoriais/conhecimento.mjs` |
| Guia do cliente | `docs/guia/primeiros-passos.html` (marcadores `IMG:nome`), `docs/guia/gerar-pdf.mjs`, `docs/guia/COMO-REGERAR.md` |

O PDF (`docs/*.pdf`) fica fora do git: o `.gitignore` ignora `*.pdf`.

## Regerar tutoriais

Desde 02/12/2026 roda **contra produção, sem gravar e sem mostrar dado real** (só existe produção;
semear `dados-demonstracao.sql` lá não é mais opção depois da virada):

- `mascara.mjs` intercepta as respostas do Supabase no navegador do gerador e troca nome, CPF/CNPJ,
  e-mail, telefone, endereço e chave de acesso por fictícios; barra toda escrita (POST/PATCH/DELETE,
  RPC com nome de escrita, edge functions); liga só na captura as páginas desligadas (as flags voltam
  todas ativas) para elas também terem tutorial.
- `roteiros.mjs` traz o passo a passo das tarefas principais. Cada passo faz uma ação e fotografa; o
  botão que grava é **destacado, nunca clicado**. `exemplos` troca tabelas inteiras por linhas
  fictícias (ex.: NF-e autorizada para mostrar "Emitir devolução"). Filtro `eq` do PostgREST é
  aplicado aos exemplos, exceto `loja_id`.
- Páginas do menu sem tutorial entram pela lista `PAGINAS_NOVAS` do gerador (com seção e cargos).

1. Conta de **teste** (`ERP_TESTE_EMAIL`/`ERP_TESTE_SENHA` no `.env`; "Operador da Loja", admin nas
   duas lojas). Desative quando não estiver gerando.
2. Playwright fora do repo e ligado por symlink (o script importa `playwright`):
   ```bash
   T=<pasta-temp>; (cd $T && npm i playwright@1 && npx playwright install chromium)
   ln -sfn $T/node_modules/playwright node_modules/playwright
   ln -sfn $T/node_modules/playwright-core node_modules/playwright-core
   ```
3. Rodar (≈40 min tudo; com rotas, só elas):
   ```bash
   set -a; source .env; set +a
   ERP_EMAIL="$ERP_TESTE_EMAIL" ERP_SENHA="$ERP_TESTE_SENHA" node scripts/gerar-tutoriais.mjs [/rota ...]
   ```
   No fim ele regrava `conhecimento.json` (o assistente de IA passa a saber o novo texto quando o
   front for publicado).
4. **Conferir os prints** antes de commitar: abra os de passo a passo e alguns de cada seção —
   nenhum nome, e-mail, documento ou valor de cliente real. Campo novo com dado pessoal que a máscara
   não pegou: acrescente a chave em `mascara.mjs`.
5. Remover os symlinks do `node_modules` ao terminar.

## Guia em PDF

Siga `docs/guia/COMO-REGERAR.md`. Confirme com o usuário o plano seção a seção antes de gerar o
documento comercial.
