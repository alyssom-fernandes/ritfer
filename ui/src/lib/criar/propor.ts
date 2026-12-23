// Ritfer: de um texto, uma lista ou uma tabela saem cartões propostos, por regras e sem IA. Cada proposta diz de
// que trecho saiu (`ini`, `fim`) e por qual regra; o que nenhuma regra entende fica de fora, sem invenção. Na
// dúvida, não propõe: uma proposta ruim custa mais que uma que faltou (a pessoa toca no trecho e faz a lacuna).
//   propor(texto)  o que a tela mostra; o texto já arrumado volta junto, e as posições são dele
//   tabela.ts      linhas e colunas
// A medida das regras em textos está em propor.teste.mjs. Só importa módulos puros: roda no Node.
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later
import { lerTabela, propostasDaTabela, type Tabela } from "./tabela";

export type Regra = "par" | "tabela" | "pergunta" | "definicao" | "nome" | "lista" | "funcao" | "numero" | "data" | "quem" | "sigla" | "pena" | "ia" | "mao";
export interface Proposta {
  tipo: "basico" | "lacuna";
  /** texto puro; na lacuna, com {{c1::…}}; a quebra de linha é \n */
  frente: string;
  verso: string;
  etiquetas: string[];
  regra: Regra;
  ini: number; fim: number;
}
export interface Lido { texto: string; forma: "tabela" | "lista" | "texto"; propostas: Proposta[]; tabela: Tabela | null }

/** Como a tela diz de onde o cartão saiu. */
export const DE_ONDE: Record<Regra, string> = {
  par: "Termo e definição", tabela: "Linha da tabela", pergunta: "Pergunta e resposta", definicao: "Definição", nome: "Nome", lista: "Enumeração",
  funcao: "Função", numero: "Número", data: "Data", quem: "Quem fez", sigla: "Sigla", pena: "Pena", ia: "IA", mao: "Seu",
};

// ------------------------------------------------------------------ arrumar o texto
/** Tira o que é do papel e não do texto: a linha quebrada no meio da frase, o hífen de fim de linha, espaços a mais. */
export function arrumar(texto: string): string {
  const linhas = texto.replace(/\r\n?/g, "\n").replace(/[\u00ad\u200b\ufeff]/g, "").replace(/[\u00a0\u2007\u202f]/g, " ").split("\n").map((l) => l.replace(/[ \f\v]+$/g, ""));
  // só junta num texto quebrado pela largura da página: numa anotação, cada linha é uma coisa
  const cheias = linhas.filter((l) => l.trim()), largura = Math.max(0, ...cheias.map((l) => l.length));
  const quebrado = largura >= 40 && cheias.filter((l) => l.length > largura * 0.75).length * 2 > cheias.length && cheias.filter((l) => parDaLinha(l.trim())).length * 4 < cheias.length;
  const saida: string[] = [];
  for (const l of linhas) {
    const antes = saida.at(-1) ?? "", aqui = l.trimStart();
    if (quebrado && !antes.includes("\t") && !l.includes("\t") && antes.length > 34 && aqui && !TOPICO.test(aqui)) {
      if (/\p{Ll}-$/u.test(antes) && /^\p{Ll}/u.test(aqui)) { saida[saida.length - 1] = antes.slice(0, -1) + aqui; continue; }
      if (/[\p{Ll}\p{N},]$/u.test(antes) && /^[\p{Ll}\p{N}(]/u.test(aqui) && !/^\d+[.)]\s/.test(aqui)) { saida[saida.length - 1] = `${antes} ${aqui}`; continue; }
    }
    saida.push(l);
  }
  return saida.join("\n").replace(/\n{3,}/g, "\n\n").replace(/^\n+|\s+$/g, "");
}

// ------------------------------------------------------------------ peças
const TOPICO = /^(?:[-•*–—·▪◦►✓]\s+|\(?\d{1,3}[.)]\s+|\(?[a-z]\)\s+)/;
const INCISO = /^[IVXL]+\s*[-–—.)]\s+/;
const palavras = (t: string) => t.split(/\s+/).filter(Boolean).length;
export const maiuscula = (t: string) => t.charAt(0).toLocaleUpperCase("pt-BR") + t.slice(1);
/** a primeira letra pequena, menos em sigla ("STF", "DNA próprio") */
const minuscula = (t: string) => (/^\p{Lu}[\p{Lu}\d]/u.test(t) ? t : t.charAt(0).toLocaleLowerCase("pt-BR") + t.slice(1));
const semPonto = (t: string) => t.trim().replace(/[.;,\s]+$/, "");
const ARTIGO = /^(?:o|a|os|as)\s+/i;

