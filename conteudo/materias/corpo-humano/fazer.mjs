// Corpo humano: pranchas com partes escondidas (esquemas do Wikimedia Commons) e perguntas de função.
// Rodar: node dados/nivel-mundial/ferramentas/trava.mjs navegador Bte -- node conteudo/materias/corpo-humano/fazer.mjs
import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { pranchas, perguntas, fontesDe, EM } from "./pranchas.mjs";

const AQUI = dirname(fileURLToPath(import.meta.url));
const OSSOS = "Ossos e músculos", CORACAO = "Coração e sangue", DIG = "Digestão", RESP = "Respiração", EXC = "Excreção", NERVOS = "Nervos e sentidos";
const um = (...n) => n.map((i) => [i]);

const LISTA = [
  { k: "esqueleto", a: OSSOS, titulo: "Human skeleton front en.svg", cabecalho: "Esqueleto, de frente", sobra: [0, 40],
    textos: {
      0: "Crânio", 1: "Neurocrânio", 2: "Mandíbula", 3: "Clavícula", 4: "Manúbrio", 5: "Escápula", 6: "Esterno", 7: "Costelas",
      8: "Úmero", 9: "Ulna", 10: "Rádio", 11: "Cintura pélvica", 12: "Carpo", 13: "Metacarpo", 14: "Falanges", 15: "Fêmur",
      16: "Patela", 17: "Tíbia", 18: "Fíbula", 19: "Tarso", 20: "Metatarso", 21: "Falanges",
      22: ["Vértebras", "cervicais"], 23: ["Vértebras", "torácicas"], 24: ["Vértebras", "lombares"], 25: "Sacro", 26: "Cóccix", 27: "Coluna vertebral",
    },
    partes: [...um(2, 3, 5, 6, 7, 8, 9, 10, 11, 12, 13), { i: [14], r: "Falanges (da mão)" }, ...um(15, 16, 17, 18, 19, 20), { i: [21], r: "Falanges (do pé)" }, ...um(22, 23, 24, 25, 26)] },
  { k: "cranio-frente", a: OSSOS, titulo: "Human skull front simplified (bones) pt.svg", cabecalho: "Ossos do crânio, de frente",
    autor: "LadyofHats (Mariana Ruiz Villarreal); versão em português no Wikimedia Commons", textos: { 3: "Osso esfenoide", 6: "Osso etmoide" },
    partes: um(0, 1, 2, 3, 4, 5, 6, 7, 8, 9) },
  { k: "cranio-lado", a: OSSOS, titulo: "Human skull side simplified (bones) pt.svg", cabecalho: "Ossos do crânio, de lado",
    autor: "LadyofHats (Mariana Ruiz Villarreal); versão em português no Wikimedia Commons", textos: { 4: "Osso esfenoide", 7: "Osso etmoide" },
    partes: um(0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10) },
  { k: "coluna", a: OSSOS, titulo: "Illu vertebral column.svg", cabecalho: "Coluna vertebral", autor: "Arcadian; vetorizado por Pixelsquid",
    textos: {
      1: "Vértebras cervicais", 3: "Vértebras torácicas", 5: "Vértebras lombares", 7: "Sacro", 9: "Vértebras coccígeas",
      11: "Curvatura cervical", 13: "Curvatura torácica", 15: "Curvatura lombar", 17: "Curvatura sacral", 19: "Coluna vertebral",
    },
    partes: um(1, 3, 5, 7, 9, 11, 13, 15, 17) },
  { k: "mao", a: OSSOS, titulo: "Scheme human hand bones-pt.svg", cabecalho: "Ossos da mão", textos: { 3: "Metacarpo", 4: "Carpo" }, partes: um(0, 1, 2, 3, 4) },
  // os rótulos deste são desenhados: os números são os pedaços medidos por glifos()
  { k: "coracao", a: CORACAO, titulo: "Diagram of the human heart (cropped) pt.svg", cabecalho: "Coração, em corte",
    autor: "Wapcaplet; versão em português no Wikimedia Commons",
    partes: [
      { g: [0, 1, 4, 3], r: "artéria carótida comum esquerda" }, { g: [2, 5], r: "tronco braquiocefálico" },
      { g: [6, 7, 8], r: "artéria subclávia esquerda" }, { g: [9, 10, 14], r: "artéria pulmonar esquerda" },
      { g: [11, 13, 15], r: "veia cava superior" }, { g: [12], r: "aorta" }, { g: [17, 18, 21, 22, 25], r: "veias pulmonares esquerdas" },
      { g: [23], r: "átrio esquerdo" }, { g: [26, 30], r: "átrio direito" }, { g: [27, 29], r: "valva mitral" },
      { g: [28, 31], r: "tronco pulmonar" }, { g: [32], r: "ventrículo esquerdo" }, { g: [33, 36, 37], r: "valva da aorta" },
      { g: [34, 35, 38, 39], r: "valva do tronco pulmonar" }, { g: [41, 43], r: "ventrículo direito" },
      { g: [40, 42], r: "valva tricúspide" }, { g: [44], r: "pericárdio" }, { g: [46, 47, 45], r: "veia cava inferior" },
    ] },
  { k: "digestorio", a: DIG, titulo: "Digestive system diagram pt.svg", cabecalho: "Sistema digestório",
    autor: "Mariana Ruiz (LadyofHats), Jmarchn",
    partes: [...um(35, 4, 1, 2, 0, 6, 3, 7), [38, 37], [34, 33], ...um(8, 9), [10, 22], ...um(11, 17, 31, 12, 13, 14, 15, 32), [25, 24], [26, 27], [28, 29]] },
  { k: "respiratorio", a: RESP, titulo: "Respiratory system-pt.svg", cabecalho: "Sistema respiratório",
    textos: { 0: "Traqueia" }, partes: um(2, 3, 0, 1, 4) },
  { k: "urinario", a: EXC, titulo: "Illu urinary system.svg", cabecalho: "Sistema urinário", autor: "Arcadian, Thstehle",
    textos: { 0: "Rim", 1: "Ureter", 2: "Bexiga", 3: "Uretra" }, partes: um(0, 1, 2, 3) },
  { k: "olho", a: NERVOS, titulo: "Schematic diagram of the human eye pt.svg", cabecalho: "Olho, em corte",
    textos: { 8: "Coroide" }, partes: [...um(0, 1, 2, 3, 4), [19, 5], ...um(6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 18)] },
  { k: "orelha", a: NERVOS, titulo: "Anatomy of the Human Ear pt.svg", cabecalho: "Orelha, em corte",
    autor: "Lars Chittka e Axel Brockmann (PLoS Biology, 2005); vetorização de Inductiveload; versão em português de Ruryk e Jmarchn",
    // os nomes da Terminologia Anatômica em uso nas escolas, no lugar dos antigos
    textos: { 1: ["Cavidade", "Timpânica"], 6: ["Nervo", "Coclear"], 7: ["Tuba", "Auditiva"], 9: ["Meato Acústico", "Externo"] },
    partes: um(1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13) },
  { k: "neuronio", webp: true, a: NERVOS, titulo: "Complete neuron cell diagram pt.svg", cabecalho: "Neurônio",
    autor: "LadyofHats (Mariana Ruiz Villarreal); versão em português de Lijealso",
    textos: { 0: "Ribossomos", 6: "Axônio", 8: "Complexo golgiense", 11: "Polirribossomos", 17: "Axônio", 19: "Bainha de mielina", 22: "Terminal axônico", 26: "(axoaxônica)" },
    // "Dendrites" veio desenhado em inglês no original: coberto e escrito em português
    partes: [...um(0, 1, 2, 3, 4, 6, 7, 8, 9, 11, 12, 13, 14, 15), [19, 27], [18, 28], ...um(20, 21, 22, 31),
      { g: [0], novo: "Dendritos" }, { g: [3], novo: "Dendritos", r: "Dendritos (de baixo)" }, { g: [1], r: "Receptor" }] },
];

const feito = await pranchas(AQUI, LISTA, "corpo");
const ditas = perguntas(join(AQUI, "perguntas.txt"));
const assuntos = [...new Set(ditas.map((c) => c.a))];
const cartoes = assuntos.flatMap((a) => [...feito.cartoes.filter((c) => c.a === a), ...ditas.filter((c) => c.a === a)]);

writeFileSync(join(AQUI, "midia.json"), JSON.stringify(feito.midia, null, 1) + "\n");
writeFileSync(join(AQUI, "baralho.json"), JSON.stringify({
  id: "corpo-humano", nome: "Corpo humano", resumo: "Partes do corpo em desenhos e o que cada uma faz", area: "Biologia",
  amostra: "prancha-coracao", capa: "capa.webp",
  fontes: [
    ...fontesDe(feito.midia),
    { nome: "Perguntas do Ritfer, 30 delas conferidas na Wikipédia", url: "https://pt.wikipedia.org/wiki/Cora%C3%A7%C3%A3o", licenca: "feito para o Ritfer", em: EM },
  ],
  cartoes,
}, null, 1) + "\n");
console.log(cartoes.length, "cartões,", feito.midia.length, "pranchas,", feito.cartoes.reduce((s, c) => s + c.mascaras.length, 0), "partes");
