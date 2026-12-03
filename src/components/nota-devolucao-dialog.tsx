// ============================================================
// NF-e de devolução de cliente — a janela que emite a partir da devolução
// registrada (só os itens e quantidades que voltaram).
//
// Serve para venda com NF-e e com NFC-e. Quando a edge diz que falta algo,
// a janela pede só isso e tenta de novo:
//   - quem devolveu (CPF/CNPJ, nome e endereço): a NF-e modelo 55 exige, e o
//     cupom do balcão costuma sair sem;
//   - o nº de cada item na nota original, quando o XML dela não está
//     guardado (está na 1ª coluna do DANFE). Sem isso a SEFAZ rejeita (321).
// ============================================================

import { useState } from "react";
import { Loader2, Undo2 } from "lucide-react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogClose } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useEmitirNotaDevolucao, type PendenciaNotaDevolucao } from "@/lib/supabase-queries";
import { aplicarViaCep, ENDERECO_VAZIO, type EnderecoEntrega } from "@/lib/entrega-venda";
import { brl } from "@/lib/format";
import { notaDaVenda } from "@/lib/nota-da-venda";

interface Props {
  devolucao: any | null;
  lojaId: string | null;
  onClose: () => void;
}

function enderecoInicial(e: any): EnderecoEntrega {
  const x = e ?? {};
  return {
    ...ENDERECO_VAZIO,
    cep: x.cep ?? "", logradouro: x.logradouro ?? "", numero: x.numero ?? "", complemento: x.complemento ?? "",
    bairro: x.bairro ?? "", cidade: x.cidade ?? x.municipio ?? "", uf: x.uf ?? "",
    codigo_municipio: String(x.codigo_municipio ?? x.codigo_municipio_ibge ?? ""),
  };
}

