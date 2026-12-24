// Ritfer: que letras do japonês a pessoa já lê, e a ajuda de leitura que aparece em cima das palavras.
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later
//
// Quem começa do zero vê "watashi" em cima de 私. Palavra por palavra, as letras latinas somem quando a pessoa já
// reconhece todos os kana dela, e fica só a leitura em cima dos kanji (furigana). O que ela sabe sai do exercício de
// kana: duas respostas certas, sendo certa a última. Guardado no banco da prática do japonês, vai junto no backup.
import { eventos, lerKv, mudarKv } from "../pratica/armazem";
import { itemDoRegistro } from "../pratica/proprios";
import { nivelGuardado } from "../pratica/nivel";
import { pratica, type ItemEscrita } from "./conteudo";
import { conhecidas, faltaLer, jaLe, type Le } from "./letras";
import { kanaDe, romajiDe } from "./romaji";
import type { Token } from "./texto";

/** aos-poucos: letras latinas até saber o kana; kana: só a leitura em cima dos kanji; nada: o texto puro */
export type Ajuda = "aos-poucos" | "kana" | "nada";
interface Guardado { le?: Le; ajuda?: Ajuda }

let ajuda = $state<Ajuda>("aos-poucos"), le = $state<Le | null>(null), sabe = $state.raw<ReadonlySet<string>>(new Set());
let lido: Promise<void> | null = null, letras: ItemEscrita[] = [], kanji: ItemEscrita[] = [];
const vistos = new Map<string, { certas: number; ultimo: boolean }>();
const refazer = () => { sabe = conhecidas(letras, vistos, le); };
const anotar = (id: string, ok: boolean) => { const v = vistos.get(id); vistos.set(id, { certas: (v?.certas ?? 0) + (ok ? 1 : 0), ultimo: ok }); };

async function abrir() {
  const [g, p, evs, n] = await Promise.all([lerKv<Guardado>("letras", {}, "ja"), pratica("ja"), eventos({ tipo: "proprio" }, "ja"), nivelGuardado()]);
  const de = (ex: string) => (p.proprios.find((x) => x.ex === ex)?.itens ?? []) as unknown as ItemEscrita[];
  letras = de("kana"); kanji = de("kanji");
  vistos.clear();
  for (const e of evs) if (/^(kana|kanji):/.test(e.item)) anotar(itemDoRegistro(e), e.ok);
  ajuda = g.ajuda ?? "aos-poucos";
  // quem já tem nível de palavras acima do primeiro lê kana: sem ele não teria chegado lá
  le = g.le ?? ((n ?? 1) > 1 ? "kana" : null);
  refazer();
}

export const letrasJa = {
  /** Lê o que está guardado; chamar de novo não custa nada. */
  carregar: (): Promise<void> => (lido ??= abrir().catch(() => { lido = null; })),
  get ajuda() { return ajuda; },
  /** o que a pessoa disse que já lê; nulo quando ninguém perguntou ainda */
  get le() { return le; },
  /** nenhuma resposta de kana e ninguém perguntou: é a hora de perguntar */
  get perguntar() { return le === null && !vistos.size; },
  /** ainda há letra que a pessoa não viu */
  get faltam() { return kanji.some((x) => !vistos.has(x.id)) || letras.some((x) => !vistos.has(x.id) && !jaLe(x, le)); },
  escolherAjuda(x: Ajuda) { ajuda = x; void mudarKv<Guardado>("letras", (a) => ({ ...a, ajuda: x }), "ja"); },
  dizer(x: Le) { le = x; refazer(); void mudarKv<Guardado>("letras", (a) => ({ ...a, le: x }), "ja"); },
  /** Uma resposta do exercício de kana acabou de sair. */
  respondeu(id: string, ok: boolean) { if (letras.some((x) => x.id === id)) { anotar(id, ok); refazer(); } else if (kanji.some((x) => x.id === id)) anotar(id, ok); },
  /** O que vai em cima da palavra: letras latinas, a leitura dos kanji ou nada. */
  emCima(k: Token): Token {
    if (ajuda === "nada") return k.leitura ? { ...k, leitura: undefined } : k;
    const s = ajuda === "aos-poucos" ? kanaDe(k) : null;
    return s && faltaLer(s, sabe) ? { ...k, leitura: [[k.t, romajiDe(k)]] } : k;
  },
};