/** começa apontando para outra frase: sozinha, no cartão, não se entende */
const APONTA = /^(?:e|mas|porém|contudo|entretanto|todavia|portanto|logo|assim|então|já|também|além|ainda|depois|antes|isso|isto|aquilo|el[ea]s?|est[ea]s?|ess[ea]s?|aquel[ea]s?|nest[ea]s?|ness[ea]s?|naquel[ea]s?|dest[ea]s?|dess[ea]s?|del[ea]s?|nel[ea]s?|seus?|suas?|por isso|por fim|por exemplo|ou seja|nesse caso|a partir d(?:aí|isso)|tal|tais|o mesmo|a mesma|outr[oa]s?|ambos|ambas|muit[oa]s?|algu(?:m|ns|mas?))(?=[\s,])/i;
/** o verbo na frente, sem dizer de quem se fala: "Durou 21 anos." */
const SEM_SUJEITO = /^(?:tem|têm|teve|durou|dura|foi|foram|era|eram|possui|possuem|ocorre|ocorreu|ocupa|fica|ficou|mede|pesa|vive|vivem|nasceu|morreu|começou|terminou|acabou|é (?:um|uma|o|a|compost|formad|dividid|feit|tamb)|são (?:el|ess|est))(?=\p{L}*[\s,])/iu;
/** começa por um termo que só se entende com o título: "Rendimento", "Prazo" */
const GENERICO = /^(?:rendimento|tempo|duração|prazos?|valor|autor|ano|data|conceito|definição|características?|causas?|consequências?|exemplos?|objetivos?|função|funções|cabimento|competência|natureza|validade|onde|quando|quem|como|por ?que|para que|local|tipos?|efeitos?|sintomas?|tratamento|diagnóstico|vantagens?|desvantagens?|requisitos?|elementos?|sujeitos?|pena|fórmula|unidade|origem|sanção|exceç(?:ão|ões)|regra)\b/i;
/** rótulo que não é matéria de cartão */
const ROTULO = /^(?:atenção|obs|observaç(?:ão|ões)|nota|notas|dica|dicas|importante|lembrete|lembrar|fonte|fontes|referências?|bibliografia|ex|exemplo|p\.? ?s|resumo|aula|capítulo|unidade|página|tarefa|exercícios?|dever|ingredientes|materiais|modo de (?:preparo|fazer)|preparo|telefone|e-?mail|site|https?|professora?|prof|aluno|nome|turma|data)\.?$/i;
/** um verbo no lado esquerdo diz que aquilo é frase, e não termo */
const VERBO = /(?:^|\s)(?:é|são|foi|foram|era|eram|será|serão|tem|têm|teve|há|houve|está|estão|pode|podem|deve|devem|compõe-se|compõem-se|divide-se|dividem-se|constitui|constitui-se|inclui|incluem|consiste|chama-se|entende-se|considera-se|disse|afirma|segundo)(?=\s|$)/i;
/** onde a frase vira outra: "… bioma do país | e ocupa 24%" */
const OUTRA_ORACAO = /,? e (?:é|são|foi|foram|tem|têm|ocupa|ocupam|fica|ficam|serve|servem|produz|produzem|pode|podem|deve|devem|influencia|criou|existe|vive|vivem|recebe|usa|faz|fazem|se\s|não\s|\p{Ll}{3,}(?:ou|iu|eu)(?=\s))/u;

