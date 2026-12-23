// Ritfer: o texto que chega de fora para o leitor. Um Atalho do iOS (menu Compartilhar) ou um
// link abre o app com `#ler=<texto codificado>`. O fragmento (depois do #) nunca vai ao
// servidor: o navegador não o manda no pedido da página. O app lê, tira da barra de
// endereço (não fica no histórico nem num favorito) e abre o texto no Ler.
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later

/** O leitor desenha cada palavra como um botão: acima disso a página fica pesada no iPhone
 *  (20 mil caracteres são umas 3.500 palavras, uns 15 minutos de leitura). */
export const LIMITE_TEXTO = 20_000;

export interface TextoDeFora {
  /** o texto a abrir; vazio quando não veio nada aproveitável */
  texto: string;
  /** o que dizer à pessoa (texto vazio, cortado ou estragado no caminho); vazio quando deu tudo certo */
  aviso: string;
}

/** Arruma um texto colado ou recebido: quebras de linha do Windows, espaços sobrando e o limite.
 *  Acima do limite, corta no fim da última frase antes dele e avisa. */
export function prepararTexto(bruto: string): TextoDeFora {
  const t = bruto.replace(/\r\n?/g, "\n").replace(/[ \t\u00a0]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
  if (!t) return { texto: "", aviso: "Nenhum texto chegou. Cole um texto abaixo." };
  if (t.length <= LIMITE_TEXTO) return { texto: t, aviso: "" };
  const corte = t.slice(0, LIMITE_TEXTO);
  const fimFrase = Math.max(corte.lastIndexOf(". "), corte.lastIndexOf(".\n"), corte.lastIndexOf("? "), corte.lastIndexOf("! "), corte.lastIndexOf("\n\n"), corte.lastIndexOf("。"));
  const texto = (fimFrase > LIMITE_TEXTO * 0.8 ? corte.slice(0, fimFrase + 1) : corte).trim();
  const mil = (n: number) => Math.round(n / 1000).toLocaleString("pt-BR");
  return { texto, aviso: `O texto tinha ${mil(t.length)} mil caracteres. Abri o começo (até ${mil(LIMITE_TEXTO)} mil).` };
}

/** Lê `#ler=` de um fragmento. Devolve null quando o fragmento não é do leitor. */
export function lerFragmento(hash: string): TextoDeFora | null {
  if (!hash.startsWith("#ler=")) return null;
  // "+" é espaço na codificação de formulário; um "+" de verdade chega como %2B
  const cru = hash.slice(5).replace(/\+/g, " ");
  try {
    return prepararTexto(decodeURIComponent(cru));
  } catch {
    // codificação quebrada (o link foi cortado no meio de um %XX, por exemplo): aproveita o que der
    const salvo = cru.replace(/%(?![0-9a-f]{2})/gi, "%25").replace(/(?:%[0-9a-f]{2})+/gi, (m) => { try { return decodeURIComponent(m); } catch { return ""; } });
    const r = prepararTexto(salvo);
    return r.texto ? { texto: r.texto, aviso: "Parte do texto chegou estragada (acentos ou símbolos podem faltar)." } : r;
  }
}

/** Tira o `#ler=` da barra de endereço sem recarregar e sem criar entrada no histórico. */
export function limparFragmento(): void {
  try { history.replaceState(history.state, "", location.pathname + location.search); } catch { /* fica na barra; não atrapalha */ }
}
