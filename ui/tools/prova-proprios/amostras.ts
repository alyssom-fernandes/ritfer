// Ritfer: um item de cada motor em japonês, alemão e francês, só para a prova das telas.
// Copyright (C) 2026 Alyssom Fernandes. Licença: GNU AGPL-3.0-or-later
import type { Proprio } from "../../src/lib/lingua/conteudo";

const base = { frente: "estudar" as const, como: "Complete a frase." };
const cortes: Record<string, string> = {
  "図書館で勉強します。": "図書館[としょかん]|で|勉強[べんきょう]|します>する|。",
  "駅の前で友だちを待っています。": "駅[えき]|の|前[まえ]|で|友[とも]だち|を|待[ま]って>待つ|います>いる|。",
  "先生、この本を読みましたか。": "先生[せんせい]|、|この|本[ほん]|を|読[よ]みました>読む|か|。",
  "先生、この本をお読みになりましたか。": "先生[せんせい]|、|この|本[ほん]|を|お読[よ]み|に|なりました>なる|か|。",
  "先生、この本、読んだ？": "先生[せんせい]|、|この|本[ほん]|、|読[よ]んだ>読む|？",
  "毎朝": "毎朝[まいあさ]", "お茶": "お茶[ちゃ]", "飲みます": "飲[の]みます>飲む", "私は": "私[わたし]|は",
  "私は毎朝お茶を飲みます。": "私[わたし]|は|毎朝[まいあさ]|お茶[ちゃ]|を|飲[の]みます>飲む|。",
  "毎朝私はお茶を飲みます。": "毎朝[まいあさ]|私[わたし]|は|お茶[ちゃ]|を|飲[の]みます>飲む|。",
};
const exercicios: Record<string, Proprio> = {
  "ja/prova": { ...base, ex: "prova", titulo: "A peça que liga", motor: "escolha", ...{ comoPor: { escolha: "Escolha o que completa ou combina.", tocar: "Toque na parte que muda.", duplo: "Escolha a partícula e o motivo.", montar: "Monte a frase." }, verPt: true }, itens: [
    { id: "ja-1", nivel: "A1", f: "図書館___勉強します。", o: ["で", "に", "を", "が"], c: 0, pt: "Estudo na biblioteca.", e: "Lugar onde a ação acontece leva で." },
    { id: "ja-2", nivel: "A1", f: "駅の前で友だちを待っています。", pergunta: "Onde a pessoa está?", o: ["Em frente à estação", "Dentro do trem", "Na casa do amigo"], c: 0, pt: "Estou esperando um amigo em frente à estação.", e: "駅の前 é o lugar, marcado por で." },
    { id: "ja-3", nivel: "A2", pergunta: "Você pergunta ao professor se ele leu o livro.", o: ["先生、この本をお読みになりましたか。", "先生、この本を読みましたか。", "先生、この本、読んだ？"], c: 0, pt: "O senhor leu este livro?", e: "Com professor, o verbo de respeito: お読みになる." },
    { id: "ja-4", nivel: "A1", motor: "duplo", f: "図書館___勉強します。", o: ["に", "で"], c: 1, o2: ["o lugar da ação", "o destino", "o assunto"], c2: 0, pt: "Estudo na biblioteca.", e: "Estudar é ação, e a biblioteca é onde ela acontece." },
    { id: "ja-5", nivel: "A1", motor: "tocar", palavra: "食べます", partes: ["食", "べ", "ます"], certas: [2], pt: "comer", e: "ます é a parte que muda para o passado e para a negação." },
    { id: "ja-6", nivel: "A1", motor: "montar", pt: "Eu bebo chá toda manhã.", pecas: ["を", "飲みます", "毎朝", "お茶", "私は", "に"], r: ["私は毎朝お茶を飲みます。", "毎朝私はお茶を飲みます。"], e: "O verbo fecha a frase, e を marca o que se bebe." },
  ] },
  "ja/sons": { ...base, ex: "sons", titulo: "Curto ou longo", motor: "pares", como: "Qual das duas você ouviu?", vozes: ["a", "b"], itens: [{ id: "longo", titulo: "vogal curta × longa", dica: "A vogal longa dura o dobro da curta.", pares: [["おばさん", "おばあさん"], ["ビル", "ビール"], ["ゆき", "ゆうき"], ["え", "ええ"], ["ここ", "こうこう", "controle"]] }] },
  "de/prova": { ...base, ex: "prova", titulo: "O verbo no lugar", motor: "montar", ...{ comoPor: { escolha: "Der, die ou das?", tocar: "Toque onde a palavra se parte.", duplo: "Escolha o artigo e o motivo.", montar: "O verbo vai no lugar marcado." } }, itens: [
    { id: "de-1", nivel: "A1", pt: "Amanhã eu vou para Berlim.", pecas: ["ich", "morgen", "fahre", "nach Berlin"], r: ["Morgen fahre ich nach Berlin.", "Ich fahre morgen nach Berlin."], casas: [1], e: "Na frase principal, o verbo fica sempre em segundo lugar." },
    { id: "de-2", nivel: "A2", pt: "Fico em casa porque estou doente.", pecas: ["Ich bleibe zu Hause,", "weil", "ich", "krank", "bin"], r: ["Ich bleibe zu Hause, weil ich krank bin."], casas: [-1], e: "Depois de weil, o verbo vai para o fim." },
    { id: "de-3", nivel: "A1", motor: "escolha", palavra: "Zeitung", f: "___ Zeitung liegt auf dem Tisch.", o: ["der", "die", "das"], c: 1, pt: "O jornal está em cima da mesa.", e: "Palavra em -ung é sempre die." },
    { id: "de-4", nivel: "A2", motor: "duplo", f: "Der Hund liegt unter ___ Tisch.", o: ["dem", "den", "der"], c: 0, o2: ["onde está", "para onde vai", "quem faz"], c2: 0, pt: "O cachorro está deitado embaixo da mesa.", e: "Lugar parado leva dativo: der Tisch vira dem Tisch." },
    { id: "de-5", nivel: "B1", motor: "tocar", palavra: "Geschwindigkeitsbegrenzung", partes: ["Geschwindig", "keits", "begrenz", "ung"], certas: [2, 3], pt: "limite de velocidade", e: "A última palavra manda: Begrenzung, o limite.", f: "Hier gilt eine Geschwindigkeitsbegrenzung." },
  ] },
  // o corte no meio da palavra (vaos sem espaço): um só responde no toque; com dois, há Conferir
  "fr/corte": { ...base, ex: "corte", titulo: "Onde a palavra se parte", motor: "tocar", como: "Toque onde a palavra se parte.", itens: [
    { id: "co-1", nivel: "A2", vaos: true, palavra: "parapluie", partes: ["pa", "ra", "pluie"], certas: [1], pt: "guarda-chuva", e: "Para, que protege, mais pluie, chuva.", f: "Prends ton parapluie." },
    { id: "co-2", nivel: "B1", vaos: true, palavra: "Geschwindigkeitsbegrenzung", partes: ["Geschwindig", "keits", "begrenz", "ung"], certas: [0, 1], pt: "limite de velocidade", e: "Palavra comprida, só para medir a tela.", f: "Une phrase." },
  ] },
  "fr/prova": { ...base, ex: "prova", titulo: "Letras mudas", motor: "tocar", como: "Toque nas letras que não se ouvem.", itens: [
    { id: "fr-1", nivel: "A2", palavra: "parlent", partes: ["p", "a", "r", "l", "e", "n", "t"], certas: [4, 5, 6], pt: "falam", e: "No plural do presente, -ent não se ouve.", f: "Ils parlent français." },
    { id: "fr-2", nivel: "A1", f: "Les amis arrivent.", partes: ["Le", "s", "amis", "arrivent."], certas: [1], pt: "Os amigos chegam.", e: "Antes de vogal, o s de les se ouve como z." },
  ] },
};
export default { cortes, exercicios };