interface Frase { t: string; ini: number; fim: number }
const ABREVIA = /(?:^|[\s(])(?:art|arts|dr|dra|sr|sra|prof|profa|inc|n|nº|p|pp|pág|cap|séc|ex|fig|tab|vol|ed|al|obs|etc|cf|av|st|sta|km|hab|a\.C|d\.C)\.$/i;
const INICIAL = /(?:^|[\s(])\p{Lu}\.$/u;
/** As frases de um parágrafo, com a posição de cada uma. */
export function frasesDe(t: string, base = 0): Frase[] {
  const saida: Frase[] = [];
  let ini = 0;
  const por = (fim: number) => { const c = t.slice(ini, fim), e = c.length - c.trimStart().length, s = c.trim(); if (s) saida.push({ t: s, ini: base + ini + e, fim: base + ini + e + s.length }); ini = fim; };
  for (const m of t.matchAll(/[.!?…]+["”’)]*(?=\s+["“‘(]?[\p{Lu}\p{N}§])/gu)) {
    const fim = m.index + m[0].length;
    const ate = t.slice(ini, m.index + 1);
    if (m[0][0] === "." && (ABREVIA.test(ate) || INICIAL.test(ate))) continue;
    por(fim);
  }
  por(t.length);
  return saida;
}

// ------------------------------------------------------------------ enumerações
function itensDe(t: string): string[] | null {
  const partes = semPonto(t).split(/\s*;\s*(?:e\s+)?|,\s+(?:e\s+)?/).filter(Boolean);
  if (!/;/.test(t)) { const u = partes.pop() ?? "", m = /^(.*?\S)\s+e\s+(\S.*)$/.exec(u); if (m) partes.push(m[1], m[2]); else partes.push(u); }
  if (partes.length < 2 || partes.length > 9 || partes.some((p) => !p || palavras(p) > 9 || VERBO.test(p))) return null;
  return partes;
}
const emLinhas = (l: string[]) => l.map((x) => maiuscula(semPonto(x))).join("\n");
/** "os" ou "as", pelo fim da palavra; sem certeza, nada */
function artigoDe(nome: string): string {
  const n = (/^\p{L}+/u.exec(nome)?.[0] ?? "").toLocaleLowerCase("pt-BR");
  if (/^(?:fases|partes|classes|bases|leis|redes|artes|raízes|vozes|mulheres|etapas|ordens|origens|imagens|vantagens)$/.test(n) || /(?:as|ções|sões|dades|gens|tudes)$/.test(n) && !/(?:emas|omas|ogramas|istas)$/.test(n)) return "as ";
  return /(?:os|es|is|ns|as)$/.test(n) ? "os " : "";
}

// ------------------------------------------------------------------ números e datas
const NUM = String.raw`(?:\d{1,3}(?:\.\d{3})+(?:,\d+)?|\d+(?:[.,/]\d+)?)`;
const POR_EXTENSO = "um|uma|dois|duas|três|quatro|cinco|seis|sete|oito|nove|dez|onze|doze|treze|quatorze|catorze|quinze|dezesseis|dezessete|dezoito|dezenove|vinte|trinta|quarenta|cinquenta|sessenta|setenta|oitenta|noventa|cem|cento|duzentos|trezentos|quinhentos|mil";
const EXTENSO = String.raw`(?:${POR_EXTENSO})(?: e (?:${POR_EXTENSO}))*`;
const UNIDADE = String.raw`(?:dias? úteis|dias? corridos|dias?|horas?|minutos?|segundos?|semanas?|m[eê]s(?:es)?|anos?|séculos?|por cento|km/h|km²|km|m/s²?|m²|m³|mmHg|cm|mm|mg|kg|ml|mL|quilômetros?|metros?|centímetros?|milímetros?|quilos?|gramas?|toneladas?|litros?|°\s?C|º\s?C|graus(?: Celsius)?|pontos?|reais|xícaras?(?: de chá)?|colheres?(?: de (?:sopa|chá|café|sobremesa))?|fatias|porções|batimentos por minuto|bpm|h|g|m|L)(?![\p{L}\d])`;
const VEZ = String.raw`(?:${NUM}|${EXTENSO})`;
const COM_UNIDADE = new RegExp(String.raw`(?<![\p{L}\d.,/])(?:(?:R\$|US\$|€)\s?${NUM}(?: mil| milhões| bilhões)?|(?<=pH (?:de |é )?)${NUM}|${NUM}(?:\s?%)(?:\s(?:a|e|ou)\s${NUM}\s?%)?|${VEZ}(?:\s(?:a|e|ou|por|x)\s${VEZ})?\s?${UNIDADE})`, "giu");
const FRACAO = /(?<!\p{L})(?:um terço|dois terços|três quintos|um quinto|um quarto|três quartos|um décimo|metade mais um|maioria (?:absoluta|simples|relativa))(?!\p{L})/giu;
/** um número seguido do que ele conta: "46 cromossomos", "três Senadores" */
const CONTAGEM = new RegExp(String.raw`(?<![\p{L}\d.,/])(${NUM}(?:\s(?:a|e)\s${NUM})?(?:\s(?:mil|milhões|bilhões))?|(?!um\s|uma\s|dois lados|duas vezes)${EXTENSO})(?=\s(?:de\s)?\p{L}{3,}(?:s|ões)(?!\p{L}))`, "giu");
const SOLTO = new RegExp(String.raw`(?<![\p{L}\d.,/])${NUM}(?![\p{L}\d/%]|[.,]\d)`, "gu");
const MES = "janeiro|fevereiro|março|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro";
const DATA = new RegExp(String.raw`(?<![\p{L}\d.,])(?:(?:\d{1,2}|1º) de (?:${MES})(?: de \d{3,4})?|(?:${MES}) de \d{3,4}|(?<=\b(?:de|entre)\s)\d{4} (?:a|e) \d{4}|(?<=\b(?:em|de|desde|até|ano de)\s)\d{4}(?!\d)|séculos? [IVX]+(?: a\.C\.| d\.C\.)?)`, "giu");
/** o que vem antes diz que o número é um endereço, e não um fato */
const REFERENCIA = /(?:\bart\.?|\barts\.?|artigos?|\blei(?: complementar)?(?: n[ºo.°]*)?|inciso|§+|páginas?|\bp\.|\bpág\.|capítulo|\bn[ºo°]\.?|\bitem|anexo|figura|tabela|questão|aula|decreto|súmula|resolução|exercícios?|unidade|\bpasso)\s*$/i;

interface Trecho { a: number; b: number }
function achar(t: string, re: RegExp, ja: Trecho[] = []): Trecho[] {
  const l: Trecho[] = [];
  for (const m of t.matchAll(re)) {
    const a = m.index, b = a + m[0].length;
    if (REFERENCIA.test(t.slice(0, a)) || [...ja, ...l].some((x) => a < x.b && b > x.a)) continue;
    if (/^uma? /i.test(m[0]) && !/ (?:a|e|ou|por) /.test(m[0])) continue; // "um ano" raramente é a pergunta
    l.push({ a, b });
  }
  return l;
}
export function comLacunas(t: string, l: Trecho[]): string {
  let s = "", em = 0;
  [...l].sort((x, y) => x.a - y.a).forEach((x, i) => { s += `${t.slice(em, x.a)}{{c${i + 1}::${t.slice(x.a, x.b)}}}`; em = x.b; });
  return s + t.slice(em);
}
function numerosDe(t: string): Trecho[] {
  const l = achar(t, COM_UNIDADE);
  l.push(...achar(t, FRACAO, l));
  const datas = achar(t, DATA);
  l.push(...achar(t, CONTAGEM, [...l, ...datas]).filter((x) => !/^\d{4}$/.test(t.slice(x.a, x.b))));
  // "soma 5 pontos, a média, 4, e a leve, 3": os outros da mesma série
  if (l.length) l.push(...achar(t, SOLTO, [...l, ...datas]).filter((x) => !/^(?:1[0-9]|20)\d\d$/.test(t.slice(x.a, x.b))));
  return l.sort((x, y) => x.a - y.a).slice(0, 4);
}

// ------------------------------------------------------------------ quem fez
const NOME = String.raw`\p{Lu}[\p{L}’'-]+(?: (?:(?:d[aeo]s?|e) )?(?:\p{Lu}[\p{L}’'-]+|[IVX]+))*`;
const FEZ = new RegExp(String.raw`^((?:[OA] (?:\p{Ll}+ )?)?${NOME}) (?=\p{Ll}{3,}(?:ou|iu|eu)\s(?!se\b))`, "u");
const POR_QUEM = new RegExp(String.raw`\b(?:foi|foram|é|são) \p{Ll}+(?:[ai]d|t|st|scrit|eit)[oa]s? (?:por|pel[oa]s?) ((?:\p{Ll}+ )?${NOME})`, "u");
const NAO_E_NOME = /^(?:Tudo|Nada|Ninguém|Alguém|Quem|Cada|Todos?|Todas?|Qualquer|Muit[oa]s?|Pouc[oa]s?|Algu\p{L}+|Quando|Onde|Depois|Antes|Assim|Logo|Hoje|Ontem|O governo|A população)\b/u;
function quemFez(t: string): Trecho | null {
  const m = FEZ.exec(t);
  if (m && !NAO_E_NOME.test(m[1]) && palavras(m[1]) <= 6) { const a = /^[OA] /.exec(m[1]) ? 2 : 0; return { a, b: m[1].length }; }
  const p = POR_QUEM.exec(t);
  return p ? { a: p.index + p[0].length - p[1].length, b: p.index + p[0].length } : null;
}

// ------------------------------------------------------------------ uma frase
type Meia = Pick<Proposta, "tipo" | "frente" | "verso" | "regra">;
const par = (frente: string, verso: string, regra: Regra): Meia => ({ tipo: "basico", frente: frente.trim(), verso: maiuscula(semPonto(verso)), regra });
const DE_COM = (x: string) => x.replace(/^(o|a|os|as)\s+/i, (_t, a: string) => `d${a.toLowerCase()} `).replace(/^(?!d[oa]s? )/, "de ");
const ADJETIVO = /^(?:\p{L}+(?:ad|id)[oa]s|\p{L}+(?:áveis|íveis|osos|osas|ivos|ivas|entes|antes)|muito|mais|menos|tão|bem|iguais|capazes|comuns|grandes|pequen[oa]s|chamad[oa]s|conhecid[oa]s|necessári[oa]s|dois|duas|três|quatro|cinco|seis|sete|oito|nove|dez|\d+)(?=\s|$)/iu;
const SUPERLATIVO = /^(?:o|a|os|as) (?:(?:segund|terceir|quart)[oa] )?(?:maior|menor|melhor|pior|principal|principais|maiores|menores|únic[oa]s?|primeir[oa]s?|últim[oa]s?|mais|menos)\b/i;
const PESSOA = /^(?:Dom|Dona|Marechal|General|Barão|Princesa|Santo|São|Papa|Rei|Rainha|Padre)\s|^\p{Lu}[\p{L}’'-]+(?: (?:d[aeo]s? )?(?:\p{Lu}[\p{L}’'-]+|[IVX]+))+$/u;

