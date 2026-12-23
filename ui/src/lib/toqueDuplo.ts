// Ritfer: o filtro único de toque duplo.
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later
//
// No ônibus o dedo bate duas vezes. O segundo toque caía na tela que acabou de entrar: em
// "Mostrar resposta" ele já respondia "Bom", nos exercícios respondia a pergunta seguinte, numa
// folha que fechava apertava a aba de baixo (diario/apressado.md, 22/12/2026). Aqui, um toque a até
// 350 ms e 30 px do anterior é engolido quando:
//   - o controle debaixo do dedo não é mais o mesmo, ou o texto dele mudou; em qualquer tela;
//   - ou, no estudo e nos exercícios, sempre. Ficam de fora o que se toca depressa de propósito
//     (fichas de palavra, + e −) e os campos de texto, que seguem só a primeira regra.
// Voltar é a exceção: cada toque sai de um nível, e quem quer sair de dois toca duas vezes.
// Tecla segurada (event.repeat) em Enter e Espaço também não aciona botão nem responde.
// O primeiro toque passa na hora: nada aqui espera para saber se vem outro.

const JANELA_MS = 350, RAIO_PX = 30;
const CONTROLE = "button, a, label, input, textarea, select, summary, video, audio, [role=button], [role=tab], [role=option], [tabindex]";
const TREINO = ".estudo, .v-ex";
const DEPRESSA = ".v-palavra, .v-fichas *, .v-numero *, [data-rapido], input, textarea, select, video, audio, [contenteditable]";
const CAMPO = "textarea, select, [contenteditable]";
const VOLTAR = ".volta, .v-voltar";

const texto = (el: Element) => `${el.getAttribute("aria-label") ?? ""}|${el.textContent ?? ""}`;

export function instalarToqueDuplo(alvo: Window = window): () => void {
  let ultimo: { quando: number; x: number; y: number; el: Element; texto: string } | null = null;
  // o toque só conta uma vez: o clique que um <label> repassa ao campo vem sem dedo novo
  let dedo: { quando: number } | null = null;

  function desceu(e: PointerEvent) { if (e.isTrusted) dedo = { quando: e.timeStamp }; }

  function clicou(e: MouseEvent) {
    // teclado e código não são toque (detail 0)
    if (!e.isTrusted || e.detail === 0 || !dedo) return;
    const quando = dedo.quando;
    dedo = null;
    const bruto = e.target as Element;
    const el = bruto.closest?.(CONTROLE) ?? bruto;
    const perto = ultimo && quando - ultimo.quando <= JANELA_MS && Math.hypot(e.clientX - ultimo.x, e.clientY - ultimo.y) <= RAIO_PX;
    if (ultimo && perto && !(el.matches(VOLTAR) && ultimo.el.matches(VOLTAR))) {
      const mudou = el !== ultimo.el || texto(el) !== ultimo.texto;
      if (mudou || (el.closest(TREINO) && !el.matches(DEPRESSA))) {
        e.preventDefault();
        e.stopImmediatePropagation();
        // um terceiro toque da mesma rajada também não passa
        ultimo = { ...ultimo, quando: e.timeStamp, x: e.clientX, y: e.clientY };
        return;
      }
    }
    ultimo = { quando: e.timeStamp, x: e.clientX, y: e.clientY, el, texto: texto(el) };
  }

  function apertou(e: KeyboardEvent) {
    if (!e.repeat || (e.key !== "Enter" && e.key !== " ")) return;
    const el = e.target instanceof Element ? e.target : null;
    // segurar Enter ou Espaço num texto comprido continua valendo; num campo de uma linha, só o Espaço
    if (el?.closest(CAMPO) || (e.key === " " && el?.matches("input"))) return;
    if (!el?.closest("button, a, summary, input, [role=button]") && !alvo.document.querySelector(TREINO)) return;
    e.preventDefault();
    e.stopImmediatePropagation();
  }

  alvo.addEventListener("pointerdown", desceu, true);
  alvo.addEventListener("click", clicou, true);
  alvo.addEventListener("keydown", apertou, true);
  return () => {
    alvo.removeEventListener("pointerdown", desceu, true);
    alvo.removeEventListener("click", clicou, true);
    alvo.removeEventListener("keydown", apertou, true);
  };
}
