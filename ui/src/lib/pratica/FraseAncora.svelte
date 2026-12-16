<!--
  Frase nova (frase-âncora com transferência): depois da resposta, a palavra do cartão numa
  frase que você nunca viu, do Tatoeba. Você diz se entendeu; isso mede se a palavra passa para
  contextos novos, fora do FSRS (não muda o agendamento). A palavra-alvo é a que está em
  negrito no cartão.
  Copyright (C) 2026 Alyssom Fernandes
  Licença: GNU AGPL-3.0-or-later
-->
<script lang="ts">
  import { negritos, textoDoCampo } from "../idioma/conhecidas";
  import { formas, frases, type Frase } from "../idioma/pacote";
  import { registrar } from "./armazem";
  import { falarIngles } from "./audio";

  let { frente, verso, abrir = $bindable(false) }: { frente: string; verso: string; abrir?: boolean } = $props();

  const alvo = $derived.by(() => {
    const b = [...negritos(verso), ...negritos(frente)].find((x) => /^[A-Za-z][A-Za-z' -]{1,30}$/.test(x));
    if (b) return b.toLowerCase();
    const f = textoDoCampo(frente);
    return /^[A-Za-z][A-Za-z'-]{1,24}$/.test(f) ? f.toLowerCase() : null;
  });
  let frase = $state<Frase | null | undefined>(undefined);
  let verPt = $state(false);
  let respondeu = $state<boolean | null>(null);

  let indice: Map<string, string[]> | null = null;
  async function formasDe(l: string): Promise<string[]> {
    if (!indice) {
      indice = new Map();
      for (const [forma, base] of Object.entries(await formas())) {
        const lista = indice.get(base) ?? [];
        lista.push(forma);
        indice.set(base, lista);
      }
    }
    return [l, ...(indice.get(l) ?? [])];
  }
  async function buscar() {
    if (!alvo) return;
    const fs = await formasDe(alvo);
    const re = new RegExp(`\\b(${fs.map((x) => x.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})\\b`, "i");
    const doCartao = (textoDoCampo(frente) + " " + textoDoCampo(verso)).toLowerCase();
    const achadas: Frase[] = [];
    for (const f of await frases()) {
      const n = f.en.split(" ").length;
      if (n >= 4 && n <= 14 && re.test(f.en) && !doCartao.includes(f.en.toLowerCase().slice(0, 30))) achadas.push(f);
      if (achadas.length >= 40) break;
    }
    frase = achadas.length ? achadas[Math.floor(Math.random() * achadas.length)] : null;
  }
  $effect(() => { if (abrir && frase === undefined) void buscar(); });
  async function marcar(ok: boolean) {
    respondeu = ok;
    await registrar({ tipo: "transferencia", item: alvo ?? "", ok, novo: true, detalhe: { frase: frase?.enId } });
  }
  function destacar(t: string): { t: string; d: boolean }[] {
    if (!alvo) return [{ t, d: false }];
    const m = t.match(new RegExp(`\\b${alvo.slice(0, Math.max(3, alvo.length - 2)).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}[a-z']*`, "i"));
    if (!m || m.index === undefined) return [{ t, d: false }];
    return [{ t: t.slice(0, m.index), d: false }, { t: m[0], d: true }, { t: t.slice(m.index + m[0].length), d: false }];
  }
</script>

{#if alvo}
  {#if !abrir}
    <button class="abrir-frase" onclick={() => (abrir = true)} title="A palavra numa frase que você nunca viu; não muda o agendamento">Frase nova com “{alvo}” <kbd>F</kbd></button>
  {:else}
    <div class="frase-nova" role="note" aria-live="polite">
      {#if frase === undefined}<p class="nota">Procurando uma frase…</p>
      {:else if frase === null}<p class="nota">Não achei outra frase com “{alvo}” no acervo.</p>
      {:else}
        <p class="en" lang="en">{#each destacar(frase.en) as p, n (n)}{#if p.d}<strong>{p.t}</strong>{:else}{p.t}{/if}{/each}
          <button class="mini" onclick={() => falarIngles(frase!.en)} aria-label="Ouvir a frase">Ouvir</button></p>
        {#if verPt || respondeu !== null}<p class="pt">{frase.pt}</p>{/if}
        <div class="linha">
          {#if respondeu === null}
            <button class="mini-b" onclick={() => marcar(true)}>Entendi</button>
            <button class="mini-b" onclick={() => marcar(false)}>Não entendi</button>
            {#if !verPt}<button class="mini" onclick={() => (verPt = true)}>Ver a tradução</button>{/if}
          {:else}<span class="nota">Anotado. Não muda a data da revisão.</span>{/if}
        </div>
        <p class="credito">Tatoeba #{frase.enId} ({frase.enAutor}), CC BY 2.0 FR</p>
      {/if}
    </div>
  {/if}
{/if}

<style>
  .abrir-frase { font: inherit; font-size: var(--t-1); border: 0; background: none; color: var(--grafite); cursor: pointer; padding: 4px 8px; border-radius: var(--r-controle); }
  .abrir-frase:hover { color: var(--tinta); background: var(--ritmo-suave); }
  .abrir-frase kbd { font-size: 0.85em; }
  .frase-nova { display: grid; gap: 4px; padding: var(--e2) var(--e3); border-radius: var(--r-controle); background: var(--superficie); box-shadow: inset 3px 0 0 var(--marca); text-align: left; max-width: 640px; width: 100%; }
  .frase-nova p { margin: 0; }
  .en { font-size: var(--t1); }
  .pt, .nota, .credito { color: var(--grafite); font-size: var(--t-1); }
  .linha { display: flex; gap: var(--e2); flex-wrap: wrap; align-items: center; }
  .mini { font: inherit; font-size: var(--t-1); border: 0; background: none; color: var(--grafite); text-decoration: underline; cursor: pointer; padding: 0 4px; }
  .mini-b { font: inherit; font-size: var(--t-1); border: 1px solid var(--linha-forte); background: var(--papel); color: var(--tinta); border-radius: var(--r-controle); padding: 4px 10px; cursor: pointer; }
</style>