export function daFrase(frase: string): Meia | null {
  const t = semPonto(frase), n = palavras(t);
  if (n < 4 || n > 48 || /\?$/.test(frase) || /https?:|@/.test(t)) return null;
  const aponta = APONTA.test(t);
  let m: RegExpExecArray | null;

  // enumeração: "São fases da mitose: a, b e c", "O coração tem quatro cavidades: a e b"
  if ((m = /^([^:]{8,220}):\s+([^:]+)$/.exec(t)) && !/^(?:seus?|suas?|el[ea]s?|ess[ea]s?|est[ea]s?)\s/i.test(t)) {
    const itens = itensDe(m[2]), antes = maiuscula(m[1].trim().replace(/^(?:antes|depois) d(?:el[ea]s?|isso), /i, ""));
    if (itens && (itens.length > 2 || /\b(?:dois|duas|três|quatro|cinco|\d+)\b/i.test(antes))) {
      const sao = /^(?:são|eram|foram) (?:(?:os|as) )?(.+)$/i.exec(antes), fim = /^((?:os|as) .+?) (?:são|eram)$/i.exec(antes);
      return { tipo: "basico", regra: "lista", verso: emLinhas(itens),
        frente: sao ? `Quais são ${artigoDe(sao[1])}${sao[1]}?` : fim ? `Quais são ${minuscula(fim[1])}?` : `${antes}: quais?` };
    }
  }
  // "São Poderes da União, independentes e harmônicos entre si, o Legislativo, o Executivo e o Judiciário"
  if ((m = /^São (\p{L}[^,:]{3,60}?)(?:,[^:]*?,)? ((?:o|a|os|as) [^:]+)$/u.exec(t))) {
    const itens = itensDe(m[2]);
    if (itens && itens.length > 2 && itens.every((i) => ARTIGO.test(i))) return { tipo: "basico", regra: "lista", frente: `Quais são ${artigoDe(m[1])}${m[1]}?`, verso: emLinhas(itens) };
  }
  if (aponta) return null;

  // o nome de uma coisa
  if ((m = /^(?:Chama|Denomina)-se (\S+(?: \S+){0,4}?) ((?:o|a|os|as) .{12,})$/i.exec(t))) return par(`Como se chama ${m[2]}?`, m[1], "nome");
  if ((m = /^(?:Entende-se por|Considera-se|Define-se|Conceitua-se) (\S+(?: \S+){0,4}?)(?: como)?,? ((?:o|a|os|as|aquel[ea]s?|quem|todo|toda|qualquer) .{8,})$/i.exec(t))) return par(`O que é ${m[1]}?`, m[2], "definicao");
  if ((m = /^(.{12,160}?),? (?:chama-se|se chama|denomina-se|recebe o nome de|(?:é|são|foi|ficou|ficaram|foram) (?:chamad|denominad|conhecid)[oa]s?(?: como| de)?) (\S+(?: \S+){0,5})$/i.exec(t)) && !VERBO.test(m[1])) return par(`Como se chama ${minuscula(m[1])}?`, m[2], "nome");
  if ((m = /^(.{3,60}?) é o nome (?:dado|que se dá) (ao|à|aos|às|a) (.{6,})$/i.exec(t))) return par(`Como se chama ${({ ao: "o ", à: "a ", aos: "os ", às: "as ", a: "" } as Record<string, string>)[m[2].toLowerCase()]}${m[3]}?`, m[1], "nome");

  // o que é
  if ((m = /^(.{2,70}?) (é|são|foi|foram|era|eram) (.{4,})$/.exec(t)) && palavras(m[1]) <= 7 && !/,|\bque\b/.test(m[1]) && !/^(?:não|em|no|na|nos|nas|para|por|com|se|ao|à|há|quando|como|cada|todo|toda|dirigir|é|um|uma)\s/i.test(`${m[1]} `)) {
    const [, x, v, y] = m, ser = v, varios = /^(?:são|foram|eram)$/.test(v);
    const comArtigo = ARTIGO.test(x), nomeado = comArtigo ? minuscula(x) : x;
    if (SUPERLATIVO.test(y)) {
      const c = OUTRA_ORACAO.exec(y), curto = c && palavras(y.slice(0, c.index)) > 3 ? y.slice(0, c.index) : y;
      if (palavras(curto) > 3) return par(`${varios ? "Quais" : "Qual"} ${ser} ${curto}?`, x, "definicao");
    } else if (comArtigo && /^\p{Lu}/u.test(y) && palavras(y.split(",")[0]) <= 6) return par(`Qual ${ser} ${nomeado}?`, y.split(",")[0], "definicao");
    else if (/^(?:o|a) \S/i.test(y) && comArtigo && palavras(y) <= 4) return par(`Qual ${ser} ${nomeado}?`, y, "definicao");
    else if (/^(?:o|a|os|as|um|uma|quando|qualquer|toda?) \S+ \S+/i.test(y) && !/^(?:um d|uma d|o nome )/i.test(y) || varios && /^\p{Ll}+s \p{L}+ \p{L}+/u.test(y) && !ADJETIVO.test(y)) {
      if (!comArtigo && (PESSOA.test(x) || (v === "foi" && palavras(x) === 1))) return par(`Quem ${ser} ${x}?`, y, "definicao");
      return par(`O que ${ser} ${comArtigo ? nomeado : `${varios && v !== "são" ? artigoDe(x) : ""}${minuscula(x)}`}?`, y, "definicao");
    }
  }
  // para que serve
  if ((m = /^((?:o|a|os|as) [^,]{3,60}?) (?:(?:tem|têm) (?:a função|o papel|a finalidade|o objetivo|como função|por finalidade|como objetivo|por objetivo) (?:de )?|servem? para |(?:é|são) responsáve(?:l|is) (por |pel))(.{5,})$/i.exec(t)) && !VERBO.test(m[1]))
    return par(`Qual é a função ${DE_COM(m[1])}?`, m[3], "funcao");

  if (SEM_SUJEITO.test(t) || n > 40) return null;
  // números, datas e quem fez: a frase inteira, com a parte coberta
  const numeros = numerosDe(t);
  if (numeros.length) return { tipo: "lacuna", frente: comLacunas(t, numeros), verso: "", regra: "numero" };
  const data = achar(t, DATA)[0], quem = quemFez(t);
  if (data || quem) return { tipo: "lacuna", frente: comLacunas(t, [data, quem].filter((x): x is Trecho => !!x)), verso: "", regra: data ? "data" : "quem" };
  return null;
}

