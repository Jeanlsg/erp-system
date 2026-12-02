// ============================================================
// Assistente de IA — balão de chat no canto da tela.
//
// Tira dúvida de uso ("como emito a nota de devolução?") e consulta dados
// ("quanto vendemos hoje?", "tem creatina em Juazeiro?"). Quem responde é o
// agente do n8n (GPT-6 Luna) via edge erp-assistente; os dados vêm com as
// permissões de quem pergunta — o assistente não mostra nada que a pessoa
// não veria na tela.
//
// Fica fora do PDV: lá o teclado é do caixa (atalhos) e o canto da tela é
// do total da venda. A conversa vive só enquanto a aba está aberta.
// ============================================================

import { useEffect, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import { Bot, Loader2, Send, X, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { usePerguntarAssistente, useIsFeatureEnabled } from "@/lib/supabase-queries";
import { useAutoSelectLoja } from "@/lib/store/use-auto-select-loja";

interface Msg { de: "eu" | "ia"; texto: string; erro?: boolean }

const SUGESTOES = [
  "Como emito a nota de devolução de uma venda?",
  "Quanto vendemos hoje?",
  "Quais produtos estão abaixo do mínimo?",
  "Tem contas a receber vencidas?",
];

/** *negrito* e quebras de linha — o resto vai como texto puro (nada de HTML do modelo). */
function Texto({ texto }: { texto: string }) {
  return (
    <>
      {texto.split("\n").map((linha, i) => (
        <span key={i} className="block min-h-[0.75rem]">
          {linha.split(/(\*\*[^*]+\*\*|\*[^*\n]+\*)/g).map((parte, j) =>
            /^\*\*.+\*\*$|^\*.+\*$/.test(parte)
              ? <strong key={j}>{parte.replace(/^\*\*?|\*\*?$/g, "")}</strong>
              : <span key={j}>{parte}</span>,
          )}
        </span>
      ))}
    </>
  );
}

export function AssistenteIA() {
  const location = useLocation();
  const ligado = useIsFeatureEnabled("/assistente");
  const { lojaId } = useAutoSelectLoja();
  const perguntar = usePerguntarAssistente();
  const [aberto, setAberto] = useState(false);
  const [texto, setTexto] = useState("");
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [conversaId, setConversaId] = useState<string | undefined>();
  const fim = useRef<HTMLDivElement>(null);

  useEffect(() => { fim.current?.scrollIntoView({ behavior: "smooth" }); }, [msgs, perguntar.isPending]);

  if (!ligado || location.pathname.startsWith("/pdv")) return null;

  async function enviar(pergunta: string) {
    const p = pergunta.trim();
    if (!p || perguntar.isPending) return;
    setTexto("");
    setMsgs((m) => [...m, { de: "eu", texto: p }]);
    try {
      const r = await perguntar.mutateAsync({ mensagem: p, conversa_id: conversaId, rota: location.pathname, loja_id: lojaId });
      setConversaId(r.conversa_id);
      setMsgs((m) => [...m, { de: "ia", texto: r.resposta }]);
    } catch (e: any) {
      setMsgs((m) => [...m, { de: "ia", texto: e.message ?? "o assistente não respondeu", erro: true }]);
    }
  }

  function recomecar() { setMsgs([]); setConversaId(undefined); }

  if (!aberto) {
    return (
      <button
        type="button"
        onClick={() => setAberto(true)}
        className="fixed bottom-5 right-5 z-40 flex items-center gap-2 rounded-full bg-primary px-4 py-3 text-sm font-medium text-primary-foreground shadow-lg hover:opacity-90"
        title="Assistente de IA: tire dúvidas e consulte dados"
      >
        <Bot className="h-5 w-5" /> Assistente
      </button>
    );
  }

  return (
    <div className="fixed bottom-5 right-5 z-40 flex h-[min(34rem,calc(100dvh-6rem))] w-[min(24rem,calc(100vw-2.5rem))] flex-col overflow-hidden rounded-xl border bg-background shadow-2xl">
      <div className="flex items-center gap-2 border-b bg-muted/50 px-3 py-2">
        <Bot className="h-5 w-5 text-primary" />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold leading-tight">Assistente</p>
          <p className="text-[11px] text-muted-foreground leading-tight">Dúvidas de uso e consultas, com o seu acesso</p>
        </div>
        <Button size="icon" variant="ghost" className="h-8 w-8" onClick={recomecar} title="Nova conversa"><RotateCcw className="h-4 w-4" /></Button>
        <Button size="icon" variant="ghost" className="h-8 w-8" onClick={() => setAberto(false)} title="Fechar"><X className="h-4 w-4" /></Button>
      </div>

      <div className="flex-1 space-y-3 overflow-y-auto p-3 text-sm">
        {msgs.length === 0 && (
          <div className="space-y-2">
            <p className="text-muted-foreground">Pergunte como fazer algo no sistema ou peça um número. Exemplos:</p>
            {SUGESTOES.map((s) => (
              <button key={s} type="button" onClick={() => void enviar(s)}
                className="block w-full rounded-md border px-3 py-2 text-left text-xs hover:bg-accent">{s}</button>
            ))}
            <p className="pt-1 text-[11px] text-muted-foreground">O assistente só consulta: não emite, não lança e não apaga nada.</p>
          </div>
        )}
        {msgs.map((m, i) => (
          <div key={i} className={m.de === "eu" ? "flex justify-end" : "flex justify-start"}>
            <div className={
              m.de === "eu" ? "max-w-[85%] rounded-lg bg-primary px-3 py-2 text-primary-foreground"
                : m.erro ? "max-w-[85%] rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-red-700 dark:bg-red-950/30 dark:text-red-300"
                  : "max-w-[85%] rounded-lg bg-muted px-3 py-2"
            }>
              <Texto texto={m.texto} />
            </div>
          </div>
        ))}
        {perguntar.isPending && (
          <div className="flex items-center gap-2 text-xs text-muted-foreground"><Loader2 className="h-3.5 w-3.5 animate-spin" /> pensando…</div>
        )}
        <div ref={fim} />
      </div>

      <form className="flex items-end gap-2 border-t p-2" onSubmit={(e) => { e.preventDefault(); void enviar(texto); }}>
        <textarea
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); void enviar(texto); } }}
          rows={2}
          maxLength={2000}
          placeholder="Escreva sua pergunta…"
          className="min-h-[2.5rem] flex-1 resize-none rounded-md border bg-background px-2 py-1.5 text-sm outline-none focus:ring-1 focus:ring-primary"
        />
        <Button type="submit" size="icon" disabled={!texto.trim() || perguntar.isPending} title="Enviar">
          <Send className="h-4 w-4" />
        </Button>
      </form>
    </div>
  );
}
