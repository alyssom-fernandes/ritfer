// Ritfer: levar à vista o que acabou de nascer na tela (uma pergunta, um resultado) e pôr o foco nele.
// Sem isto a pergunta seguinte abria abaixo da dobra e parecia que o toque não tinha feito nada.
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later

import { tick } from "svelte";

/** `el` inteiro na tela, se couber; se não, o começo dele. O foco vai junto, sem mover a página de
 *  novo, a não ser que a pessoa já esteja num campo de dentro. */
export async function levarAVista(pegar: () => HTMLElement | null | undefined, foco = true): Promise<void> {
  await tick();
  const el = pegar();
  if (!el) return;
  const alto = window.visualViewport?.height ?? innerHeight;
  const r = el.getBoundingClientRect();
  if (r.top < 0 || r.bottom > alto) scrollBy({ top: r.height > alto - 24 ? r.top - 12 : r.bottom > alto ? r.bottom - alto + 12 : r.top - 12, behavior: "instant" });
  if (!foco || el.contains(document.activeElement)) return;
  if (!el.matches("button, input, textarea, [tabindex]")) el.tabIndex = -1;
  el.style.outline = "none";
  el.focus({ preventScroll: true });
}