/** "Supremo Tribunal Federal (STF)": o que a sigla quer dizer */
function siglasDe(t: string): { sigla: string; nome: string; ini: number; fim: number }[] {
  const l = [];
  for (const m of t.matchAll(/((?:\p{Lu}[\p{L}-]+)(?: (?:(?:d[aeo]s?|e|para|em|por) (?:[oa]s? )?)?\p{Lu}[\p{L}-]+)+) \((\p{Lu}[\p{L}]{1,8})\)/gu)) {
    const nome = m[1].replace(/^(?:O|A|Os|As) /, ""), s = m[2].toLowerCase(), n = nome.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "");
    let k = 0;
    for (const c of n) if (c === s[k]) k++;
    if (k === s.length && n[0] === s[0]) l.push({ sigla: m[2], nome, ini: m.index + m[0].indexOf(nome), fim: m.index + m[0].length });
  }
  return l;
}

// ------------------------------------------------------------------ linhas
interface Linha { ini: number; fim: number; t: string; marca: string; corpo: string; vazia: boolean }
function linhasDe(texto: string): Linha[] {
  const l: Linha[] = [];
  let em = 0;
  for (const bruta of texto.split("\n")) {
    const recuo = bruta.length - bruta.trimStart().length, t = bruta.trim(), marca = TOPICO.exec(t)?.[0] ?? "";
    l.push({ ini: em + recuo, fim: em + recuo + t.length, t, marca, corpo: t.slice(marca.length), vazia: !t });
    em += bruta.length + 1;
  }
  return l;
}
/** "termo: definição", "termo - definição", "termo = definição", "pergunta? resposta" */
export function parDaLinha(t: string): [string, string] | null {
  const q = /^([^?]{6,200}\?)\s*(?:[-–—:]\s*)?(?:R(?:esp(?:osta)?)?[.:]\s*)?(\S.*)$/.exec(t);
  if (q && !/\?/.test(q[2])) return [q[1], semPonto(q[2])];
  const m = /^(.{1,90}?)(?:\s*(?:->|→|=>|=)\s+|\s*:\s+|\s+[-–—]\s+)(\S.*)$/.exec(t);
  if (!m) return null;
  const a = m[1].replace(/^["“*_]+|["”*_]+$/g, "").trim(), b = semPonto(m[2]);
  if (!a || !b || palavras(a) > 8 || ROTULO.test(a) || VERBO.test(a) || /[.!;]\s/.test(a) || /,.*,/.test(a) || /^(?:pena|parágrafo|art\.?|§|inciso)\b/i.test(a)) return null;
  return [a, b];
}
const LEI = /^(?:Art\.?|Artigo)\s*(\d+(?:\.\d{3})?(?:-[A-Z])?)\s*[º°o]?\s*[.\-–—]?\s+(?=\S)/i;
const PARAGRAFO = /^(?:§\s*(\d+)\s*[º°o]?|(Parágrafo único))\s*[.\-–—]?\s+(?=\S)/i;

