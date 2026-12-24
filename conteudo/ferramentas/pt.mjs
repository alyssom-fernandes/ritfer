// Ritfer: o português das traduções como se escreve hoje no Brasil. As fontes livres misturam grafia de antes da reforma
// ("cinqüenta", "assembléia"), palavra só de Portugal ("travagem"), duas opções numa ("de/em equipe") e nota de verbete
// entre parênteses ("exótico (organismo)"), que cortada na vírgula deixa sobra ("por exemplo)").
const AQUI = {
  travagem: "frenagem", "pequeno-almoço": "café da manhã", parvo: "bobo", parvoíce: "bobagem", directiva: "diretiva", factor: "fator", "retractar-se": "retratar-se",
  "auto-estrada": "autoestrada", "desporto de combate": "esporte de combate", "desportos/esportes aquáticos": "esportes aquáticos", "plano de acção": "plano de ação",
  "motorista de autocarro/ônibus": "motorista de ônibus", "Pai Natal/Papai Noel": "Papai Noel", "quadra de ténis/tênis": "quadra de tênis", "suco /sumo /extrato de limão": "suco de limão",
  "planta da família Cactaceae": "cacto", "este/neste ano": "neste ano", "água de fonte/nascente": "água de nascente", "comida/ração para cachorros/cães": "ração para cachorro",
  "comida/ração de/para gato": "ração para gato", "fazer crochet/croché/crochê": "fazer crochê", "trabalho de/em equipe": "trabalho em equipe", "vai/vá embora": "ir embora",
};
const VELHA = [
  [/ü(?=[ei])/g, "u"], [/éi(?=[ao]s?(?![\p{L}]))/gu, "ei"], [/ói(?=[aeo]s?(?![\p{L}]))/gu, "oi"], [/ói(?=[cd][ao]s?(?![\p{L}]))/gu, "oi"], [/ôo/g, "oo"], [/êem/g, "eem"],
  [/(?<![\p{L}])pólo/gu, "polo"], [/(?<![\p{L}])pêlo/gu, "pelo"], [/(?<![\p{L}])pêra(?![\p{L}])/gu, "pera"],
];
const soUma = (l) => l.replace(/([\p{L}-]+)\s?\/\s?[\p{L}-]+(?:\s?\/\s?[\p{L}-]+)*/gu, "$1");

// definição ou nota de gramática no lugar da tradução ("fazer algo ficar azul", "presente do verbo borrow"): não serve de resposta num cartão
const DEFINE = /^(?:fazer algo |tornar algo |dar formato d|ato de |algo que |aquele que |usad[oa] (?:para|em|no|na) |utilizad[oa] (?:para|em) |diz-se d|relativ[oa] (?:a|à|ao|ou) |(?:presente|passado|particípio)(?: simples)? do verbo |plural de \p{L}+$|leitura em katakana|imperativo |variante (?:ortográfica )?de |grafia (?:alternativa|obsoleta|antiga) |prenome (?:masc|fem)|nome (?:da|de) (?:oitava |décima\S* )?letra|nome de diversas|o nome d|o gerenciamento |um certo tipo |a centésima |indicando |suprir um |more commonly)/iu;
/** Uma tradução limpa, ou "" quando o que sobrou não diz nada. */
export function limpaPt(p) {
  let x = p.trim();
  if (AQUI[x]) return AQUI[x];
  if (/^\(?(?:eu|você|ele|ela|nós|eles|elas)(?:\/\p{L}+)?\)/u.test(x)) return x; // "(eu) sou" ensina quem fala
  if (/^[^(]*\)/.test(x) || /^etc\.?$/i.test(x) || DEFINE.test(x)) return "";
  x = x.replace(/ m (?:headshot|or f .*|crise .*)$/, "");
  x = x.replace(/\((-se|para)\)/g, "$1");
  while (/\([^()]*\)/.test(x)) x = x.replace(/\([^()]*\)/g, " ");
  x = x.replace(/\(.*$/, " ").replace(/["“”]/g, "").replace(/[!…]+$/, "").replace(/\s*\.\.\.\s*/g, " … ");
  x = soUma(x).replace(/\s*[:;].*$/, "");
  if (!/^[Ff]ührer/.test(x)) for (const [de, para] of VELHA) x = x.replace(de, para);
  x = x.replace(/\s+/g, " ").trim();
  return AQUI[x] ?? x;
}
/** A lista de um sentido: limpa e sem repetir. "Por exemplo" só vale abrindo a lista (例えば); no meio, é sobra de corte. */
export const limpaLista = (l) => [...new Set(l.map(limpaPt).filter(Boolean))].filter((p, i) => !i || !/^por exemplo$/i.test(p));
/** O que não pode aparecer numa tradução pronta (a prova dos pacotes cobra). */
export const ptEstranho = (p) => p !== limpaPt(p) || /[()[\]<>=*]/.test(p) && !/^\((?:eu|você|ele|ela|nós|eles|elas)/.test(p);
