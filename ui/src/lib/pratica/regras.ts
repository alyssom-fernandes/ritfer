// Ritfer: os erros mais comuns de brasileiros no inglês, como regras locais.
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later
//
// Servem à escrita (marca o trecho e explica) e ao "Por que errei?". São regras de texto,
// não análise sintática: pegam o caso típico e podem deixar passar variações. Cada uma diz o
// padrão (o mesmo id dos contrastes, para o reparo e o banco de erros), o trecho, uma
// sugestão e a explicação em português. Quando a pessoa discorda, ela ignora a marca.
//
// Precisão vale mais que cobertura: um "erro" vai para o banco de erros e baixa a nota das
// situações, então uma regra que marca frase correta fica mais estrita ou vira "dica". As
// frases corretas que nenhuma regra pode marcar estão em regras.teste.mjs (rode antes de mudar).

export interface Achado {
  padrao: string;
  rotulo: string;
  inicio: number;
  fim: number;
  trecho: string;
  sugestao: string;
  explica: string;
  /** "dica" é só um lembrete (pode estar certo); "erro" é quase sempre erro */
  grau: "erro" | "dica";
}

interface Regra {
  padrao: string;
  rotulo: string;
  re: RegExp;
  sugestao: (m: RegExpExecArray) => string;
  explica: string;
  grau?: "erro" | "dica";
  /** filtro extra (por exemplo, a palavra antes) */
  vale?: (texto: string, m: RegExpExecArray) => boolean;
}

/** os verbos que as regras conhecem: base, passado, particípio (sem os dois últimos, é regular) */
const VERBOS = ("go went gone, see saw seen, eat ate eaten, come came come, do did done, make made made, take took taken, give gave given, say said said, tell told told, "
  + "buy bought bought, have had had, get got gotten, know knew known, think thought thought, find found found, leave left left, write wrote written, speak spoke spoken, "
  + "meet met met, pay paid paid, send sent sent, feel felt felt, sleep slept slept, wake woke woken, drink drank drunk, drive drove driven, run ran run, swim swam swum, "
  + "sing sang sung, begin began begun, break broke broken, choose chose chosen, fall fell fallen, fly flew flown, forget forgot forgotten, grow grew grown, lose lost lost, "
  + "sell sold sold, teach taught taught, bring brought brought, keep kept kept, build built built, spend spent spent, understand understood understood, wear wore worn, "
  + "win won won, throw threw thrown, catch caught caught, hear heard heard, become became become, "
  + "work, live, like, want, need, play, watch, study, use, call, visit, travel, arrive, stay, cook, clean, walk, talk, start, finish, help, ask, try, listen, learn, love, open, close, stop, dance, wash")
  .split(", ").map((v) => {
    const [base, passado = regular(base), participio = passado] = v.split(" ");
    return { base, passado, participio, terceira: base === "have" ? "has" : /[^aeiou]y$/.test(base) ? `${base.slice(0, -1)}ies` : /(o|s|sh|ch|x)$/.test(base) ? `${base}es` : `${base}s` };
  });