function lerTexto(texto: string): Proposta[] {
  const linhas = linhasDe(texto), saida: Proposta[] = [], cheias = linhas.filter((l) => !l.vazia);
  const por = (m: Meia | null, ini: number, fim: number) => { if (m && !saida.some((p) => p.frente === m.frente)) saida.push({ ...m, etiquetas: [], ini, fim }); };
  const pares = cheias.filter((l) => parDaLinha(l.corpo)).length;
  const curta = (l: Linha) => !l.marca && palavras(l.t) <= 10 && !/[.?!;,]$/.test(l.t) && !LEI.test(l.t) && !INCISO.test(l.t) && !PARAGRAFO.test(l.t);
  let doc = "", titulo = "", ref = "";
  for (let i = 0; i < linhas.length; i++) {
    const l = linhas[i];
    if (l.vazia) { titulo = ""; continue; }
    const seguinte = linhas[i + 1], depois = seguinte && !seguinte.vazia ? seguinte : undefined;
    // ---- a lei: o artigo, os incisos, os parágrafos e a pena
    const art = LEI.exec(l.t), pf = !art && ref ? PARAGRAFO.exec(l.t) : null;
    if (art || pf) {
      if (art) ref = `art. ${art[1]}${Number(art[1]) < 10 ? "º" : ""}`;
      const onde = pf ? `${ref}, ${pf[1] ? `§ ${pf[1]}${Number(pf[1]) < 10 ? "º" : ""}` : "parágrafo único"}` : ref;
      const corpo = l.t.slice((art ?? pf)![0].length), base = l.fim - corpo.length;
      if (/:$/.test(corpo) && depois) {
        const pena = /^Pena\s*[-–—:]\s*(.+)$/i.exec(depois.t);
        if (pena && art) { por({ tipo: "basico", regra: "pena", frente: `Qual é a pena para ${minuscula(corpo.slice(0, -1))} (${onde})?`, verso: maiuscula(semPonto(pena[1])) }, l.ini, depois.fim); i++; continue; }
        const itens: Linha[] = [];
        while (linhas[i + 1 + itens.length] && (INCISO.test(linhas[i + 1 + itens.length].t) || (linhas[i + 1 + itens.length].marca && !linhas[i + 1 + itens.length].vazia))) itens.push(linhas[i + 1 + itens.length]);
        if (itens.length > 1 && !itens.some((x) => /:$/.test(x.t))) {
          if (itens.length <= 8 && itens.every((x) => palavras(x.t) <= 22)) por({ tipo: "basico", regra: "lista", frente: `${corpo.slice(0, -1)}: quais? (${onde})`, verso: emLinhas(itens.map((x) => x.t.replace(INCISO, "").slice(INCISO.test(x.t) ? 0 : x.marca.length).replace(/;?\s+e?$/, ""))) }, l.ini, itens.at(-1)!.fim);
          i += itens.length; continue;
        }
      }
      for (const f of frasesDe(corpo, base)) { const m = daFrase(f.t); if (m) por({ ...m, frente: m.frente.endsWith("?") ? m.frente.replace(/\?$/, ` (${onde})?`) : `${m.frente} (${onde})` }, f.ini, f.fim); }
      continue;
    }
    if (INCISO.test(l.t) && ref) continue;
    // ---- título: do texto (a primeira linha) ou de um grupo de tópicos
    const p = parDaLinha(l.corpo);
    if (!doc && !saida.length && curta(l) && !depois && linhas[i + 1] && !(p && pares * 2 > cheias.length && !/(?:^|\s)(?:aula|capítulo|unidade|resumo|módulo|tema)(?=[\s:]|$)/i.test(l.t))) { doc = l.t.replace(/:$/, ""); continue; }
    if (curta(l) && (!p || /:$/.test(l.t)) && depois?.marca) {
      const grupo: Linha[] = [];
      for (let k = i + 1; linhas[k] && !linhas[k].vazia && linhas[k].marca; k++) grupo.push(linhas[k]);
      titulo = l.t.replace(/\s*:$/, "");
      const simples = grupo.every((x) => !parDaLinha(x.corpo) && palavras(x.corpo) <= 9 && !/[.?!]$/.test(x.corpo) && !numerosDe(x.corpo).length);
      if (simples && grupo.length > 1 && grupo.length <= 9 && !ROTULO.test(titulo) && !/^\d/.test(grupo[0].corpo)) {
        por({ tipo: "basico", regra: "lista", frente: `${titulo}: quais são? (${grupo.length})`, verso: emLinhas(grupo.map((x) => x.corpo)) }, l.ini, grupo.at(-1)!.fim);
        i += grupo.length;
      }
      if (ROTULO.test(titulo)) titulo = doc;
      continue;
    }
    if (/:$/.test(l.t) && ROTULO.test(l.t.replace(/\s*:$/, ""))) { titulo = doc; continue; }
    // ---- a pergunta numa linha e a resposta na outra
    if (/\?$/.test(l.corpo) && depois && !/\?$/.test(depois.t) && palavras(l.corpo) > 2) {
      por(par(l.corpo, depois.corpo.replace(/^R(?:esp(?:osta)?)?[.:]\s*/, ""), "pergunta"), l.ini, depois.fim); i++; continue;
    }
    // ---- termo e definição na mesma linha
    if (p) {
      const cabeca = /\?$/.test(p[0]) ? "" : l.marca && titulo ? titulo : GENERICO.test(p[0]) ? titulo || doc : "";
      por(par(cabeca ? `${cabeca}: ${minuscula(p[0])}` : p[0], p[1], /\?$/.test(p[0]) ? "pergunta" : "par"), l.ini, l.fim); continue;
    }
    if (ROTULO.test(l.corpo.split(":")[0])) continue;
    // ---- texto corrido; o tópico curto com número leva o título junto
    for (const f of frasesDe(l.corpo, l.fim - l.corpo.length)) {
      const num = l.marca && titulo && !/[.!?]$/.test(l.t) && palavras(f.t) <= 9 ? numerosDe(f.t) : [];
      if (num.length) { por({ tipo: "lacuna", regra: "numero", verso: "", frente: `${titulo}: ${comLacunas(f.t, num)}` }, f.ini, f.fim); continue; }
      // o tópico que continua uma frase de cima ("os maiores de setenta anos") não se entende sozinho
      if (!(l.marca && /^\p{Ll}/u.test(f.t))) por(daFrase(f.t), f.ini, f.fim);
      for (const s of siglasDe(f.t)) por({ tipo: "basico", regra: "sigla", frente: `O que quer dizer ${s.sigla}?`, verso: s.nome }, f.ini + s.ini, f.ini + s.fim);
    }
  }
  return saida;
}

export function propor(bruto: string, ajuste: Partial<Pick<Tabela, "frente" | "verso" | "juntas" | "etiquetas" | "cabecalho">> = {}): Lido {
  const tab = lerTabela(bruto);
  if (tab) { const t = { ...tab, ...ajuste }; return { texto: bruto, forma: "tabela", tabela: t, propostas: propostasDaTabela(t) }; }
  const texto = arrumar(bruto), propostas = lerTexto(texto);
  const linhas = texto.split("\n").filter((l) => l.trim()).length;
  return { texto, forma: propostas.filter((p) => p.regra === "par" || p.regra === "pergunta").length * 2 >= linhas ? "lista" : "texto", propostas, tabela: null };
}
