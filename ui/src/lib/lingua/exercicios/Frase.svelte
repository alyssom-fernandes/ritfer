<!--
  A frase de um exercício próprio, na língua: com a lacuna vazia, com a resposta no lugar ou com trechos
  marcados. No japonês, o corte e a leitura vêm da frase completa, que é a que o pacote traz pronta.
  Copyright (C) 2026 Alyssom Fernandes
  Licença: GNU AGPL-3.0-or-later
-->
<script lang="ts">
  import { tokensDe, type ApoioLingua } from "../conteudo";
  import { lerCorte } from "../texto";
  import TextoLingua from "../TextoLingua.svelte";
  import { completa, NADA } from "./rodada";

  let { ap, f, resposta, aberta = false, palavra, marcas = [], classe = "" }: {
    ap: ApoioLingua; f: string;
    /** o que completa a lacuna */
    resposta?: string;
    /** a lacuna ainda vazia */
    aberta?: boolean;
    /** a palavra em destaque */
    palavra?: string;
    /** trechos em destaque, em posições do texto */
    marcas?: [number, number][];
    classe?: string;
  } = $props();

  const lacuna = $derived(f.includes("___"));
  const inteira = $derived(lacuna && resposta !== undefined ? completa(f, resposta) : f);
  const alcance = $derived.by((): [number, number][] => {
    if (lacuna) { const i = f.indexOf("___"); return resposta && resposta !== NADA ? [[i, i + resposta.length]] : []; }
    if (!palavra) return marcas;
    const i = inteira.toLowerCase().indexOf(palavra.toLowerCase());
    return i < 0 ? marcas : [...marcas, [i, i + palavra.length]];
  });
  // a posição de cada palavra no texto diz quais ficam marcadas
  const lugares = $derived.by(() => { let p = 0; const l: [number, number][] = []; for (const k of tokensDe(ap, inteira)) { if (k.palavra) l.push([p, p + k.t.length]); p += k.t.length; } return l; });
  function marcada(n: number): string {
    const [a, b] = lugares[n] ?? [0, 0], m = alcance.find(([i, j]) => a < j && b > i);
    return m ? (b < m[1] && ap.l !== "ja" ? "px-marca segue" : "px-marca") : "";
  }

  /** Os dois lados da lacuna, com a pontuação que não pode se soltar dela. */
  const lados = $derived.by(() => {
    if (!lacuna) return null;
    const [a0, b0] = f.split("___"), cola1 = /[^\s\p{L}\p{N}]+$/u.exec(a0)?.[0] ?? "", cola2 = /^[^\s\p{L}\p{N}]+/u.exec(b0)?.[0] ?? "";
    const a = a0.slice(0, a0.length - cola1.length), b = b0.slice(cola2.length);
    const corte = resposta !== undefined ? ap.cortes?.[inteira] : undefined;
    if (!corte) return { a, b, cola1, cola2, ap };
    // reparte o corte da frase completa entre os dois lados
    const junta = (de: number, ate: number, t: string) => { let p = 0; const l = corte.split("|").filter((k) => { const n = lerCorte(k)[0]?.t.length ?? 0, dentro = p >= de && p + n <= ate; p += n; return dentro; }); return lerCorte(l.join("|")).map((k) => k.t).join("") === t ? { [t]: l.join("|") } : {}; };
    return { a, b, cola1, cola2, ap: { ...ap, cortes: { ...junta(0, a.length, a), ...junta(inteira.length - b.length, inteira.length, b) } } };
  });
</script>

<p class="v-frase px-frase {classe}" class:px-ja={ap.l === "ja"}>{#if aberta && lados}{#if lados.a}<TextoLingua a={lados.ap} t={lados.a} />{/if}<span class="junto">{lados.cola1}<span class="lacuna"><span class="so-leitor">lacuna</span></span>{lados.cola2}</span>{#if lados.b}<TextoLingua a={lados.ap} t={lados.b} />{/if}{:else}<TextoLingua a={ap} t={inteira} classe={(_k, n) => marcada(n)} />{/if}</p>

<style>
  .junto { white-space: nowrap; }
  .lacuna { position: relative; display: inline-block; width: 2.6em; height: 1em; border-bottom: 3px solid var(--dobra); vertical-align: -0.12em; }
  .px-frase :global(.px-marca) { font-weight: 800; border-bottom: 3px solid var(--px-grifo, var(--grifo)); }
  /* um trecho de várias palavras tem um traço só */
  .px-frase :global(.px-marca.segue) { padding-right: 0.3em; margin-right: -0.3em; }
</style>
