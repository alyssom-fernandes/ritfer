<!--
  Perfil de pronúncia do brasileiro: os padrões que mais pesam para quem fala português, cada um
  com o acerto medido nos exercícios de ouvir (últimos 60 dias) e o caminho perceber → produzir.
  Sem nota automática da pronúncia: a produção é gravar e comparar com o modelo.
  Copyright (C) 2026 Alyssom Fernandes
  Licença: GNU AGPL-3.0-or-later
-->
<script lang="ts">
  import { onMount } from "svelte";
  import Exercicio from "./Exercicio.svelte";
  import { lingua } from "../lingua/atual.svelte";
  import { itensDe, type GrupoPares } from "../lingua/exercicios/rodada";
  import { eventos, type Evento } from "./armazem";
  import { proprios } from "./conteudo";
  import { doProprio, itemDoRegistro } from "./proprios";

  let { onvoltar, onabrir }: { onvoltar: () => void; onabrir: (ex: string, arg?: string) => void } = $props();

  interface Padrao {
    id: string; titulo: string; porque: string;
    /** de que eventos sai a medida: o exercício e o começo do item */
    medida: { ex: string; prefixos?: string[] }[];
    perceber: { ex: string; arg?: string; rotulo: string };
    produzir?: { ex: string; arg?: string; rotulo: string };
  }
  const DO_INGLES: Padrao[] = [
    { id: "th", titulo: "TH (think, this)", porque: "Vira s, t, f ou d: \"sink\" no lugar de \"think\", \"day\" no lugar de \"they\".",
      medida: [{ ex: "pares", prefixos: ["th-s:", "th-t:", "th-f:", "dh-d:"] }],
      perceber: { ex: "pares", arg: "th-s", rotulo: "Ouvir th × s" }, produzir: { ex: "pares", arg: "th-t", rotulo: "Dizer three × tree" } },
    { id: "vogal", titulo: "Vogal intrusa", porque: "O português põe vogal entre consoantes e no fim: \"eskool\", \"bigui\".",
      medida: [{ ex: "pares", prefixos: ["vogal-final:", "s-inicial:"] }],
      perceber: { ex: "pares", arg: "vogal-final", rotulo: "Ouvir big × biggie" }, produzir: { ex: "pares", arg: "s-inicial", rotulo: "Dizer school, speak" } },
    { id: "i", titulo: "/ɪ/ × /iː/ (ship × sheep)", porque: "O português tem um \"i\" só; em inglês a duração e a qualidade mudam a palavra.",
      medida: [{ ex: "pares", prefixos: ["i-ii:", "u-uu:"] }],
      perceber: { ex: "pares", arg: "i-ii", rotulo: "Ouvir ship × sheep" }, produzir: { ex: "pares", arg: "u-uu", rotulo: "Dizer full × fool" } },
    { id: "ae", titulo: "/æ/ × /ɛ/ (bad × bed)", porque: "O /æ/ não existe em português e costuma virar \"é\".",
      medida: [{ ex: "pares", prefixos: ["ae-e:", "a-o:"] }],
      perceber: { ex: "pares", arg: "ae-e", rotulo: "Ouvir bad × bed" }, produzir: { ex: "pares", arg: "a-o", rotulo: "Dizer cut × cot" } },
    { id: "schwa", titulo: "Schwa e ritmo", porque: "As sílabas fracas encolhem (to, of, the viram \"tə\", \"əv\", \"ðə\"); ler cada sílaba igual soa pesado.",
      medida: [{ ex: "fracas" }, { ex: "conectada" }],
      perceber: { ex: "fracas", rotulo: "Palavras fracas" }, produzir: { ex: "conectada", rotulo: "Fala conectada" } },
    { id: "acento", titulo: "Acento de cognatos", porque: "Palavras parecidas levam o acento de outro jeito: COMfortable, não \"comfortABle\".",
      medida: [{ ex: "acento" }],
      perceber: { ex: "acento", rotulo: "Acento dos cognatos" }, produzir: { ex: "acento", rotulo: "Repetir marcando a forte" } },
    { id: "ed", titulo: "-ed e -s finais", porque: "O -ed vira sílaba a mais (\"work-ED\") ou some; o -s final some na fala.",
      medida: [{ ex: "pares", prefixos: ["ed:", "final-vozeado:"] }],
      perceber: { ex: "pares", arg: "ed", rotulo: "Ouvir walk × walked" }, produzir: { ex: "pares", arg: "final-vozeado", rotulo: "Dizer bag × back" } },
    { id: "h", titulo: "\"h\" inicial", porque: "O h de \"hat\" é só um sopro; o \"r\" carioca ou o h mudo trocam a palavra.",
      medida: [{ ex: "pares", prefixos: ["h-r:"] }],
      perceber: { ex: "pares", arg: "h-r", rotulo: "Ouvir hat × rat" }, produzir: { ex: "pares", arg: "h-r", rotulo: "Dizer hat × rat" } },
  ];
  /** nas outras línguas, os grupos do exercício de sons do pacote */
  let padroes = $state.raw<Padrao[]>(lingua.id === "en" ? DO_INGLES : []);
  async function doPacote(): Promise<Padrao[]> {
    const ps = (await proprios()).filter((p) => p.motor === "pares");
    return ps.flatMap((p) => itensDe(p).filter((x): x is GrupoPares => x.motor === "pares").map((g) => ({
      id: g.id, titulo: g.titulo, porque: g.dica, medida: [{ ex: p.ex, prefixos: [`${g.id}:`] }],
      perceber: { ex: p.ex, arg: g.id, rotulo: `Ouvir ${(g.pares[0] ?? []).slice(0, 2).join(" × ")}` },
    })));
  }
  const DIAS = 60;
  const MINIMO = 8;
  let medidas = $state(new Map<string, { n: number; ok: number }>());
  onMount(async () => {
    if (!padroes.length) padroes = await doPacote();
    const desde = Date.now() - DIAS * 86_400_000;
    const evs = await eventos({ desde });
    const m = new Map<string, { n: number; ok: number }>();
    for (const p of padroes) {
      const r = { n: 0, ok: 0 };
      for (const e of evs) {
        const ex = doProprio(e);
        if (!ex || !p.medida.some((x) => x.ex === ex && (!x.prefixos || x.prefixos.some((pre) => itemDoRegistro(e).startsWith(pre))))) continue;
        r.n++; if (e.ok) r.ok++;
      }
      m.set(p.id, r);
    }
    medidas = m;
  });
  function estado(id: string): { rotulo: string; classe: string; pct: number | null } {
    const r = medidas.get(id);
    if (!r || r.n < MINIMO) return { rotulo: r?.n ? `não medido (${r.n} de ${MINIMO} respostas)` : "não medido", classe: "nao", pct: null };
    const pct = Math.round((r.ok / r.n) * 100);
    return pct < 70 ? { rotulo: `confunde (${pct}%)`, classe: "fraco", pct } : pct < 90 ? { rotulo: `quase (${pct}%)`, classe: "quase", pct } : { rotulo: `firme (${pct}%)`, classe: "firme", pct };
  }
  /** o padrão mais fraco já medido, para começar por ele */
  const primeiro = $derived([...padroes].map((p) => ({ p, e: estado(p.id) })).filter((x) => x.e.pct !== null).sort((a, b) => (a.e.pct ?? 0) - (b.e.pct ?? 0))[0]);
