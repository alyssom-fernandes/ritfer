// Ritfer: a troca de tela em que o cartão voa do lugar dele para o lugar novo (Hoje para o Estudo, e uma matéria
// para a seguinte). Quem desenha é o navegador (View Transitions): sem ela, ou com o movimento reduzido, a tela
// troca na hora. O toque seguinte interrompe o voo: ninguém espera a animação acabar.
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later
import { tick } from "svelte";
import { movimento } from "./movimento.svelte";

interface Voo { ready: Promise<void>; finished: Promise<void>; skipTransition: () => void }
type ComVoo = Document & { startViewTransition?: (f: () => Promise<void>) => Voo };

/** `pronto`: o cartão já está na tela nova. A tela antiga fica parada até lá, no máximo 260 ms. */
export function comVoo(trocar: () => void, pronto: () => boolean = () => true): void {
  const d = document as ComVoo;
  if (movimento.reduzido || !d.startViewTransition || document.visibilityState !== "visible") { trocar(); return; }
  const raiz = document.documentElement;
  raiz.classList.add("voando");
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
    raiz.classList.remove("voando");
    removeEventListener("pointerdown", pular);
    removeEventListener("keydown", pular);
  });
}
