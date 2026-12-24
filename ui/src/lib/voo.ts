// Ritfer: a troca de tela em que o cartão voa do lugar dele para o lugar novo (Hoje para o Estudo, e uma matéria
// para a seguinte). Quem desenha é o navegador (View Transitions): sem ela, ou com o movimento reduzido, a tela
// troca na hora. O toque seguinte interrompe o voo: ninguém espera a animação acabar.
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later
import { tick } from "svelte";
import { movimento } from "./movimento.svelte";

interface Voo { updateCallbackDone: Promise<void>; ready: Promise<void>; finished: Promise<void>; skipTransition: () => void }
type ComVoo = Document & { startViewTransition?: (f: () => Promise<void>) => Voo };

/** `pronto`: o cartão já está na tela nova. A tela antiga fica parada até lá, no máximo 260 ms.
 *  `classe`: qual das passagens de tokens.css vale ("voando", ou "despedindo" para o último cartão da sessão). Devolve quando a tela nova está posta. */
export function comVoo(trocar: () => void, pronto: () => boolean = () => true, classe = "voando"): Promise<unknown> {
  const d = document as ComVoo;
  if (movimento.reduzido || !d.startViewTransition || document.visibilityState !== "visible") { trocar(); return Promise.resolve(); }
  const raiz = document.documentElement;
  raiz.classList.add(classe);
  const v = d.startViewTransition(async () => {
    trocar();
    await tick();
    const ate = performance.now() + 260;
    while (!pronto() && performance.now() < ate) await new Promise((ok) => setTimeout(ok, 12));
  });
  // interrompida antes de começar, `ready` falha: sem tratar, vira erro na página
  v.ready.catch(() => {});
  const pular = () => v.skipTransition();
  addEventListener("pointerdown", pular, { once: true });
  addEventListener("keydown", pular, { once: true });
  void v.finished.catch(() => {}).finally(() => {
    raiz.classList.remove(classe);
    removeEventListener("pointerdown", pular);
    removeEventListener("keydown", pular);
  });
  return v.updateCallbackDone;
}