export function NotaDevolucaoDialog({ devolucao, lojaId, onClose }: Props) {
  const emitir = useEmitirNotaDevolucao();
  // quem usa passa key={devolucao.id}: cada devolução começa do zero (ou do
  // destinatário já guardado nela numa tentativa anterior)
  const [pendencia, setPendencia] = useState<PendenciaNotaDevolucao | null>(null);
  const [doc, setDoc] = useState<string>(devolucao?.destinatario?.cpf_cnpj ?? "");
  const [nome, setNome] = useState<string>(devolucao?.destinatario?.nome ?? "");
  const [end, setEnd] = useState<EnderecoEntrega>(() => enderecoInicial(devolucao?.destinatario?.endereco));
  const [nItens, setNItens] = useState<Record<string, string>>({});
  const [buscandoCep, setBuscandoCep] = useState(false);

  if (!devolucao) return null;
  const original = notaDaVenda(devolucao.venda);
  const rotuloOrig = original?.tipo === "nfce" ? "NFC-e" : "NF-e";
  const pedeDest = !!pendencia?.destinatario;
  const pedeNItem = pendencia?.nItens ?? [];

  async function buscarCep() {
    const digitos = end.cep.replace(/\D/g, "");
    if (digitos.length !== 8) return;
    setBuscandoCep(true);
    try {
      const r = await fetch(`https://viacep.com.br/ws/${digitos}/json/`).then((x) => x.json());
      setEnd((e) => aplicarViaCep(e, r));
    } catch {
      toast.error("Não consegui buscar o CEP — preencha a cidade e o código IBGE à mão.");
    } finally {
      setBuscandoCep(false);
    }
  }

  async function enviar() {
    if (!lojaId) return;
    try {
      const r: any = await emitir.mutateAsync({
        devolucao_id: devolucao.id,
        loja_id: lojaId,
        ...(pedeDest ? {
          destinatario: {
            cpf_cnpj: doc, nome,
            endereco: {
              cep: end.cep, logradouro: end.logradouro, numero: end.numero, complemento: end.complemento,
              bairro: end.bairro, cidade: end.cidade, uf: end.uf, codigo_municipio: end.codigo_municipio,
            },
          },
        } : {}),
        ...(pedeNItem.length ? {
          n_itens: Object.fromEntries(Object.entries(nItens).map(([k, v]) => [k, Number(v)]).filter(([, v]) => Number(v) > 0)),
        } : {}),
      });
      toast.success(`NF-e de devolução nº ${r.numero} autorizada`, { description: `Protocolo ${r.protocolo ?? "—"}` });
      onClose();
    } catch (e: any) {
      if (e.pendencia) {
        const p: PendenciaNotaDevolucao = e.pendencia;
        // mantém o que já foi digitado; completa com o que o sistema sabe
        if (p.destinatario && !pedeDest) {
          const s = p.destinatario.sugestao ?? {};
          setDoc((v) => v || s.cpf_cnpj || "");
          setNome((v) => v || s.nome || "");
          setEnd((v) => (v.logradouro ? v : enderecoInicial(s.endereco)));
        }
        setPendencia((atual) => ({
          mensagem: p.mensagem,
          destinatario: p.destinatario ?? atual?.destinatario,
          nItens: p.nItens ?? atual?.nItens,
        }));
        return;
      }
      toast.error(e.message, { duration: 12000 });
    }
  }

  const campo = (k: keyof EnderecoEntrega, rotulo: string, cls = "") => (
    <div className={cls}>
      <Label className="text-xs">{rotulo}</Label>
      <Input value={end[k]} onChange={(e) => setEnd((x) => ({ ...x, [k]: e.target.value }))} className="h-8" />
    </div>
  );

  return (
    <Dialog open={!!devolucao} onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle>NF-e de devolução</DialogTitle>
          <DialogClose />
        </DialogHeader>
        <div className="space-y-4 text-sm">
          <p>
            Venda #{devolucao.venda?.numero_pedido} · {original ? `${rotuloOrig} nº ${original.numero}` : "sem nota autorizada"}
            {" · "}{devolucao.total_da_venda ? "devolução total" : "devolução parcial"} de {brl(devolucao.valor_devolvido)}
          </p>
          <ul className="rounded-md bg-muted p-2 text-xs">
            {(devolucao.itens ?? []).map((i: any) => <li key={i.id}>{i.quantidade}x {i.nome}</li>)}
          </ul>
          <p className="text-muted-foreground">
            Sai uma <b>NF-e de entrada</b> (finalidade devolução, CFOP 1202 ou 2202) só com estes itens,
            com o mesmo valor unitário da nota da venda e o desconto proporcional, apontando item a item
            a {rotuloOrig} original. A nota da venda continua autorizada: devolução não é cancelamento.
          </p>

          {pendencia && (
            <p className="rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900 dark:bg-amber-950/20 dark:text-amber-200">
              {pendencia.mensagem}
            </p>
          )}

          {pedeDest && (
            <div className="space-y-2 rounded-md border p-3">
              <p className="font-medium">Quem devolveu</p>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <Label className="text-xs">CPF ou CNPJ</Label>
                  <Input value={doc} onChange={(e) => setDoc(e.target.value)} className="h-8" />
                </div>
                <div>
                  <Label className="text-xs">Nome</Label>
                  <Input value={nome} onChange={(e) => setNome(e.target.value)} className="h-8" />
                </div>
              </div>
              <div className="grid grid-cols-6 gap-2">
                <div className="col-span-2">
                  <Label className="text-xs">CEP</Label>
                  <Input value={end.cep} onChange={(e) => setEnd((x) => ({ ...x, cep: e.target.value }))}
                    onBlur={() => void buscarCep()} className="h-8" placeholder="só números" />
                </div>
                {campo("logradouro", "Rua", "col-span-3")}
                {campo("numero", "Nº", "col-span-1")}
                {campo("bairro", "Bairro", "col-span-2")}
                {campo("cidade", "Cidade", "col-span-2")}
                {campo("uf", "UF", "col-span-1")}
                {campo("codigo_municipio", "IBGE", "col-span-1")}
              </div>
              <p className="text-[11px] text-muted-foreground">
                {buscandoCep ? "buscando CEP…" : "Digite o CEP e saia do campo: rua, cidade e código IBGE se preenchem."}
              </p>
            </div>
          )}

          {pedeNItem.length > 0 && (
            <div className="space-y-2 rounded-md border p-3">
              <p className="font-medium">Nº do item na {rotuloOrig} original</p>
              <p className="text-xs text-muted-foreground">Está na primeira coluna da lista de produtos do DANFE/cupom.</p>
              {pedeNItem.map((i) => (
                <div key={i.id} className="flex items-center justify-between gap-3">
                  <span>{i.nome}</span>
                  <Input type="number" min={1} value={nItens[i.id] ?? ""} className="h-8 w-24 text-right"
                    onChange={(e) => setNItens((x) => ({ ...x, [i.id]: e.target.value }))} />
                </div>
              ))}
            </div>
          )}
        </div>
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={onClose}>Fechar</Button>
          <Button onClick={() => void enviar()} disabled={emitir.isPending || !original || !lojaId}>
            {emitir.isPending
              ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Transmitindo…</>
              : <><Undo2 className="mr-2 h-4 w-4" /> {pendencia ? "Emitir com estes dados" : "Emitir NF-e de devolução"}</>}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
