<!--
  Frase nova (frase-âncora com transferência): depois da resposta, a palavra do cartão numa
  frase que você nunca viu, do Tatoeba. Você diz se entendeu; isso mede se a palavra passa para
  contextos novos, fora do FSRS (não muda o agendamento). A palavra-alvo é a que está em
  negrito no cartão.
  Copyright (C) 2026 Alyssom Fernandes
  Licença: GNU AGPL-3.0-or-later
-->
<script lang="ts" module>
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
  import { untrack } from "svelte";
  import { formas, frases, type Frase } from "../idioma/pacote";
  import { registrar } from "./armazem";
  import { falarEm } from "./audio";
  import { LINGUAS, type IdLingua } from "../lingua/linguas";
  import { baixar, disponiveis, instalado } from "../lingua/pacotes";

  /** `l` é a língua do cartão, que pode não ser a última que a pessoa abriu */
  let { l, frente, verso, abrir = false }: { l: IdLingua; frente: string; verso: string; abrir?: boolean } = $props();
  /** as frases vêm no pacote da língua: sem ele, o que falta baixar, em bytes (0 = não há pacote) */
  let falta = $state<number | null>(null);
  let trazendo = $state(false);
  let erro = $state("");
  const mb = (b: number) => (b / 1e6).toLocaleString("pt-BR", { maximumFractionDigits: 1 });
  async function trazer() {
    trazendo = true; erro = "";
    try { await baixar(l, ["base", "frases"]); falta = null; await buscar(); }
    catch (e) { erro = e instanceof Error ? e.message : String(e); }
    trazendo = false;
  }

  const alvo = $derived(palavraDoCartao(frente, verso));
  let frase = $state<Frase | null | undefined>(undefined);
  let verPt = $state(false);
  let respondeu = $state<boolean | null>(null);

  const cru = (x: string) => x.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  let indice: Map<string, string[]> | null = null;
  async function formasDe(p: string): Promise<string[]> {
    if (!indice) {
      indice = new Map();
      for (const [forma, bases] of Object.entries(await formas(l))) for (const base of [bases].flat()) (indice.get(base) ?? indice.set(base, []).get(base)!).push(forma);
    }
    return [p, ...(indice.get(p) ?? [])];
  }
  async function buscar() {
    if (!alvo) return;
    if (!(await instalado(l).catch(() => null))) { const d = (await disponiveis()).find((x) => x.lingua === l); falta = d ? d.bytes.base + d.bytes.frases : 0; return; }
    const fs = await formasDe(alvo);
    const re = new RegExp(l === "ja" ? `(${fs.map(cru).join("|")})` : `(?<![\\p{L}\\p{M}])(${fs.map(cru).join("|")})(?![\\p{L}\\p{M}])`, "iu");
    const doCartao = (textoDoCampo(frente) + " " + textoDoCampo(verso)).toLowerCase();
    const achadas: Frase[] = [];
    for (const f of await frases(l)) {
      const n = l === "ja" ? f.t.length / 2.5 : f.t.split(" ").length;
      if (n >= 4 && n <= 14 && re.test(f.t) && !doCartao.includes(f.t.toLowerCase().slice(0, 30))) achadas.push(f);
      if (achadas.length >= 40) break;
    }
    frase = achadas.length ? achadas[Math.floor(Math.random() * achadas.length)] : null;
  }
  $effect(() => { if (abrir) untrack(() => { if (frase === undefined && falta === null) void buscar(); }); });
  async function marcar(ok: boolean) {
    respondeu = ok;
    await registrar({ tipo: "transferencia", item: alvo ?? "", ok, novo: true, detalhe: { frase: frase?.id } });
  }
  function destacar(t: string): { t: string; d: boolean }[] {
    if (!alvo) return [{ t, d: false }];
    const raiz = cru(l === "ja" ? alvo : alvo.slice(0, Math.max(3, alvo.length - 2)));
    const m = t.match(new RegExp(l === "ja" ? raiz : `(?<![\\p{L}\\p{M}])${raiz}[\\p{L}\\p{M}'’]*`, "iu"));
    if (!m || m.index === undefined) return [{ t, d: false }];
    return [{ t: t.slice(0, m.index), d: false }, { t: m[0], d: true }, { t: t.slice(m.index + m[0].length), d: false }];
  }
</script>

{#if alvo && abrir}
    <div class="frase-nova" role="note" aria-live="polite">
      {#if falta !== null}
        <p class="nota">{falta ? `As frases vêm com o ${LINGUAS[l].nome}, que ainda não está neste aparelho.` : `Ainda não há frases em ${LINGUAS[l].nome}.`}</p>
        {#if erro}<p class="nota" role="alert">{erro}</p>{/if}
        {#if falta}<div class="linha"><button class="mini-b" disabled={trazendo} onclick={trazer}>{trazendo ? "Baixando…" : `Baixar, ${mb(falta)} MB`}</button></div>{/if}
      {:else if frase === undefined}<p class="nota">Procurando uma frase…</p>
      {:else if frase === null}<p class="nota">Não achei outra frase com “{alvo}” no acervo.</p>
      {:else}
        <p class="en" lang={l}>{#each destacar(frase.t) as p, n (n)}{#if p.d}<strong>{p.t}</strong>{:else}{p.t}{/if}{/each}
          <button class="mini" onclick={() => falarEm(l, frase!.t)} aria-label="Ouvir a frase">Ouvir</button></p>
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
  .mini { min-height: 44px; font: inherit; font-size: 0.9375rem; font-weight: 640; border: 0; background: none; color: var(--tinta); text-decoration: underline; text-decoration-color: var(--ritmo); text-decoration-thickness: 2px; text-underline-offset: 5px; cursor: pointer; padding: 0 6px; }
  .mini-b { min-height: 44px; font: inherit; font-weight: 640; border: 1.5px solid var(--campo); background: none; color: var(--tinta); border-radius: var(--r-controle); padding: 0 14px; cursor: pointer; }
</style>
