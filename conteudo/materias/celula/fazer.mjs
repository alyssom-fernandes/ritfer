// Célula e genética: pranchas com partes escondidas (esquemas do Wikimedia Commons) e perguntas.
// Rodar: node dados/nivel-mundial/ferramentas/trava.mjs navegador Bte -- node conteudo/materias/celula/fazer.mjs
import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { pranchas, perguntas, fontesDe, EM } from "../corpo-humano/pranchas.mjs";

const AQUI = dirname(fileURLToPath(import.meta.url));
const ORG = "Organelas", MEM = "Membrana", TIPOS = "Tipos de célula", DNA = "DNA e RNA", DIV = "Divisão celular";
const um = (...n) => n.map((i) => [i]);
const SEM_SERIFA = "Arial,sans-serif";

const LISTA = [
  { k: "animal", a: ORG, titulo: "Animal cell structure en.svg", cabecalho: "Célula animal", sobra: [80, 70],
    autor: "LadyofHats (Mariana Ruiz Villarreal)",
    textos: {
      1: "Núcleo", 3: "Poro nuclear", 5: "Cromatina", 7: "Envelope nuclear", 9: "Núcleo", 11: "Nucléolo", 13: "Peroxissomo",
      15: "Microtúbulo", 17: "Lisossomo", 19: "Ribossomos livres", 21: "Mitocôndria", 23: "Filamentos intermediários",
      25: "Citoplasma", 27: "Vesícula secretora", 29: ["Centrossomo", "(com 2 centríolos)"], 31: "Flagelo", 33: "Membrana plasmática",
      35: ["Vesículas de Golgi", "(complexo golgiense)"], 37: "Ribossomos", 39: "Retículo endoplasmático rugoso",
      41: "Retículo endoplasmático liso", 43: "Filamentos de actina",
    },
    partes: um(3, 5, 7, 11, 13, 15, 17, 19, 21, 23, 25, 27, 29, 31, 33, 35, 37, 39, 41, 43) },
  { k: "vegetal", a: ORG, titulo: "Plant cell structure pt.svg", cabecalho: "Célula vegetal",
    autor: "LadyofHats (Mariana Ruiz Villarreal); versão em português no Wikimedia Commons",
    textos: { 4: "Tilacoides", 10: "Peroxissomo", 22: "Citoesqueleto" },
    partes: um(0, 1, 2, 3, 4, 5, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22) },
  // rótulos desenhados: os números são os pedaços medidos por glifos()
  { k: "mitocondria", a: ORG, titulo: "Animal mitochondrion diagram pt.svg", cabecalho: "Mitocôndria", alturaLetra: 48,
    autor: "LadyofHats (Mariana Ruiz Villarreal); tradução de Felipe Fontoura",
    partes: [
      { g: [0], novo: "partículas sintetizadoras de ATP", fonte: SEM_SERIFA }, { g: [1], r: "espaço intermembranoso" }, { g: [2], r: "matriz" },
      { g: [3], r: "cristas" }, { g: [4], novo: "ribossomos", fonte: SEM_SERIFA }, { g: [5], r: "grânulos" },
      { g: [6], r: "membrana interna" }, { g: [7], r: "membrana externa" }, { g: [8], r: "DNA" },
    ] },
  { k: "cloroplasto", a: ORG, titulo: "Scheme Chloroplast-es.svg", cabecalho: "Cloroplasto", sobra: [40, 40], autor: "Miguelsierra",
    textos: {
      0: "membrana externa", 1: "membrana interna", 2: "espaço intermembrana", 4: ["DNA", "cloroplástico"], 5: "plastorribossomo",
      6: "plastoglóbulo", 7: "estroma", 8: "membrana do tilacoide", 9: "espaço intratilacoidal", 10: "lamelas ou tilacoides do estroma",
      11: ["tilacoide", "do granum"],
    },
    partes: um(0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11) },
  { k: "bacteria", a: TIPOS, titulo: "Average prokaryote cell pt.svg", cabecalho: "Célula de bactéria",
    autor: "LadyofHats (Mariana Ruiz Villarreal); rótulos de LipeFontoura",
    partes: [
      { g: [0], r: "cápsula" }, { g: [1, 2], r: "parede celular" }, { g: [4, 3], r: "membrana plasmática" }, { g: [5], r: "citoplasma" },
      { g: [6], r: "ribossomos" }, { g: [7], r: "plasmídeo" }, { g: [8], r: "pili" }, { g: [10, 9], r: "flagelo bacteriano" },
      { g: [11], novo: "Nucleoide", fonte: SEM_SERIFA },
    ] },
  { k: "membrana", a: MEM, titulo: "Cell membrane detailed diagram pt.svg", cabecalho: "Membrana plasmática",
    autor: "LadyofHats (Mariana Ruiz Villarreal); tradução de PatríciaR",
    textos: { 3: "Glicolipídio", 13: "Fosfolipídio", 16: "Glicídio" },
    partes: [[20, 0], [1], [2], [3], { i: [4], r: "Proteína extrínseca (à esquerda)" }, [5, 6], { i: [7], r: "Proteína extrínseca (à direita)" },
      [8, 9], [10, 11], ...um(12, 13, 14, 15, 16, 17, 18, 19)] },
  { k: "mitose", a: DIV, titulo: "Major events in mitosis.svg", cabecalho: "Mitose, em resumo", sobra: [0, 40], centrar: [{ i: [3, 4], desce: 26 }], autor: "Mysid; baseado em figura do NCBI",
    textos: { 0: "Mitose", 1: "Duas células", 2: "diploides", 3: "Replicação", 4: "do DNA" }, partes: [[0], [1, 2], [3, 4]] },
  { k: "meiose", a: DIV, titulo: "MajorEventsInMeiosis variant.svg", cabecalho: "Meiose, em resumo", centrar: [{ i: [2, 3] }], autor: "Jakov; baseado em figura de Pixel",
    textos: { 0: "Meiose I", 1: "Meiose II", 2: "Replicação", 3: "do DNA" }, partes: [[0], [1], [2, 3]] },
  { k: "dna", webp: true, a: DNA, titulo: "DNA chemical structure pt.svg", cabecalho: "Molécula de DNA", autor: "Lijealso",
    textos: { 0: ["Esqueleto de", "fosfato-", "desoxirribose"], 59: "ponta 3′", 60: "ponta 5′", 61: "ponta 3′", 62: "ponta 5′" },
    partes: um(0, 1, 2, 3, 4) },
];

const feito = await pranchas(AQUI, LISTA, "celula");
const ditas = perguntas(join(AQUI, "perguntas.txt"));
const assuntos = [...new Set(ditas.map((c) => c.a))];
const cartoes = assuntos.flatMap((a) => [...feito.cartoes.filter((c) => c.a === a), ...ditas.filter((c) => c.a === a)]);

writeFileSync(join(AQUI, "midia.json"), JSON.stringify(feito.midia, null, 1) + "\n");
writeFileSync(join(AQUI, "baralho.json"), JSON.stringify({
  id: "celula", nome: "Célula e genética", resumo: "Organelas, membrana, DNA, divisão celular e hereditariedade", area: "Biologia",
  amostra: "prancha-animal", capa: "capa.webp",
  fontes: [
    ...fontesDe(feito.midia),
    { nome: "Perguntas do Ritfer, 30 delas conferidas na Wikipédia", url: "https://pt.wikipedia.org/wiki/C%C3%A9lula", licenca: "feito para o Ritfer", em: EM },
  ],
  cartoes,
}, null, 1) + "\n");
console.log(cartoes.length, "cartões,", feito.midia.length, "pranchas,", feito.cartoes.reduce((s, c) => s + c.mascaras.length, 0), "partes");
