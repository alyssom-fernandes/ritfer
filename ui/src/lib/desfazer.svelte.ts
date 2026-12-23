// Ritfer: o aviso do que acabou de acontecer, num lugar só, e o desfazer do Anki para qualquer ação.
// Cada aviso é de uma ação: o botão dele só desfaz aquela, e ele sai ao trocar de tela (App.svelte),
// quando outra ação passa por cima ou depois de um tempo que dá para ler com calma. Ctrl+Z desfaz a
// última ação da coleção em qualquer tela, mesmo depois que o aviso sai.
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later
import { aoPedir, nucleo } from "./nucleo";

/** Uma ação já feita. `passos`: quantas do desfazer do Anki ela é; `passo`: o número da última lá. */
export interface AcaoFeita { passos: number; passo?: number }

/** quanto o aviso fica: com "Desfazer" é bem mais, porque no celular não há outro caminho fora do estudo */
const FICA = { desfaz: 30_000, so: 8_000 };
let atual = $state<{ texto: string; acao: AcaoFeita | null } | null>(null);
/** quem está na tela relê o que mostra (Hoje, Baralhos) */
let mudou = $state(0);
let agiuEm = 0;
let digitouEm = 0;
let relogio: ReturnType<typeof setTimeout> | undefined, seguro = false;
if (typeof window !== "undefined") addEventListener("input", () => (digitouEm = Date.now()), true);

export const aviso = {
  get atual() { return atual; },
  /** cresce a cada ação desfeita */
  get mudou() { return mudou; },
};

/** A ação que acabou de acontecer, para quem tem o próprio "Desfazer" ao lado do que fez. */
export function acaoFeita(passos = 1): AcaoFeita {
  const acao: AcaoFeita = $state({ passos });
  agiuEm = Date.now();
  void nucleo.desfazerEstado().then((e) => { if (e.passo) acao.passo = e.passo; }, () => {});
  return acao;
}
/** Diz o que foi feito. `desfaz`: a ação está no desfazer do Anki; `passos`: quantas dele ela é. */
export function avisar(texto: string, desfaz = true, passos = 1): AcaoFeita | null {
  const acao = desfaz ? acaoFeita(passos) : null;
  mostrar(texto, acao);
  return acao;
}
function mostrar(texto: string, acao: AcaoFeita | null) { atual = { texto, acao }; contar(); }
function contar() {
  clearTimeout(relogio);
  if (atual && !seguro) relogio = setTimeout(fecharAviso, atual.acao ? FICA.desfaz : FICA.so);
}
export function fecharAviso(): void { clearTimeout(relogio); seguro = false; atual = null; }
/** Com o dedo, o mouse ou o foco nele, o aviso espera. */
export function segurarAviso(segura: boolean): void { seguro = segura; contar(); }

// outra ação passou por cima (uma resposta, um cartão novo, um Ctrl+Z): o aviso da anterior sai
aoPedir.add(() => {
  const a = atual;
  if (!a?.acao?.passo || desfazendo) return;
  void nucleo.desfazerEstado().then((e) => { if (atual === a && e.passo !== a.acao?.passo) fecharAviso(); }, () => {});
});

let desfazendo = false;
/** Desfaz a última ação da coleção (Ctrl+Z) ou, com `acao`, só aquela. Diz se desfez. */
export async function desfazer(acao?: AcaoFeita): Promise<boolean> {
  if (desfazendo) return false;
  desfazendo = true;
  // o Ctrl+Z com o aviso de vários passos na tela volta todos
  const alvo = acao ?? atual?.acao ?? undefined;
  try {
    let r = await nucleo.desfazer(alvo?.passo);
    const outra = r.motivo === "outra";
    if (outra && acao) { mostrar("Já houve outra mudança depois desta.", null); return false; }
    if (outra) r = await nucleo.desfazer();
    for (let i = 1; !outra && alvo && i < alvo.passos && r.ok; i++) r = await nucleo.desfazer();
    const feito = r.acao ?? r.desfeito;
    mostrar(r.ok ? `Desfeito${feito ? `: ${feito.charAt(0).toLowerCase()}${feito.slice(1)}` : ""}.` : "Nada para desfazer.", null);
    if (r.ok) { agiuEm = Date.now(); mudou++; }
    return r.ok;
  } catch (e) {
    mostrar(`Não deu para desfazer: ${e instanceof Error ? e.message : e}`, null);
    return false;
  } finally {
    desfazendo = false;
  }
}

/** Ctrl+Z aqui é da digitação? Só num campo com texto em que se digitou depois da última ação. */
export function eDaDigitacao(alvo: EventTarget | null): boolean {
  const el = (alvo as HTMLElement | null)?.closest?.<HTMLElement>("input:not([type=checkbox]):not([type=radio]):not([type=range]), textarea, [contenteditable]");
  if (!el) return false;
  const texto = "value" in el ? String((el as HTMLInputElement).value) : el.textContent ?? "";
  return !!texto && digitouEm > agiuEm;
}
