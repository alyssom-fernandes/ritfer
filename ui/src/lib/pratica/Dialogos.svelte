<!--
  Diálogos curtos do dia a dia, desmontados: ouvir a conversa inteira (com o português ao
  lado, se quiser), montar as falas na ordem e depois fazer um dos papéis: a outra pessoa fala,
  você vê o que dizer em português, responde em voz alta (pode gravar) e ouve o modelo.
  Conteúdo próprio (CC0); áudio do Kokoro-82M.
  Copyright (C) 2026 Alyssom Fernandes
  Licença: GNU AGPL-3.0-or-later
-->
<script lang="ts">
  import Mesa from "./Mesa.svelte";
  import Fim from "./Fim.svelte";
  import Icone from "../Icone.svelte";
  import { onMount } from "svelte";
  import Exercicio from "./Exercicio.svelte";
  import { audio, dialogos, embaralhar, type Dialogo } from "./conteudo";
  import { eventos, registrar, guardarGravacao } from "./armazem";
  import { esperar, parar, tocar } from "./audio";
  import { gravar, temGravador, tocarGravacao, type Gravacao } from "../voz";

  let { id, onvoltar }: { id?: string; onvoltar: () => void } = $props();

  let lista = $state<Dialogo[]>([]);
  let feitos = $state(new Set<string>());
  let d = $state<Dialogo | null>(null);
  let etapa = $state<"ouvir" | "montar" | "papel">("ouvir");
  let tocando = $state(-1);
  let comPt = $state(false);

  onMount(async () => {
    lista = await dialogos();
    feitos = new Set((await eventos({ tipo: "dialogo" })).filter((e) => e.ok).map((e) => e.item));
    if (id) { const x = lista.find((y) => y.id === id); if (x) abrir(x); }
  });
  function abrir(x: Dialogo) { d = x; etapa = "ouvir"; tocando = -1; comPt = false; }

  // ------------------------------------------------ ouvir
  let parado = false;
  async function ouvirTudo(desde = 0) {
    if (!d) return;
    parado = false;
    for (let k = desde; k < d.falas.length && !parado; k++) {
      tocando = k;
      await tocar(audio.dialogo(d.id, k));
      await esperar(250);
    }
    tocando = -1;
  }
  function pararTudo() { parado = true; parar(); tocando = -1; }

  // ------------------------------------------------ montar
  let pilha = $state<{ k: number; usado: boolean }[]>([]);
  let ordem = $state<number[]>([]);
  let montou = $state<boolean | null>(null);
  function comecarMontar() {
    pararTudo();
    etapa = "montar";
    pilha = embaralhar(d!.falas.map((_, k) => ({ k, usado: false })));
    ordem = []; montou = null;
  }
  async function pegar(p: { k: number; usado: boolean }) {
    if (p.usado || montou !== null) return;
    p.usado = true; ordem = [...ordem, p.k];
    if (ordem.length === d!.falas.length) {
      montou = ordem.every((k, n) => k === n);
      await registrar({ tipo: "dialogo", item: `${d!.id}:montar`, ok: montou });
    }
  }
  function desfazer() {
    if (montou !== null || !ordem.length) return;
    const k = ordem.at(-1)!; ordem = ordem.slice(0, -1);
    const p = pilha.find((x) => x.k === k); if (p) p.usado = false;
  }

  // ------------------------------------------------ papel
  let papel = $state<"A" | "B">("B");
  let vez = $state(0);
  let mostrarEn = $state(false);
  let rec = $state<Gravacao | null>(null);
  let minha = $state<Blob | null>(null);
  let notas = $state<boolean[]>([]);
  function comecarPapel(p: "A" | "B") {
    pararTudo();
    etapa = "papel"; papel = p; vez = 0; notas = []; mostrarEn = false; minha = null;
    void avancar();
  }
  /** toca as falas da outra pessoa até chegar a sua vez */
  async function avancar() {
    if (!d) return;
    while (vez < d.falas.length && d.falas[vez].q !== papel) {
      tocando = vez;
      await tocar(audio.dialogo(d.id, vez));
      await esperar(200);
      vez++;
    }
    tocando = -1;
    if (vez >= d.falas.length) await terminar();
  }
  async function alternarGravacao() {
    if (rec) { minha = await rec.parar(); rec = null; await guardarGravacao({ chave: `dialogo:${d!.id}:${vez}`, tipo: "dialogo", blob: minha }).catch(() => {}); }
    else { parar(); rec = await gravar(); }
  }
  async function ouvirModelo() { await tocar(audio.dialogo(d!.id, vez)); }
  async function compararComModelo() { if (minha) { await tocarGravacao(minha); await esperar(300); } await ouvirModelo(); }
  async function avaliar(ok: boolean) {
    notas = [...notas, ok];
    mostrarEn = false; minha = null;
    vez++;
    await avancar();
  }
  async function terminar() {
    const certos = notas.filter(Boolean).length;
    await registrar({ tipo: "dialogo", item: d!.id, ok: notas.length > 0 && certos / notas.length >= 0.8, detalhe: { papel, certos, total: notas.length } });
    if (notas.length && certos / notas.length >= 0.8) feitos = new Set([...feitos, d!.id]);
  }
  const fimDoPapel = $derived(etapa === "papel" && d && vez >= d.falas.length);