function regular(b: string): string {
  return b === "stop" ? "stopped" : /e$/.test(b) ? `${b}d` : /[^aeiou]y$/.test(b) ? `${b.slice(0, -1)}ied` : `${b}ed`;
}
type Forma = "base" | "passado" | "participio" | "terceira";
const mapa = (de: Forma, para: Forma, vale: (v: (typeof VERBOS)[number]) => boolean = () => true) => Object.fromEntries(VERBOS.filter(vale).map((v) => [v[de], v[para]]));
const lista = (m: Record<string, string>) => Object.keys(m).join("|");
const irregular = (v: (typeof VERBOS)[number]) => v.passado !== v.participio && v.passado !== v.base;
/** do passado e do -s para a forma básica */
const BASE: Record<string, string> = mapa("passado", "base");
const SEM_S: Record<string, string> = mapa("terceira", "base");
const TERCEIRA: Record<string, string> = mapa("base", "terceira");
/** went → gone: só os que mudam (have got está certo) */
const PARTICIPIO: Record<string, string> = mapa("passado", "participio", (v) => irregular(v) && v.base !== "get");
/** o passado de quem está na forma básica ou no -s */
const NO_PASSADO: Record<string, string> = { ...mapa("base", "passado"), ...mapa("terceira", "passado") };
/** quem pede verbo com -s: he, she, it e uma pessoa só ("my sister", "the teacher") */
const GENTE = "mother|father|mom|dad|brother|sister|wife|husband|son|daughter|boss|boyfriend|girlfriend|friend|teacher|cousin|uncle|aunt|grandmother|grandfather|grandma|grandpa|neighbor|roommate|dog|cat|boy|girl|man|woman|student|doctor|child|baby";
const UMA_PESSOA = `(?:my|your|his|her|our|their|the) (?:${GENTE})`;
const TERCEIRAS = `he|she|it|everybody|everyone|somebody|nobody|${UMA_PESSOA}`;
const PLURAIS = "i|you|we|they|my (?:parents|friends|brothers|sisters|kids|children)";
// antes do sujeito, deixam o verbo na forma básica: "Does she have", "let it go", "made him work"
const AUXILIARES = /(\b(does|did|do|can|could|will|would|should|must|may|might|to|not|let|lets|let's|letting|helps?|helped|helping|makes?|made|making|sees?|saw|seen|seeing|hears?|heard|hearing|watch|watches|watched|watching|have|had|has|having)|n't|'s|'re|'m|'d|'ll)\s+$/i;
/** o -ing de um verbo: see → seeing, have → having, meet → meeting */
const ING: Record<string, string> = { see: "seeing", meet: "meeting", hear: "hearing", work: "working", talk: "talking", visit: "visiting", go: "going", have: "having" };
/** a frase (até . ! ?) em que está a posição: para saber se é pergunta */
function frase(t: string, i: number): string {
  const ini = Math.max(t.lastIndexOf(".", i - 1), t.lastIndexOf("!", i - 1), t.lastIndexOf("?", i - 1)) + 1;
  const m = /[.!?]/.exec(t.slice(i));
  return t.slice(ini, m ? i + m.index + 1 : t.length);
}
const pergunta = (t: string, i: number) => frase(t, i).trim().endsWith("?");
// o que vem entre o verbo e o momento passado sem mudar de oração: sem sujeito novo nem conjunção
const OUTRA_ORACAO = /\b(i|you|he|she|we|they|it|but|and|when|since|because|before|after|while|which|that|who|so|until|than|for the|over the|during the|in the)\b|[,;:]/i;
/** o passado de verdade de quem recebeu -ed por engano */
const PASSADO: Record<string, string> = {
  goed: "went", eated: "ate", buyed: "bought", maked: "made", taked: "took", gived: "gave", comed: "came", getted: "got", writed: "wrote",
  speaked: "spoke", teached: "taught", catched: "caught", thinked: "thought", bringed: "brought", knowed: "knew", finded: "found", meeted: "met",
  payed: "paid", sended: "sent", feeled: "felt", runned: "ran", swimmed: "swam", drinked: "drank", drived: "drove", sleeped: "slept",
  forgetted: "forgot", breaked: "broke", choosed: "chose", falled: "fell", growed: "grew", throwed: "threw", losed: "lost", selled: "sold",
  telled: "told", sayed: "said", spended: "spent", understanded: "understood", weared: "wore", winned: "won", keeped: "kept", builded: "built", haved: "had",
};
/** verbos de ação, que com o momento passado no fim pedem passado: "I go to the beach yesterday". Os outros
 *  só com o momento no começo ("Yesterday I have..."), porque "I have pictures from yesterday" está certo */
const DE_ACAO = "go eat buy make take come get see meet drink sleep wake write speak work play watch study visit travel arrive stay cook clean call walk talk start finish find lose send sell break drive win bring spend dance".split(" ");
const ACAO = DE_ACAO.join("|"), ACAO_S = DE_ACAO.map((b) => TERCEIRA[b]).join("|");
const QUANDO = "yesterday|last (?:night|week|month|year|weekend|monday|tuesday|wednesday|thursday|friday|saturday|sunday)|(?:\\d+|an?|one|two|three|four|five|six|a few|many) (?:days?|weeks?|months?|years?|hours?|minutes?) ago";
/** um passado no meio: "I go to the gym they opened last year" fala de outro verbo */
const OUTRO_PASSADO = new RegExp(`\\b\\w+ed\\b|\\b(was|were|stolen|${VERBOS.map((v) => `${v.passado}|${v.participio}`).join("|").replace(/\b(come|run|become)\|/g, "")})\\b`, "i");
/** "tired from yesterday", "the same as last year": o momento é complemento, não diz quando foi */
const PRESO = /\b(from|for|of|about|like|as|over|with|by|to|than|after|before|until|since|is|are|was)\s*$/i;
const meioLivre = (meio: string) => !OUTRA_ORACAO.test(meio) && !OUTRO_PASSADO.test(meio) && !PRESO.test(meio) && meio.trim().split(/\s+/).filter(Boolean).length <= 5;
/** o que vem antes do sujeito e muda a conta: "Does she have", "I made him go", "the friends of my sister have" */
const sujeitoLivre = (t: string, i: number) => !AUXILIARES.test(t.slice(Math.max(0, i - 12), i)) && !/\b(and|or|nor|of|with|for|to|from|in|by|like|than|about|near|is|are|was|were|if|that|suggest|recommend|insist)\s+$/i.test(t.slice(0, i));
const passadoDe = (v: string) => NO_PASSADO[v.toLowerCase()];
const COMPARATIVO: Record<string, string> = {
  tall: "taller", big: "bigger", small: "smaller", fast: "faster", cheap: "cheaper", old: "older", young: "younger",
  long: "longer", short: "shorter", easy: "easier", hard: "harder", nice: "nicer", good: "better", bad: "worse", large: "larger", happy: "happier",
};

const REGRAS: Regra[] = [
  { padrao: "regencia", rotulo: "depend on", re: /\bdepend(s|ed|ing)? of\b/gi, sugestao: (m) => `depend${m[1] ?? ""} on`, explica: "Depend pede on: it depends on..." },
  { padrao: "regencia", rotulo: "married to", re: /\bmarried with\b(?!\s+(\d|two|three|four|five|children|kids|a (child|kid|baby|son|daughter)|one (child|kid|son|daughter)))/gi, sugestao: () => "married to", explica: "Casado com = married to." },
  { padrao: "regencia", rotulo: "explain to", re: /\bexplain(s|ed|ing)? me\b/gi, sugestao: (m) => `explain${m[1] ?? ""} (it) to me`, explica: "Explain something to someone; \"explain me\" não existe." },
  { padrao: "regencia", rotulo: "listen to", re: /\blisten(s|ed|ing)? (music|the radio|a song|songs|podcasts?|him|her|me|them|us)\b/gi, sugestao: (m) => `listen${m[1] ?? ""} to ${m[2]}`, explica: "Listen pede to antes do que se ouve." },
  { padrao: "regencia", rotulo: "arrive home", re: /\barriv(e|es|ed|ing) (in|at) home\b/gi, sugestao: (m) => `arriv${m[1]} home`, explica: "Arrive home, sem preposição." },
  { padrao: "regencia", rotulo: "discuss", re: /\bdiscuss(es|ed|ing)? about\b/gi, sugestao: (m) => `discuss${m[1] ?? ""}`, explica: "Discuss não leva about." },
  { padrao: "regencia", rotulo: "good at", re: /\b(good|bad|great|better) in (math|english|sports?|cooking|drawing|(?!(?:morning|evening|spring|nothing|something|anything|everything|thing|king|ring|building|ceiling|wedding|meeting|clothing|string|wing|beijing|sibling|darling)\b)\w{3,}ing)\b/gi, sugestao: (m) => `${m[1]} at ${m[2]}`, explica: "Bom em alguma atividade = good at." },
  { padrao: "be-have", rotulo: "idade com be", re: /\b(i|you|we|they|he|she) (have|has) (\d{1,3}) years( old)?(?=\s*([.!?,;]|$|(and|but)\b))/gi, sugestao: (m) => `${m[1]} ${/^(he|she)$/i.test(m[1]) ? "is" : /^i$/i.test(m[1]) ? "am" : "are"} ${m[3]} years old`, explica: "Idade usa be: I'm 30 (years old).",
    // "We have two years." pode ser prazo; sem o "old", só I, he e she. Depois de "years", só o fim
    // da oração ou "and"/"but" ("I have 30 years and two kids"); "years of experience" e "years to pay" ficam
    vale: (_t, m) => !!m[4] || /^(i|he|she)$/i.test(m[1]) },
  { padrao: "be-have", rotulo: "agree é verbo", re: /\b(i am|i'm|we are|we're|they are|they're|he is|she is|you are|you're) agree\b/gi, sugestao: (m) => `${m[1].split(/ |'/)[0]} agree${/^(he|she)/i.test(m[1]) ? "s" : ""}`, explica: "Agree é verbo: I agree (sem am)." },
  { padrao: "for-since", rotulo: "since + duração", re: /\bsince (\d+|one|two|three|four|five|six|seven|eight|nine|ten|many|a few) (years?|months?|weeks?|days?|hours?)\b(?!\s+ago)/gi, sugestao: (m) => `for ${m[1]} ${m[2]}`, explica: "Duração leva for; since é para o ponto de partida (since 2020)." },
  { padrao: "pp-past", rotulo: "present perfect com momento terminado", re: /\b(have|has|'ve) (been|gone|seen|done|met|visited|eaten|lost|bought|finished|had|made|taken|worked|lived|called)\b([^.!?]*?)\b(yesterday|ago|last (week|month|year|night|time)|in (19|20)\d\d)\b/gi, sugestao: () => "(passado simples)",
    // "would have gone years ago", "must have been taken in 1964": com would, must e might é assim mesmo
    vale: (t, m) => !/(\b(would|could|should|must|might|may|to|will|cannot|not|never|probably)|n't|'d|'ll)\s+$/i.test(t.slice(0, m.index)) && !OUTRA_ORACAO.test(m[3]) && m[3].trim().split(/\s+/).filter(Boolean).length <= 4, explica: "Com um momento terminado (yesterday, ago, last...), use o passado simples: I saw him yesterday." },
  { padrao: "passado", rotulo: "verbo no passado", re: new RegExp(`\\b(${PLURAIS}|${TERCEIRAS}) (${ACAO}|${ACAO_S})\\b([^.!?]*?)\\b(${QUANDO})\\b(?!'s)`, "gi"), sugestao: (m) => `${m[1]} ${passadoDe(m[2])}${m[3]}${m[4]}`,
    vale: (t, m) => meioLivre(m[3]) && sujeitoLivre(t, m.index), explica: "Com yesterday, last week ou ago, o verbo vai para o passado: I went to the beach yesterday." },
  { padrao: "passado", rotulo: "verbo no passado", re: new RegExp(`(^|[.!?]\\s+)(${QUANDO}),? (${PLURAIS}|${TERCEIRAS}) (${lista(NO_PASSADO)})\\b(?! (?:been|${VERBOS.map((v) => v.participio).join("|")})\\b)`, "gi"), sugestao: (m) => `${m[0].slice(0, -m[4].length)}${passadoDe(m[4])}`,
    explica: "Com yesterday, last week ou ago, o verbo vai para o passado: Yesterday I went to the beach." },
  { padrao: "passado", rotulo: "was e were", re: new RegExp(`(^|[.!?]\\s+)(${QUANDO}),? (?:(i|you|we|they|he|she|it|${UMA_PESSOA}) (am|is|are)|(i'm|you're|we're|they're|he's|she's|it's))\\b`, "gi"),
    sugestao: (m) => { const quem = m[3] ?? m[5].replace(/'\w+$/, ""); return `${m[0].slice(0, m[0].length - (m[3] ? m[3].length + m[4].length + 1 : m[5].length))}${quem} ${/^(you|we|they)$/i.test(quem) ? "were" : "was"}`; },
    explica: "Com yesterday, last week ou ago, be vai para o passado: Yesterday we were at home." },
  { padrao: "passado", rotulo: "was e were", re: new RegExp(`\\b(i|you|we|they|he|she|it|${UMA_PESSOA}) (am|is|are) ([^.!?]*?)\\b(${QUANDO})\\b(?!'s)`, "gi"), sugestao: (m) => `${m[1]} ${/^(you|we|they)$/i.test(m[1]) ? "were" : "was"} ${m[3]}${m[4]}`,
    vale: (t, m) => !!m[3].trim() && !/^\s*(\w+ing|not \w+ing|going)\b/i.test(m[3]) && meioLivre(m[3]) && sujeitoLivre(t, m.index), explica: "Com yesterday, last week ou ago, be vai para o passado: We were at home yesterday." },
  { padrao: "passado", rotulo: "didn't", re: new RegExp(`(^|[.!?]\\s+)(${QUANDO}),? (${PLURAIS}|${TERCEIRAS}) (don't|doesn't)\\b`, "gi"), sugestao: (m) => `${m[0].slice(0, -m[4].length)}didn't`, explica: "No passado, a negação é didn't para todo mundo: Yesterday I didn't go." },
  { padrao: "passado", rotulo: "didn't", re: new RegExp(`\\b(${PLURAIS}|${TERCEIRAS}) (don't|doesn't) (${ACAO})\\b([^.!?]*?)\\b(${QUANDO})\\b(?!'s)`, "gi"), sugestao: (m) => `${m[1]} didn't ${m[3]}${m[4]}${m[5]}`,
    vale: (_t, m) => meioLivre(m[4]), explica: "No passado, a negação é didn't para todo mundo: I didn't go yesterday." },
  { padrao: "passado", rotulo: "did na pergunta", re: new RegExp(`(^|[.!?,]\\s+)((?:where|what|when|why|how|who) )?(do|does) (${PLURAIS}|${TERCEIRAS}) (${ACAO})\\b([^.!?]*?)\\b(${QUANDO})\\b(?!'s)`, "gi"), sugestao: (m) => `${m[1]}${m[2] ?? ""}did ${m[4]} ${m[5]}${m[6]}${m[7]}`,
    vale: (_t, m) => meioLivre(m[6]), explica: "Pergunta no passado pede did: Did you go yesterday?" },
  { padrao: "passado", rotulo: "passado irregular", re: new RegExp(`\\b(${Object.keys(PASSADO).join("|")})\\b`, "gi"), sugestao: (m) => PASSADO[m[1].toLowerCase()], explica: "Este verbo é irregular: o passado dele não leva -ed." },
  { padrao: "plural", rotulo: "people já é plural", re: /\bpeoples\b(?!['’]|\s+(of|whose|and (nations|cultures|languages))\b)/gi, sugestao: () => "people",
    vale: (t, m) => !/\b(indigenous|native|first|other|different|ancient|aboriginal|tribal|african|asian|european|slavic|germanic|nomadic|speaking|all|both)\s+$/i.test(t.slice(0, m.index)) && !/[a-z,;] [A-Z]\w+\s+$/.test(t.slice(0, m.index)), explica: "People já quer dizer \"pessoas\". Peoples só existe para povos: the peoples of the Amazon." },
  { padrao: "regencia", rotulo: "from (origem)", re: /\b(i am|i'm|we are|we're|he is|he's|she is|she's|they are|they're) of (brazil|portugal|são paulo|sao paulo|rio de janeiro|rio|bahia|minas gerais|recife|salvador|fortaleza|curitiba|brasília|brasilia|porto alegre|belo horizonte|manaus|belém|goiânia)(?=\s*([.!?,;]|$)|\s+(and|but)\b)/gi, sugestao: (m) => `${m[1]} from ${m[2]}`, explica: "De onde alguém é = from: I'm from Brazil." },
  { padrao: "pp-past", rotulo: "presente com since/for até agora", re: /\b(i|we|they|you) (live|work|study|know) (here |in [a-z]+ |there )?(since|for) (?=(\d{4}|last|yesterday|childhood|january|february|march|april|may|june|july|august|september|october|november|december|monday|tuesday|wednesday|thursday|friday|saturday|sunday|i was|we were)\b|((\d+|a|an|one|two|three|four|five|six|seven|eight|nine|ten|many|several|a few|a couple of) )?(long time|while|years?|months?|weeks?|days?|decades?)\b(?!\s+(a|an|per|every|each)\s+(day|week|month|year)))/gi, sugestao: (m) => `${m[1]} have ${({ live: "lived", work: "worked", study: "studied", know: "known" } as Record<string, string>)[m[2].toLowerCase()]} ${m[3] ?? ""}${m[4]} `, vale: (t, m) => sujeitoLivre(t, m.index), explica: "Do passado até agora: present perfect (I have lived here since...)." },
  { padrao: "incontaveis", rotulo: "incontável no plural", re: /\b(informations|advices|furnitures|homeworks|feedbacks|equipments|luggages|knowledges|softwares)\b/gi, sugestao: (m) => m[1].replace(/s$/i, ""), explica: "Essa palavra é incontável em inglês: sem plural." },
  { padrao: "incontaveis", rotulo: "an advice", re: /\b(an?) (advice|information|news|furniture|luggage|homework|feedback)(?=\s*([.!?,;]|$)|\s+(about|on|for|from|to|is|was|that|of|and|with)\b)/gi, sugestao: (m) => `some ${m[2]}`, explica: "Incontável não leva a/an: some advice, a piece of advice." },
  { padrao: "artigos", rotulo: "the em sentido geral", re: /(^|[.!?]\s+)the (life|love|nature|society|happiness) (is|are|was)\b/gi, sugestao: (m) => `${m[1]}${m[2][0].toUpperCase()}${m[2].slice(1)} ${m[3]}`, explica: "Em sentido geral, sem the: Life is short. Se é uma coisa específica, o the está certo.", grau: "dica" },
  { padrao: "artigos", rotulo: "profissão sem a/an", re: /\b(i am|i'm|he is|she is|he's|she's|my \w+ is) (engineer|teacher|doctor|nurse|developer|designer|lawyer|student|programmer|analyst|manager|architect)\b(?![-'])/gi, sugestao: (m) => `${m[1]} ${/^[aeiou]/i.test(m[2]) ? "an" : "a"} ${m[2]}`, explica: "Profissão leva a/an: She is a teacher." },
  { padrao: "terceira", rotulo: "doesn't", re: new RegExp(`\\b(${TERCEIRAS}) don't\\b`, "gi"), vale: (t, m) => !/\b(and|or|of|with|if)\s+$/i.test(t.slice(0, m.index)), sugestao: (m) => `${m[1]} doesn't`, explica: "He, she, it: doesn't." },
  { padrao: "terceira", rotulo: "-s da terceira pessoa", re: new RegExp(`\\b(${TERCEIRAS}) (${lista(TERCEIRA)})\\b`, "gi"),
    sugestao: (m) => `${m[1]} ${TERCEIRA[m[2].toLowerCase()]}`, explica: "No presente, he, she e it pedem -s: she works. No passado, a forma é outra: she worked.",
    // "keep it open": ali a palavra é adjetivo. "somebody like her", "like this": ali é "como"
    vale: (t, m) => sujeitoLivre(t, m.index) && !(/^it$/i.test(m[1]) && /^(open|close|clean)$/i.test(m[2]))
      && !(/^like$/i.test(m[2]) && (/^ (this|that)\b/i.test(t.slice(m.index + m[0].length)) || (!/^(he|she)$/i.test(m[1]) && /^ (me|you|him|her|us|them)\b/i.test(t.slice(m.index + m[0].length))))) },
  { padrao: "auxiliares", rotulo: "forma básica depois de can, will, should", re: new RegExp(`\\b(can|could|will|would|should|must|might|can't|couldn't|won't|wouldn't|shouldn't|cannot) (${lista(SEM_S)}|${lista(PARTICIPIO)})\\b`, "gi"),
    sugestao: (m) => `${m[1]} ${SEM_S[m[2].toLowerCase()] ?? BASE[m[2].toLowerCase()]}`, // "the can opens", "I cannot fell this tree", "he can saw wood"
    vale: (t, m) => !/(\b(the|a|an|this|that|his|her|my|your|their|our|each|every|free|good|strong|tin|trash)\s+|-)$/i.test(t.slice(0, m.index)) && !/^(saw|fell)$/i.test(m[2]),
    explica: "Depois de can, will e should, o verbo fica na forma básica: She can sing." },
  { padrao: "modais", rotulo: "must e should sem to", re: new RegExp(`\\b(must|should) to (be|${lista(TERCEIRA)})\\b`, "gi"), sugestao: (m) => `${m[1]} ${m[2]}`, vale: (t, m) => !/\ba\s+$/i.test(t.slice(0, m.index)), explica: "Must e should não levam to: I must go." },
  { padrao: "modais", rotulo: "can sem to", re: new RegExp(`(^|[.!?]\\s+)(${PLURAIS}|${TERCEIRAS}) (can|can't) to (be|${lista(TERCEIRA)})\\b`, "gi"), sugestao: (m) => `${m[1]}${m[2]} ${m[3]} ${m[4]}`, explica: "Can não leva to: I can swim." },
  { padrao: "auxiliares", rotulo: "forma básica depois de don't", re: new RegExp(`\\b(don't|doesn't|do not|does not) (${lista(SEM_S)}|${lista(PARTICIPIO)})\\b`, "gi"), vale: (t, m) => !/\b(who|that)\s+$/i.test(t.slice(0, m.index)) && !/^fell$/i.test(m[2]), sugestao: (m) => `${m[1]} ${SEM_S[m[2].toLowerCase()] ?? BASE[m[2].toLowerCase()]}`,
    explica: "Depois de don't e doesn't, o verbo fica na forma básica: She doesn't like it." },
  { padrao: "auxiliares", rotulo: "negação com don't", re: new RegExp(`\\b(${PLURAIS}|${TERCEIRAS}) no (${lista(TERCEIRA)}|${lista(SEM_S)})\\b`, "gi"), sugestao: (m) => `${m[1]} ${new RegExp(`^(${TERCEIRAS})$`, "i").test(m[1]) ? "doesn't" : "don't"} ${SEM_S[m[2].toLowerCase()] ?? m[2]}`,
    explica: "A negação do verbo é don't ou doesn't: I don't like it." },
  { padrao: "auxiliares", rotulo: "negação com don't", re: new RegExp(`(^|[.!?]\\s+)(${PLURAIS}|${TERCEIRAS}) not (${lista(TERCEIRA)})\\b`, "gi"), sugestao: (m) => `${m[1]}${m[2]} ${new RegExp(`^(${TERCEIRAS})$`, "i").test(m[2]) ? "doesn't" : "don't"} ${m[3]}`,
    explica: "A negação do verbo é don't ou doesn't: I don't like it." },
  { padrao: "pp-past", rotulo: "particípio depois de have", re: new RegExp(`\\b(have|has|had|'ve|haven't|hasn't|hadn't)((?: (?:not|never|ever|already|just|always|also|recently))?) (${lista(PARTICIPIO)})\\b`, "gi"), sugestao: (m) => `${m[1]}${m[2]} ${PARTICIPIO[m[3].toLowerCase()]}`,
    // "the best boss I've had did that": o had já é o particípio
    vale: (t, m) => !/(\b(have|has|had)|'ve|'s|'d)\s*$/i.test(t.slice(0, m.index)), explica: "Depois de have, o verbo vai no particípio: I have gone, I have seen." },
  { padrao: "pp-past", rotulo: "particípio depois de have", re: new RegExp(`(^|[.!?,]\\s+)(have|has) (i|you|we|they|he|she|it|${UMA_PESSOA})((?: (?:ever|already|just|never))?) (${lista(PARTICIPIO)})\\b`, "gi"), sugestao: (m) => `${m[1]}${m[2]} ${m[3]}${m[4]} ${PARTICIPIO[m[5].toLowerCase()]}`,
    explica: "Depois de have, o verbo vai no particípio: Have you ever seen it?" },
  { padrao: "auxiliares", rotulo: "forma básica depois de did", re: new RegExp(`\\bdid(n't| not)? ((?:${PLURAIS}|${TERCEIRAS}) |(?<=(?:^|[.!?,]\\s+|\\b(?:where|what|when|why|how) )did )\\w+ )?(${lista(BASE)})\\b`, "gi"),
    // "what I did helped": o did é o verbo de "what"
    vale: (t, m) => !!m[1] || !!m[2] || !/\b(what|that|which|whatever|all|everything|things?|way|work|job|one|ones)\b[^.!?,]*$/i.test(t.slice(0, m.index)),
    sugestao: (m) => `did${m[1] ?? ""} ${m[2] ?? ""}${BASE[m[3].toLowerCase()]}`, explica: "Depois de did/didn't, o verbo volta à forma básica: Did you see?" },
  { padrao: "auxiliares", rotulo: "pergunta sem do", re: /(^|[.!?]\s+)(where|what|when|why|how) (you|they|we) (live|work|study|like|want|need|think|go|do)\b/gi, sugestao: (m) => `${m[1]}${m[2]} do ${m[3]} ${m[4]}`,
    // "When you go to Boston, could I go too?": ali a pergunta vem depois
    vale: (t, m) => pergunta(t, m.index + m[1].length) && !frase(t, m.index + m[1].length).includes(","), explica: "Pergunta no presente simples pede do: Where do you live?" },
  { padrao: "sujeito", rotulo: "it como sujeito", re: /(^|[.!?]\s+)(is|was) (raining|snowing|cold|hot|late|early|important|necessary|possible|impossible|difficult|easy|true|sunny|windy)\b/gi, sugestao: (m) => `${m[1]}It ${m[2]} ${m[3]}`, explica: "A frase precisa de sujeito: It's raining." },
  { padrao: "there-is", rotulo: "\"tem\" = there is/are", re: /(^|[.!?]\s+)(has) (a lot of|lots? of|a|an|many|much|some|no) /gi,
    vale: (t, m) => !pergunta(t, m.index + m[1].length), sugestao: (m) => `${m[1]}There ${/^(a|an|much)$/i.test(m[3]) ? "is" : "are"} ${m[3]} `, explica: "Existência num lugar é there is/are, não have." },
  { padrao: "make-do", rotulo: "ask a question", re: /\bmak(e|es|ing|ed|e a) (a )?question\b/gi, sugestao: () => "ask a question", explica: "Pergunta se faz com ask." },
  { padrao: "make-do", rotulo: "make a mistake", re: /\b(do|did|does|doing) (a|many|some) mistakes?\b/gi,
    vale: (t, m) => !pergunta(t, m.index), sugestao: (m) => m[0].replace(/^\w+/, ({ do: "make", did: "made", does: "makes", doing: "making" } as Record<string, string>)[m[1].toLowerCase()]), explica: "Erro se faz com make: make a mistake." },
  { padrao: "preposicoes-tempo", rotulo: "next/last week sem in", re: /\bin (next|last|this) (week|month|year|weekend)\b(?!'s)/gi, sugestao: (m) => `${m[1]} ${m[2]}`, explica: "Next week, last year, this month: sem in." },
  { padrao: "comparativos", rotulo: "comparativo curto", re: /\bmore (tall|big|small|fast|cheap|old|young|long|short|easy|hard|nice|good|bad|large|happy)\b(?=\s+than\b|\s*[.!?,;]|\s*$)/gi, sugestao: (m) => COMPARATIVO[m[1].toLowerCase()], explica: "Adjetivo curto faz comparativo com -er (taller, cheaper); good = better, bad = worse." },
  { padrao: "say-tell", rotulo: "tell me", re: /\b(say|says|said) me\b/gi, sugestao: (m) => ({ say: "tell me", says: "tells me", said: "told me" } as Record<string, string>)[m[1].toLowerCase()], explica: "Com a pessoa logo depois, use tell: She told me." },
  { padrao: "ing", rotulo: "looking forward to + -ing", re: /\blooking forward to (see|meet|hear|work|talk|visit|go|have)\b/gi, sugestao: (m) => `looking forward to ${ING[m[1].toLowerCase()]}`, explica: "Depois de looking forward to, o verbo vai com -ing." },
  { padrao: "ordem", rotulo: "two more", re: /\bmore (two|three|four|five|ten|a few) (days|weeks|minutes|hours|months)\b/gi, sugestao: (m) => `${m[1]} more ${m[2]}`, explica: "O número vem antes de more: two more days." },
  { padrao: "falsos-cognatos", rotulo: "actually = na verdade", re: /\bactually\b/gi, sugestao: () => "currently (se quis dizer \"atualmente\")", explica: "Actually = na verdade. Se você quis dizer \"atualmente\", é currently.", grau: "dica" },
  { padrao: "falsos-cognatos", rotulo: "pretend = fingir", re: /\bpretend(s|ed)? to\b/gi, sugestao: () => "intend to / plan to (se quis dizer \"pretender\")", explica: "Pretend = fingir. \"Pretender\" é intend ou plan.", grau: "dica" },
  { padrao: "falsos-cognatos", rotulo: "eventually = no fim", re: /\beventually\b/gi, sugestao: () => "occasionally (se quis dizer \"de vez em quando\")", explica: "Eventually = no fim, por fim. \"Eventualmente\" é occasionally.", grau: "dica" },
];

/** Os achados num texto, na ordem em que aparecem (sem sobreposição). */
export function revisar(original: string): Achado[] {
  // o teclado do iPhone escreve don’t com o apóstrofo curvo; o tamanho não muda, e a marca cai no lugar certo
  const texto = original.replace(/[’ʼ]/g, "'");
  const achados: Achado[] = [];
  for (const r of REGRAS) {
    r.re.lastIndex = 0;
    let m: RegExpExecArray | null;
    while ((m = r.re.exec(texto))) {
      if (r.vale && !r.vale(texto, m)) continue;
      // o trecho marcado não inclui o começo de frase capturado no grupo 1 das regras de início
      const pre = /^(\(\^\|)/.test(r.re.source) && m[1] ? m[1].length : 0;
      achados.push({
        padrao: r.padrao, rotulo: r.rotulo, inicio: m.index + pre, fim: m.index + m[0].length,
        trecho: original.slice(m.index + pre, m.index + m[0].length), sugestao: r.sugestao(m).slice(pre ? m[1].length : 0), explica: r.explica, grau: r.grau ?? "erro",
      });
    }
  }
  // a sugestão segue a maiúscula do trecho (Did you went → Did you go)
  for (const a of achados) if (/^[A-Z]/.test(a.trecho) && /^[a-z]/.test(a.sugestao)) a.sugestao = a.sugestao[0].toUpperCase() + a.sugestao.slice(1);
  achados.sort((a, b) => a.inicio - b.inicio);
  return achados.filter((a, i) => !achados.slice(0, i).some((b) => a.inicio < b.fim));
}

/** quantos erros o app sabe conferir (os lembretes, "dica", ficam fora da conta) */
export const QUANTOS_ERROS = REGRAS.filter((r) => r.grau !== "dica").length;

/** O "por que errei" de um padrão (o mesmo texto da regra, para o reparo e os contrastes). */
export function explicacaoDoPadrao(padrao: string): string | null {
  return REGRAS.find((r) => r.padrao === padrao)?.explica ?? null;
}

export const ROTULOS_PADRAO: Record<string, string> = {
  "pp-past": "Present perfect × passado", "for-since": "for, since e ago", regencia: "Verbo + preposição",
  artigos: "Artigos", incontaveis: "Incontáveis", auxiliares: "do/does/did", terceira: "Terceira pessoa (-s)",
  "there-is": "\"Tem\" = there is", sujeito: "O sujeito it", "be-have": "Idade e sensações com be",
  "falsos-cognatos": "Falsos cognatos", "make-do": "make × do", "preposicoes-tempo": "next week, last year",
  comparativos: "Comparativos", "say-tell": "say × tell", ing: "Verbo com -ing", ordem: "Ordem das palavras",
  passado: "Passado dos verbos", plural: "Plural", passiva: "Voz passiva", modais: "can, should, must", futuro: "Futuro (going to)",
};
