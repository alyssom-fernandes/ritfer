// Ritfer: a letra, as cores e as palavras do app nas telas do próprio Anki (os gráficos e as opções).
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later
//
// As telas são as do Anki, sem mudança nos arquivos dele, num iframe que no Windows e no
// desenvolvimento tem outra origem: o app não alcança o documento. Por isso a roupa vai por mensagem
// (TelaAnki.svelte), e quem veste é ui/telas-anki/ritfer-anki.js, que roda lá dentro nos três casos.
// O ritfer-anki.css dá as cores antes de a mensagem chegar. A folha daqui fica sempre no fim: o Anki
// carrega a dele uma segunda vez, depois da nossa, e ganhava (Times New Roman e cinza).

import { emTauri, urlTelaAnki } from "./nucleo";

/** variável do Anki -> a do app (tokens.css) */
const CORES: Record<string, string> = {
  "--fg": "--tinta", "--fg-subtle": "--grafite", "--fg-disabled": "--grafite", "--fg-faint": "--grafite", "--fg-link": "--ritmo",
  "--canvas": "--superficie", "--canvas-elevated": "--folha", "--canvas-inset": "--superficie", "--canvas-overlay": "--superficie", "--canvas-code": "--papel",
  "--border": "--linha-forte", "--border-subtle": "--linha", "--border-strong": "--campo", "--border-focus": "--foco",
  "--button-bg": "--superficie-2", "--button-gradient-start": "--superficie-2", "--button-gradient-end": "--superficie-2", "--button-hover-border": "--grafite",
  "--shadow-focus": "--foco", "--selected-fg": "--tinta", "--highlight-fg": "--tinta",
};

/** O texto do Anki (sem as marcas de isolamento em volta dos números) -> como o app diz. */
const TERMOS: [RegExp, string][] = [
  // os gráficos
  [/^todo histórico$/, "todo o histórico"],
  [/^coleção$/, "toda a coleção"],
  [/^Nenhum cartão foi estudada hoje$/, "Nenhum cartão estudado hoje"],
  [/^Estudado\(s\) (.+) hoje \(([\d.,]+)s\/card\)$/, "$1 hoje ($2 s por cartão)"],
  [/^Contagem de repetições: /, "Respostas “De novo”: "],
  [/^O número de revisões agendadas para o futuro\.$/, "Quantas revisões estão marcadas para os próximos dias."],
  [/^A Revisar amanhã:$/, "Para amanhã:"],
  [/^Carga diária\.:$/, "Carga por dia:"],
  [/^O número de questões que você já respondeu\.$/, "Quantas respostas você deu."],
  [/^Contagem de Cartões$/, "Contagem de cartões"],
  [/^Separar cartões suspensos\/ocultos$/, "Separar suspensos e adiados"],
  [/^Ocultos$/, "Adiados"],
  [/^Facilidade do Cartão$/, "Facilidade do cartão"],
  [/^Retenção Verdadeira$/, "Retenção: quanto você acerta"],
  [/^Taxa de aprovação de cartões com intervalo ≥ 1 dia\.$/, "Acerto nos cartões com intervalo de 1 dia ou mais."],
  [/^N\/A$/, "–"],
  [/^Distribuição por hora$/, "Acerto por hora"],
  [/^Rever a taxa de sucesso para cada hora do dia\.$/, "Quanto você acerta em cada hora do dia."],
  [/^O número de vezes que você escolheu cada botão\.$/, "Quantas vezes você escolheu cada botão."],
  [/^Adicionado$/, "Cartões criados"],
  [/^O número de novos cartões que você adicionou\.$/, "Quantos cartões você criou."],
  // as opções do baralho
  [/^Default(?= \(|$)/, "Padrão"],
  [/^Preset$/, "Predefinição"],
  [/^Esse baralho$/, "Este baralho"],
  [/^Os limites começam do deck superior\s*$/, "Os limites começam do baralho de cima "],
  [/^Limite sanguessuga$/, "Erros até virar sanguessuga"],
  [/^Ação sanguessuga$/, "O que fazer com a sanguessuga"],
  [/^Ocultar$/, "Adiar os irmãos"],
  [/^Ocultar novos irmãos até o dia seguinte$/, "Adiar irmãos novos até o dia seguinte"],
  [/^Ocultar irmãos de revisão até o dia seguinte$/, "Adiar irmãos em revisão até o dia seguinte"],
  [/^Ocultar irmãos em aprendizado até o dia seguinte$/, "Adiar irmãos em aprendizado até o dia seguinte"],
  [/^Ocultar Cartão$/, "Adiar o cartão"],
  [/^Parar o temporizador ao responder$/, "Parar o cronômetro ao responder"],
  [/^Esperando pelo Áudio$/, "Esperar o áudio"],
  [/^Ação da Questão$/, "Ação na pergunta"],
  [/^Ação de resposta$/, "Ação na resposta"],
  [/^Intervalo árduo$/, "Intervalo do Difícil"],
  [/^Ordem de aprendizado vs revisão entre dias\.$/, "Ordem de aprendizado e revisão entre dias"],
  [/^Ordem de novos vs revisão$/, "Ordem de novos e revisões"],
];
/** As fontes do app, com o endereço inteiro (o iframe tem outro caminho). No app do Windows a tela do Anki é de
 *  outra origem, e o navegador não deixa uma pegar a fonte da outra: lá, é o endereço dela que entrega (main.rs). */
function fontes(): string {
  const r: string[] = [];
  for (const folha of document.styleSheets) {
    let regras: CSSRuleList;
    try { regras = folha.cssRules; } catch { continue; }
    const base = folha.href ?? location.href;
    for (const x of regras) if (x instanceof CSSFontFaceRule) r.push(x.cssText.replace(/url\("?([^")]+)"?\)/g, (_, u: string) => { const e = new URL(u, base); return `url("${emTauri ? urlTelaAnki(e.pathname.slice(1)) : e.href}")`; }));
  }
  return r.join("\n");
}

function estilo(): string {
  const s = getComputedStyle(document.documentElement);
  const cores = Object.entries(CORES).map(([a, n]) => `${a}: ${s.getPropertyValue(n).trim()};`).join(" ");
  const letra = getComputedStyle(document.body).fontFamily;
  // o :root:root ganha do :root e do .night-mode do Anki em qualquer ordem de carga
  return `${fontes()}
:root:root:root { ${cores} --border-radius: 10px; --border-radius-medium: 14px; --border-radius-large: 18px; --bs-body-font-family: ${letra}; }
html:root body { font-family: ${letra}; color: var(--fg); background: transparent !important; }
html:root :is(button, input, select, textarea, text, .tick text, table, h1) { font-family: ${letra}; }
html:root h1 { font-size: 22px; font-weight: 720; letter-spacing: -0.01em; }
html:root .range-box { background: var(--canvas-elevated); }
html:root input:is([type="radio"], [type="checkbox"]) { accent-color: ${s.getPropertyValue("--marca").trim()}; }
@media (min-width: 801px) { html:root .graph .tick text { font-size: 11.5px; } }`;
}

/** O que a tela do Anki recebe para se vestir. `colecao`: os gráficos passam do baralho atual para a
 *  coleção inteira. `baralho`: o nome que o filtro mostra no lugar de "baralho". */
export function roupa(o: { colecao?: boolean; baralho?: string } = {}) {
  return { ritfer: "vestir", css: estilo(), termos: TERMOS.map(([de, para]) => [de.source, para]), colecao: !!o.colecao, baralho: o.baralho ?? "" };
}