</script>

<Exercicio titulo={d ? d.titulo : "Diálogos"} onvoltar={d && !id ? () => { pararTudo(); d = null; } : onvoltar} voltar={d && !id ? "Diálogos" : "Praticar"}
  dica="Três etapas: ouvir a conversa, montar as falas na ordem e fazer um dos papéis em voz alta. A sua resposta não recebe nota automática: compare a sua gravação com o modelo e diga se saiu.">
  {#if !d}
    <div>
      <h2 class="v-pergunta">Que conversa você quer fazer?</h2>
      <ul class="v-linhas">
        {#each lista as x (x.id)}
          <li><button onclick={() => abrir(x)}><span>{x.titulo}<em>{x.objetivo[0].toUpperCase() + x.objetivo.slice(1)}</em></span><small>{feitos.has(x.id) ? "Feito" : x.nivel}</small></button></li>
        {/each}
      </ul>
    </div>
  {:else if etapa === "papel" && fimDoPapel}
    <Fim numero="{notas.filter(Boolean).length} de {notas.length}" titulo="falas saíram" feitas={notas}>
      {#snippet acoes()}
        <button class="v-grande" onclick={() => comecarPapel(papel === "A" ? "B" : "A")}>Fazer o outro papel</button>
        <button class="v-quieto" onclick={() => (d = null)}>Escolher outra conversa</button>
      {/snippet}
    </Fim>
  {:else if etapa === "papel"}
    {@const suaVez = tocando < 0 && !!d.falas[vez]}
    {@const f = d.falas[vez]}
    {@const dele = d.falas[Math.max(0, tocando)]}
    <!-- a fala do outro é o verso (faixa à esquerda); a sua vez é a frente, com o português -->
    <Mesa outro={!suaVez}>
      {#snippet topo()}{@render etapas()}{/snippet}
      {#snippet frente()}
        <p class="v-rot">Sua vez, em inglês</p>
        {#if f}<p class="v-frase">{f.pt}</p>
          {#if mostrarEn}<p class="modelo" lang="en">{f.en}</p>{/if}{/if}
      {/snippet}
      {#snippet verso()}
        <p class="v-rot">{dele.q} está falando</p>
        <p class="v-frase" lang="en">{dele.en}</p>
      {/snippet}
      {#snippet pe()}
        {#if suaVez}
          {#if !mostrarEn}
            {#if temGravador()}
              <button class="v-grava" class:feita={!!minha && !rec} onclick={alternarGravacao} aria-label={rec ? "Parar a gravação" : "Gravar a resposta"}>{#if rec}<i class="v-parar"></i>{:else}<Icone nome="microfone" tamanho={36} />{/if}</button>
              <p class="v-grava-rotulo">{rec ? "Gravando. Toque para parar" : minha ? "Gravado" : "Gravar é opcional"}</p>
            {/if}
            <button class={minha || !temGravador() ? "v-grande" : "v-contorno"} disabled={!!rec} onclick={() => { mostrarEn = true; void (minha ? compararComModelo() : ouvirModelo()); }}>{minha ? "Comparar com o modelo" : "Já disse. Ouvir o modelo"}</button>
          {:else}
            <button class="v-quieto" onclick={() => void (minha ? compararComModelo() : ouvirModelo())}>{minha ? "Ouvir a minha e o modelo" : "Ouvir o modelo de novo"}</button>
            <div class="v-par"><button class="v-contorno" onclick={() => avaliar(false)}>Não saiu</button><button class="v-grande" onclick={() => avaliar(true)}>Saiu</button></div>
          {/if}
        {/if}
        <button class="v-quieto" onclick={() => comecarPapel(papel === "A" ? "B" : "A")}>Você é {papel}. Trocar para {papel === "A" ? "B" : "A"}</button>
      {/snippet}
    </Mesa>
  {:else}
    {@render etapas()}
    {#if etapa === "ouvir"}
      <ol class="conversa">
        {#each d.falas as f, k (k)}
          <li class:meu={f.q === "B"} class:apagada={tocando >= 0 && tocando !== k}>
            <button class="v-fala" class:minha={f.q === "B"} onclick={() => { pararTudo(); void tocar(audio.dialogo(d!.id, k)); }} title="Ouvir esta fala" lang="en">{f.en}</button>
            {#if comPt}<span class="v-credito">{f.pt}</span>{/if}
          </li>
        {/each}
      </ol>
      <div class="fixo">
        {#if tocando >= 0}<button class="v-contorno" onclick={pararTudo}><i class="v-parar"></i>Parar</button>
        {:else}<button class="v-grande" onclick={() => ouvirTudo()}><Icone nome="som" tamanho={24} />Ouvir a conversa</button>{/if}
        <div class="v-par"><button class="v-quieto" aria-pressed={comPt} onclick={() => (comPt = !comPt)}>{comPt ? "Sem o português" : "Com o português"}</button><button class="v-quieto" onclick={comecarMontar}>Montar</button></div>
      </div>
    {:else}
      <div>
        <h2 class="v-pergunta">{montou === null ? "Ponha a conversa em ordem" : montou ? "Na ordem certa" : "Algumas fora do lugar"}</h2>
        {#if montou === null}<p class="v-explica">Toque nas falas, da primeira à última.</p>
        {:else if !montou}<p class="v-explica">São as que têm a borda tracejada. A ordem certa está em Ouvir.</p>{/if}
      </div>
      {#if ordem.length}
        <ol class="conversa">
          {#each ordem as k, n (k)}<li class:meu={d.falas[k].q === "B"}><span class="v-fala" class:minha={d.falas[k].q === "B"} class:fora={montou !== null && k !== n} lang="en">{d.falas[k].en}</span></li>{/each}
        </ol>
      {/if}
      {#if montou === null}
        <div class="v-ops">{#each pilha as p (p.k)}{#if !p.usado}<button lang="en" onclick={() => pegar(p)}>{d.falas[p.k].en}</button>{/if}{/each}</div>
        {#if ordem.length}<button class="v-quieto" onclick={desfazer}>Desfazer a última</button>{/if}
      {:else}
        <div class="fazer"><button class="v-grande" onclick={() => comecarPapel("B")}>Fazer um dos papéis</button><button class="v-quieto" onclick={comecarMontar}>Montar de novo</button></div>
      {/if}
    {/if}
  {/if}
</Exercicio>

{#snippet etapas()}
  <div class="v-seg" role="tablist" aria-label="Etapa">
    <button role="tab" aria-selected={etapa === "ouvir"} onclick={() => { pararTudo(); etapa = "ouvir"; }}>Ouvir</button>
    <button role="tab" aria-selected={etapa === "montar"} onclick={comecarMontar}>Montar</button>
    <button role="tab" aria-selected={etapa === "papel"} onclick={() => comecarPapel(papel)}>Falar</button>
  </div>
{/snippet}

<style>
  .conversa { list-style: none; padding: 0; margin: 0; display: grid; gap: 10px; }
  .conversa li { display: grid; gap: 5px; justify-items: start; max-width: 90%; transition: opacity 160ms; }
  .conversa .meu { justify-self: end; justify-items: end; text-align: right; }
  .apagada { opacity: 0.45; }
  .fora { outline: 2.5px dashed var(--quase); outline-offset: 2px; }
  .fixo { position: sticky; bottom: 0; z-index: 2; margin: 0 -22px; padding: 12px 22px calc(6px + env(safe-area-inset-bottom)); display: grid; gap: 2px; background: var(--papel); }
  .fazer { display: grid; gap: 4px; }
  .modelo { margin: 0; padding-top: 16px; border-top: 1px solid var(--linha); font-size: 22px; line-height: 1.3; font-weight: 640; }
</style>
