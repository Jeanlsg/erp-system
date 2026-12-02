#!/usr/bin/env node
// ============================================================
// Base de conhecimento do assistente de IA — public/tutorial/conhecimento.json
//
// Junta, num arquivo enxuto, o que a equipe já lê no sistema: os tutoriais
// (src/content/tutoriais.json, com o passo a passo) e o FAQ da página Ajuda
// (src/pages/ajuda.tsx). O agente do n8n busca aqui pela edge
// erp-assistente-consulta (consulta "ajuda"). Sai com o site publicado,
// então tutorial regerado = assistente atualizado, sem mexer no n8n.
//
// Roda sozinho no fim de gerar-tutoriais.mjs, ou: node scripts/tutoriais/conhecimento.mjs
// ============================================================

import fs from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";

const RAIZ = path.resolve(import.meta.dirname, "../..");

export async function gerarConhecimento() {
  const tutoriais = JSON.parse(await fs.readFile(path.join(RAIZ, "src/content/tutoriais.json"), "utf8"));
  const ajuda = await fs.readFile(path.join(RAIZ, "src/pages/ajuda.tsx"), "utf8");

  const itens = tutoriais.map((t) => ({
    tipo: "tela",
    titulo: t.titulo,
    tela: t.url,
    secao: t.sessao,
    cargos: t.perfis,
    para_que_serve: t.objetivo,
    passo_a_passo: (t.roteiros ?? []).map((r) => ({
      tarefa: r.titulo,
      passos: r.passos.map((p, i) => `${i + 1}. ${p.titulo}: ${p.texto}`),
    })),
    botoes: (t.controles ?? []).slice(0, 20).map((c) => `${c.nome}: ${c.faz}${c.cuidado ? " (definitivo)" : ""}`),
  }));

  // FAQ: pares { p: "...", r: "...", link: { to: "..." } } escritos em ajuda.tsx
  const re = /\{\s*p:\s*"((?:[^"\\]|\\.)*)",\s*r:\s*"((?:[^"\\]|\\.)*)"(?:,\s*link:\s*\{\s*to:\s*"([^"]*)")?/g;
  for (const m of ajuda.matchAll(re)) {
    itens.push({ tipo: "pergunta frequente", titulo: m[1], pergunta: m[1], resposta: m[2], tela: m[3] ?? null });
  }

  const destino = path.join(RAIZ, "public/tutorial/conhecimento.json");
  await fs.writeFile(destino, JSON.stringify(itens));
  return { destino, itens: itens.length };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const r = await gerarConhecimento();
  console.log(`${r.destino} — ${r.itens} itens`);
}
