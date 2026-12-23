<!--
  Frase nova (frase-âncora com transferência): depois da resposta, a palavra do cartão numa
  frase que você nunca viu, do Tatoeba. Você diz se entendeu; isso mede se a palavra passa para
  contextos novos, fora do FSRS (não muda o agendamento). A palavra-alvo é a que está em
  negrito no cartão.
  Copyright (C) 2026 Alyssom Fernandes
  Licença: GNU AGPL-3.0-or-later
-->
<script lang="ts" module>
  import { lingua } from "../lingua/atual.svelte";
  import { negritos, textoDoCampo } from "../idioma/conhecidas";

  /** a palavra da língua no cartão: a do negrito, ou a frente inteira quando é uma palavra só */
  export function palavraDoCartao(frente: string, verso: string): string | null {
    const b = [...negritos(verso), ...negritos(frente)].find((x) => /^\p{L}[\p{L}\p{M}'’ -]{0,30}$/u.test(x));
    if (b) return b.toLowerCase();
    const f = textoDoCampo(frente);
    return /^\p{L}[\p{L}\p{M}'’-]{0,24}$/u.test(f) ? f.toLowerCase() : null;
  }
</script>

<script lang="ts">
  import { formas, frases, type Frase } from "../idioma/pacote";
  import { registrar } from "./armazem";
  import { falarEm } from "./audio";

  let { frente, verso, abrir = false }: { frente: string; verso: string; abrir?: boolean } = $props();

  const alvo = $derived(palavraDoCartao(frente, verso));
  let frase = $state<Frase | null | undefined>(undefined);
  let verPt = $state(false);
  let respondeu = $state<boolean | null>(null);

  const cru = (x: string) => x.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  let indice: Map<string, string[]> | null = null;
  async function formasDe(l: string): Promise<string[]> {
    if (!indice) {
      indice = new Map();
      for (const [forma, bases] of Object.entries(await formas())) for (const base of [bases].flat()) (indice.get(base) ?? indice.set(base, []).get(base)!).push(forma);
    }
    return [l, ...(indice.get(l) ?? [])];
  }
  async function buscar() {
    if (!alvo) return;
    const fs = await formasDe(alvo);
    const re = new RegExp(lingua.id === "ja" ? `(${fs.map(cru).join("|")})` : `(?<![\\p{L}\\p{M}])(${fs.map(cru).join("|")})(?![\\p{L}\\p{M}])`, "iu");
    const doCartao = (textoDoCampo(frente) + " " + textoDoCampo(verso)).toLowerCase();
    const achadas: Frase[] = [];
    for (const f of await frases()) {
      const n = lingua.id === "ja" ? f.t.length / 2.5 : f.t.split(" ").length;
      if (n >= 4 && n <= 14 && re.test(f.t) && !doCartao.includes(f.t.toLowerCase().slice(0, 30))) achadas.push(f);
      if (achadas.length >= 40) break;
    }
    frase = achadas.length ? achadas[Math.floor(Math.random() * achadas.length)] : null;
  }
  $effect(() => { if (abrir && frase === undefined) void buscar(); });
  async function marcar(ok: boolean) {
    respondeu = ok;
    await registrar({ tipo: "transferencia", item: alvo ?? "", ok, novo: true, detalhe: { frase: frase?.id } });
  }
  function destacar(t: string): { t: string; d: boolean }[] {
    if (!alvo) return [{ t, d: false }];
    const raiz = cru(lingua.id === "ja" ? alvo : alvo.slice(0, Math.max(3, alvo.length - 2)));
    const m = t.match(new RegExp(lingua.id === "ja" ? raiz : `(?<![\\p{L}\\p{M}])${raiz}[\\p{L}\\p{M}'’]*`, "iu"));
    if (!m || m.index === undefined) return [{ t, d: false }];
    return [{ t: t.slice(0, m.index), d: false }, { t: m[0], d: true }, { t: t.slice(m.index + m[0].length), d: false }];
  }
</script>

{#if alvo && abrir}
    <div class="frase-nova" role="note" aria-live="polite">
      {#if frase === undefined}<p class="nota">Procurando uma frase…</p>
      {:else if frase === null}<p class="nota">Não achei outra frase com “{alvo}” no acervo.</p>
      {:else}
        <p class="en" lang={lingua.id}>{#each destacar(frase.t) as p, n (n)}{#if p.d}<strong>{p.t}</strong>{:else}{p.t}{/if}{/each}
          <button class="mini" onclick={() => falarEm(lingua.id, frase!.t)} aria-label="Ouvir a frase">Ouvir</button></p>
        {#if verPt || respondeu !== null}<p class="pt">{frase.pt}</p>{/if}
        <div class="linha">
          {#if respondeu === null}
            <button class="mini-b" onclick={() => marcar(true)}>Entendi</button>
            <button class="mini-b" onclick={() => marcar(false)}>Não entendi</button>
            {#if !verPt}<button class="mini" onclick={() => (verPt = true)}>Ver a tradução</button>{/if}
          {:else}<span class="nota">Anotado. Não muda a data da revisão.</span>{/if}
        </div>
        <p class="credito">Tatoeba #{frase.id} ({frase.autor}), CC BY 2.0 FR</p>
      {/if}
    </div>
{/if}

<style>
  .frase-nova { display: grid; gap: 4px; padding: var(--e2) var(--e3); border-radius: var(--r-controle); background: var(--superficie); border: 1px solid var(--linha); text-align: left; max-width: 640px; width: 100%; }
  .frase-nova p { margin: 0; }
  .en { font-size: var(--t1); }
  .pt, .nota, .credito { color: var(--grafite); font-size: var(--t-1); }
  .linha { display: flex; gap: var(--e2); flex-wrap: wrap; align-items: center; }
  .mini { min-height: 44px; font: inherit; font-size: 15px; font-weight: 640; border: 0; background: none; color: var(--tinta); text-decoration: underline; text-decoration-color: var(--ritmo); text-decoration-thickness: 2px; text-underline-offset: 5px; cursor: pointer; padding: 0 6px; }
  .mini-b { min-height: 44px; font: inherit; font-weight: 640; border: 1.5px solid var(--campo); background: none; color: var(--tinta); border-radius: var(--r-controle); padding: 0 14px; cursor: pointer; }
</style>
