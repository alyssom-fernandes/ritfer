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
  import { eventos, type Evento } from "./armazem";

  let { onvoltar, onabrir }: { onvoltar: () => void; onabrir: (ex: string, arg?: string) => void } = $props();

  interface Padrao {
    id: string; titulo: string; porque: string;
    /** de que eventos sai a medida: tipo e prefixo do item */
    medida: { tipo: Evento["tipo"]; prefixos?: string[] }[];
    perceber: { ex: string; arg?: string; rotulo: string };
    produzir: { ex: string; arg?: string; rotulo: string };
  }
  const PADROES: Padrao[] = [
    { id: "th", titulo: "TH (think, this)", porque: "Vira s, t, f ou d: \"sink\" no lugar de \"think\", \"day\" no lugar de \"they\".",
      medida: [{ tipo: "pares", prefixos: ["th-s:", "th-t:", "th-f:", "dh-d:"] }],
      perceber: { ex: "pares", arg: "th-s", rotulo: "Ouvir th × s" }, produzir: { ex: "pares", arg: "th-t", rotulo: "Dizer three × tree" } },
    { id: "vogal", titulo: "Vogal intrusa", porque: "O português põe vogal entre consoantes e no fim: \"eskool\", \"bigui\".",
      medida: [{ tipo: "pares", prefixos: ["vogal-final:", "s-inicial:"] }],
      perceber: { ex: "pares", arg: "vogal-final", rotulo: "Ouvir big × biggie" }, produzir: { ex: "pares", arg: "s-inicial", rotulo: "Dizer school, speak" } },
    { id: "i", titulo: "/ɪ/ × /iː/ (ship × sheep)", porque: "O português tem um \"i\" só; em inglês a duração e a qualidade mudam a palavra.",
      medida: [{ tipo: "pares", prefixos: ["i-ii:", "u-uu:"] }],
      perceber: { ex: "pares", arg: "i-ii", rotulo: "Ouvir ship × sheep" }, produzir: { ex: "pares", arg: "u-uu", rotulo: "Dizer full × fool" } },
    { id: "ae", titulo: "/æ/ × /ɛ/ (bad × bed)", porque: "O /æ/ não existe em português e costuma virar \"é\".",
      medida: [{ tipo: "pares", prefixos: ["ae-e:", "a-o:"] }],
      perceber: { ex: "pares", arg: "ae-e", rotulo: "Ouvir bad × bed" }, produzir: { ex: "pares", arg: "a-o", rotulo: "Dizer cut × cot" } },
    { id: "schwa", titulo: "Schwa e ritmo", porque: "As sílabas fracas encolhem (to, of, the viram \"tə\", \"əv\", \"ðə\"); ler cada sílaba igual soa pesado.",
      medida: [{ tipo: "ditado", prefixos: ["fracas:"] }, { tipo: "conectada" }],
      perceber: { ex: "fracas", rotulo: "Palavras fracas" }, produzir: { ex: "conectada", rotulo: "Fala conectada" } },
    { id: "acento", titulo: "Acento de cognatos", porque: "Palavras parecidas levam o acento de outro jeito: COMfortable, não \"comfortABle\".",
      medida: [{ tipo: "acento" }],
      perceber: { ex: "acento", rotulo: "Acento dos cognatos" }, produzir: { ex: "acento", rotulo: "Repetir marcando a forte" } },
    { id: "ed", titulo: "-ed e -s finais", porque: "O -ed vira sílaba a mais (\"work-ED\") ou some; o -s final some na fala.",
      medida: [{ tipo: "pares", prefixos: ["ed:", "final-vozeado:"] }],
      perceber: { ex: "pares", arg: "ed", rotulo: "Ouvir walk × walked" }, produzir: { ex: "pares", arg: "final-vozeado", rotulo: "Dizer bag × back" } },
    { id: "h", titulo: "\"h\" inicial", porque: "O h de \"hat\" é só um sopro; o \"r\" carioca ou o h mudo trocam a palavra.",
      medida: [{ tipo: "pares", prefixos: ["h-r:"] }],
      perceber: { ex: "pares", arg: "h-r", rotulo: "Ouvir hat × rat" }, produzir: { ex: "pares", arg: "h-r", rotulo: "Dizer hat × rat" } },
  ];
  const DIAS = 60;
  const MINIMO = 8;
  let medidas = $state(new Map<string, { n: number; ok: number }>());
  onMount(async () => {
    const desde = Date.now() - DIAS * 86_400_000;
    const evs = await eventos({ desde });
    const m = new Map<string, { n: number; ok: number }>();
    for (const p of PADROES) {
      const r = { n: 0, ok: 0 };
      for (const e of evs) {
        if (!p.medida.some((x) => x.tipo === e.tipo && (!x.prefixos || x.prefixos.some((pre) => e.item.startsWith(pre))))) continue;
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
  const primeiro = $derived([...PADROES].map((p) => ({ p, e: estado(p.id) })).filter((x) => x.e.pct !== null).sort((a, b) => (a.e.pct ?? 0) - (b.e.pct ?? 0))[0]);
</script>

<Exercicio titulo="Perfil de pronúncia" {onvoltar}
  dica="Os oito pontos em que o português mais puxa a pronúncia do inglês. O acerto vem dos exercícios de ouvir dos últimos {DIAS} dias; com menos de {MINIMO} respostas, o ponto fica como não medido. Primeiro perceber (ouvir a diferença), depois produzir (dizer e comparar com o modelo).">
  {#if primeiro && (primeiro.e.pct ?? 100) < 90}
    <p class="comece">Comece por <strong>{primeiro.p.titulo}</strong>: é o seu ponto mais fraco agora.</p>
  {/if}
  <ul class="padroes">
    {#each PADROES as p (p.id)}
      {@const e = estado(p.id)}
      <li class="bloco">
        <div class="cabeca"><h2>{p.titulo}</h2><span class="estado {e.classe}">{e.rotulo}</span></div>
        <p class="porque">{p.porque}</p>
        <div class="acoes">
          <button class="botao" class:principal={e.classe !== "firme"} onclick={() => onabrir(p.perceber.ex, p.perceber.arg)}>1. Perceber: {p.perceber.rotulo}</button>
          <button class="botao" onclick={() => onabrir(p.produzir.ex, p.produzir.arg)}>2. Produzir: {p.produzir.rotulo}</button>
        </div>
      </li>
    {/each}
  </ul>
</Exercicio>

<style>
  .comece { margin: 0 0 var(--e3); }
  .padroes { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 340px), 1fr)); gap: var(--e3); }
  .padroes li { display: grid; gap: var(--e2); align-content: start; }
  .cabeca { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: baseline; gap: var(--e2); }
  h2 { font-size: var(--t1); margin: 0; }
  .estado { font-size: var(--t-1); font-weight: 600; color: var(--grafite); }
  .estado.fraco { color: var(--erro-texto); }
  .estado.quase { color: var(--quase-texto, var(--tinta)); }
  .estado.firme { color: var(--certo-texto); }
  .porque { margin: 0; color: var(--grafite); font-size: var(--t-1); }
  .acoes { display: flex; flex-wrap: wrap; gap: var(--e2); }
</style>
