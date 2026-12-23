// Ritfer: os programas e as letras de que o app é feito, para a tela Fontes e licenças. O que vem com as línguas e com as
// matérias prontas sai dos arquivos delas. O teste (programas.teste.mjs) cobra aqui tudo o que está no package.json.
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later

export interface Programa { nome: string; url: string; licenca: string; usa: string; /** o nome no package.json */ pacotes?: string[] }
export const PROGRAMAS: Programa[] = [
  { nome: "Ritfer", url: "https://github.com/alyssom-fernandes/ritfer", licenca: "AGPL-3.0 ou mais nova", usa: "o aplicativo; o código é aberto" },
  { nome: "Anki 26.11", url: "https://github.com/ankitects/anki", licenca: "AGPL-3.0 ou mais nova", usa: "coleção, agendamento, sincronização, gráficos e opções" },
  { nome: "Kioku", url: "https://github.com/krmanik/kioku", licenca: "AGPL-3.0 ou mais nova", usa: "ajustes que fazem o Anki rodar no navegador" },
  { nome: "Cardly", url: "https://github.com/cardly-anki/cardly", licenca: "AGPL-3.0 ou mais nova", usa: "ligação com o Anki e montagem do cartão" },
  { nome: "Mona Sans", url: "https://github.com/github/mona-sans", licenca: "SIL OFL 1.1", usa: "a letra", pacotes: ["@fontsource-variable/mona-sans"] },
  { nome: "MathJax", url: "https://www.mathjax.org", licenca: "Apache-2.0", usa: "fórmulas", pacotes: ["mathjax-full"] },
  { nome: "PDF.js", url: "https://mozilla.github.io/pdf.js/", licenca: "Apache-2.0", usa: "ler PDF", pacotes: ["pdfjs-dist"] },
  { nome: "Tesseract.js", url: "https://github.com/naptha/tesseract.js", licenca: "Apache-2.0", usa: "ler o texto de uma foto", pacotes: ["tesseract.js", "@tesseract.js-data/por"] },
  { nome: "Svelte e Vite", url: "https://svelte.dev", licenca: "MIT", usa: "as telas", pacotes: ["svelte", "vite", "@sveltejs/vite-plugin-svelte"] },
  { nome: "Tauri", url: "https://tauri.app", licenca: "Apache-2.0 ou MIT", usa: "o app do Windows", pacotes: ["@tauri-apps/api", "@tauri-apps/cli"] },
];