</script>

<Exercicio titulo="Perfil de pronúncia" {onvoltar}
  dica="Os pontos em que o português mais puxa a pronúncia do {lingua.nome}. O acerto vem dos exercícios de ouvir dos últimos {DIAS} dias; com menos de {MINIMO} respostas, o ponto fica como não medido. Primeiro perceber (ouvir a diferença), depois produzir (dizer e comparar com o modelo).">
  <div>
    <h2 class="v-pergunta">{primeiro && (primeiro.e.pct ?? 100) < 90 ? `Comece por ${primeiro.p.titulo}` : `${padroes.length === 8 ? "Oito" : padroes.length} sons que o português puxa`}</h2>
    <p class="v-explica">{primeiro && (primeiro.e.pct ?? 100) < 90 ? "É o seu ponto mais fraco agora." : "O acerto sai dos exercícios de ouvir."}</p>
  </div>
  <div class="v-secoes">
    {#each padroes as p (p.id)}
      {@const e = estado(p.id)}
      <details open={primeiro?.p.id === p.id}>
        <summary><span>{p.titulo}<em>{e.rotulo[0].toUpperCase() + e.rotulo.slice(1)}</em></span></summary>
        <div class="dentro">
          <p class="v-traducao">{p.porque}</p>
          <button class="v-contorno" onclick={() => onabrir(p.perceber.ex, p.perceber.arg)}>{p.perceber.rotulo}</button>
          {#if p.produzir}<button class="v-quieto" onclick={() => onabrir(p.produzir!.ex, p.produzir!.arg)}>{p.produzir.rotulo}</button>{/if}
        </div>
      </details>
    {/each}
  </div>
</Exercicio>

<style>
  .v-secoes { border-top: 1px solid var(--linha); }
  .dentro { display: grid; gap: 6px; padding-bottom: 16px; }
  .dentro .v-traducao { margin-bottom: 8px; }
</style>
