// Ritfer: o voltar do navegador e do sistema (o gesto do iPhone, o botão do Android, Alt+←).
// Cada coisa aberta por cima de outra (uma folha, uma pergunta, a busca, uma tela depois do Hoje) é
// uma camada, com uma entrada no histórico. Voltar fecha a camada de cima; só com nada aberto, no
// Hoje, ele sai do app. Fechar pela tela tira a entrada do histórico, para não sobrar um voltar à toa.
//
//   $effect(() => (aberto ? camada(() => (aberto = false)) : undefined));   // num componente
//   onMount(() => camada(() => caixa.close()));                             // num <dialog>
//
// Quem recusa fechar (uma importação no meio) devolve `false`, e a camada continua.
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later

interface Camada { voltar: () => unknown }
const camadas: Camada[] = [];
/** em que altura do histórico a página está: 0 é a entrada com que o app abriu */
let real = 0;
/** um history.go pedido por nós, ainda a caminho */
let indo = false;
/** até onde ele leva: o Safari junta dois voltares seguidos num popstate só, e passar daqui é a pessoa que voltou */
let alvo = 0;
let espera: ReturnType<typeof setTimeout> | undefined;
let marcado = false;
let ligado = false;

const altura = (): number | null => {
  const n = (history.state as { ritfer?: unknown } | null)?.ritfer;
  return typeof n === "number" ? n : null;
};

const CONFERE = 700, VEZES = 8;
/** O popstate do nosso voltar ainda não veio. Página pesada demora, e pedir de novo valia por dois: fechava a tela de
 *  baixo ou saía do app. Então se olha onde a página está: no mesmo lugar, espera-se mais; quem se recusa a voltar
 *  por uns 6 s fica como está, até a próxima camada abrir ou fechar. */
function conferir(vez: number) {
  if (!indo) return;
  const n = altura();
  if (n === real) { if (vez < VEZES) espera = setTimeout(conferir, CONFERE, vez + 1); else indo = false; return; }
  indo = false;
  real = n ?? real;
  marcar();
}

/** Deixa o histórico com uma entrada por camada. Espera a tela assentar: fechar uma folha e abrir
 *  outra em seguida não mexe em nada. */
function acertar() {
  marcado = false;
  if (indo) return;
  if (real > camadas.length) {
    indo = true;
    alvo = camadas.length;
    history.go(alvo - real);
    clearTimeout(espera);
    espera = setTimeout(conferir, CONFERE, 1);
    return;
  }
  while (real < camadas.length) { real++; history.pushState({ ritfer: real }, ""); }
}
function marcar() {
  if (marcado) return;
  marcado = true;
  setTimeout(acertar, 0);
}

function aoVoltar() {
  const n = altura();
  // um endereço com # novo (#ler=…) cria uma entrada sem altura: ela passa a valer a de agora
  if (n === null) { real = camadas.length; history.replaceState({ ritfer: real }, ""); return; }
  real = n;
  if (indo) {
    indo = false;
    clearTimeout(espera);
    for (let k = n; k < alvo && camadas.length; k++) { const c = camadas.pop()!; if (c.voltar() === false) { camadas.push(c); break; } }
    marcar();
    return;
  }
  while (camadas.length > n) {
    const c = camadas.pop()!;
    if (c.voltar() === false) { camadas.push(c); break; }
  }
  marcar();
}

function ligar() {
  if (ligado || typeof window === "undefined") return;
  ligado = true;
  const n = altura();
  // a página recarregou com camadas abertas: o app volta ao começo, e o histórico também
  if (n === null) history.replaceState({ ritfer: 0 }, "");
  else real = n;
  // quem devolve a página à altura certa são as telas: no Safari, o navegador restaurava depois delas a
  // altura da entrada do histórico, e voltar de um exercício ou de um texto caía no topo
  history.scrollRestoration = "manual";
  addEventListener("popstate", aoVoltar);
  if (real) marcar();
}

/** Abre uma camada; devolve como fechá-la (quem fecha pela tela chama, o voltar não precisa). */
export function camada(voltar: () => unknown): () => void {
  ligar();
  const c: Camada = { voltar };
  camadas.push(c);
  marcar();
  return () => {
    const i = camadas.indexOf(c);
    if (i < 0) return;
    camadas.splice(i, 1);
    marcar();
  };
}
/** liga o histórico cedo, na abertura do app */
export const ligarVoltar = ligar;
