<!--
  Diálogos curtos do dia a dia, desmontados: ouvir a conversa inteira (com o português ao
  lado, se quiser), montar as falas na ordem e depois fazer um dos papéis: a outra pessoa fala,
  você vê o que dizer em português, responde em voz alta (pode gravar) e ouve o modelo.
  Conteúdo próprio (CC0); áudio do Kokoro-82M.
  Copyright (C) 2026 Alyssom Fernandes
  Licença: GNU AGPL-3.0-or-later
-->
<script lang="ts">
  import { lingua } from "../lingua/atual.svelte";
  import NaLingua from "../lingua/NaLingua.svelte";
  import Mesa from "./Mesa.svelte";
  import Fim from "./Fim.svelte";
  import Icone from "../Icone.svelte";
  import { onDestroy, onMount } from "svelte";
  import Exercicio from "./Exercicio.svelte";
  import { ouvirFala } from "../lingua/tocador";
  import { blocosDe, juntarBlocos } from "../lingua/apoio.svelte";
  import { dialogos, embaralhar, type Dialogo } from "./conteudo";
  import { eventos, registrar, guardarGravacao } from "./armazem";
  import { esperar, parar } from "./audio";
  import { GRAVACAO_NAO_GUARDADA, MICROFONE_FECHADO, microfone, temGravador, tocarGravacao, type Gravacao } from "../voz";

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
  onDestroy(() => { pararTudo(); mic.soltar(); });
  const tocarFala = (k: number) => ouvirFala(d!.falas[k].a, d!.falas[k].t);
  function abrir(x: Dialogo) { d = x; etapa = "ouvir"; tocando = -1; comPt = false; }

  // ------------------------------------------------ ouvir
  // cada tocada tem a sua vez: a que ficou para trás para sozinha, mesmo no meio de uma espera
  let vezSom = 0;
  async function ouvirTudo(desde = 0) {
    if (!d) return;
    const minhaVez = ++vezSom;
    for (let k = desde; k < d.falas.length; k++) {
      tocando = k;
      await tocarFala(k);
      if (minhaVez !== vezSom) return;
      await esperar(250);
      if (minhaVez !== vezSom) return;
    }
    tocando = -1;
  }
  function pararTudo() { vezSom++; parar(); mic.soltar(); rec = null; tocando = -1; }

  // ------------------------------------------------ montar
  let pilha = $state<{ k: number; usado: boolean }[]>([]);
  let ordem = $state<number[]>([]);
  let montou = $state<boolean | null>(null);
  /** a fala que acabou de entrar fora da vez: fica marcada até sair ou dar lugar à próxima */
  let errada = $state(false);
  let erros = 0;
  function comecarMontar() {
    pararTudo();
    etapa = "montar";
    pilha = embaralhar(d!.falas.map((_, k) => ({ k, usado: false })));
    ordem = []; montou = null; errada = false; erros = 0;
  }
  async function pegar(p: { k: number; usado: boolean }) {
    if (p.usado || montou !== null) return;
    if (errada) desfazer();
    p.usado = true; ordem = [...ordem, p.k];
    // o erro aparece no lugar e na hora, e não só depois da conversa inteira
    errada = p.k !== ordem.length - 1;
    if (errada) { erros++; return; }
    if (ordem.length === d!.falas.length) {
      montou = erros === 0;
      await registrar({ tipo: "dialogo", item: `${d!.id}:montar`, ok: montou });
    }
  }
  function desfazer() {
    if (montou !== null || !ordem.length) return;
    const k = ordem.at(-1)!; ordem = ordem.slice(0, -1);
    const p = pilha.find((x) => x.k === k); if (p) p.usado = false;
    errada = false;
  }

  // ------------------------------------------------ papel
  let papel = $state<"A" | "B">("B");
  let vez = $state(0);
  let mostrarEn = $state(false);
  let pista = $state(false);
  const mic = microfone();
  let avisoVoz = $state("");
  let rec = $state<Gravacao | null>(null);
  let minha = $state<Blob | null>(null);
  let notas = $state<boolean[]>([]);
  function comecarPapel(p: "A" | "B") {
    pararTudo();
    etapa = "papel"; papel = p; vez = 0; notas = []; mostrarEn = false; pista = false; minha = null; avisoVoz = "";
    void avancar();
  }
  /** toca as falas da outra pessoa até chegar a sua vez */
  async function avancar() {
    if (!d) return;
    const minhaVez = ++vezSom;
    while (vez < d.falas.length && d.falas[vez].q !== papel) {
      tocando = vez;
      await tocarFala(vez);
      if (minhaVez !== vezSom) return;
      await esperar(200);
      if (minhaVez !== vezSom) return;
      vez++;
    }
    tocando = -1;
    if (vez >= d.falas.length) await terminar();
  }
  async function alternarGravacao() {
    if (rec) {
      const g = rec; rec = null;
      minha = await g.parar();
      await guardarGravacao({ chave: `dialogo:${d!.id}:${vez}`, tipo: "dialogo", blob: minha }).catch(() => { avisoVoz = GRAVACAO_NAO_GUARDADA; });
    } else {
      parar(); avisoVoz = "";
      try { rec = await mic.gravar(); } catch { avisoVoz = MICROFONE_FECHADO; }
    }
  }
  async function ouvirModelo() { await tocarFala(vez); }
  async function compararComModelo() { if (minha) { await tocarGravacao(minha); await esperar(300); } await ouvirModelo(); }
  async function avaliar(ok: boolean) {
    notas = [...notas, ok];
    mostrarEn = false; pista = false; minha = null; avisoVoz = "";
    vez++;
    await avancar();
  }
  async function terminar() {
    const certos = notas.filter(Boolean).length;
    await registrar({ tipo: "dialogo", item: d!.id, ok: notas.length > 0 && certos / notas.length >= 0.8, detalhe: { papel, certos, total: notas.length } });
    if (notas.length && certos / notas.length >= 0.8) feitos = new Set([...feitos, d!.id]);
  }
  const minhas = $derived(d ? d.falas.filter((f) => f.q === papel).length : 0);
  const saiuTudo = $derived(notas.filter(Boolean).length / (notas.length || 1) >= 0.8);
  /** as duas primeiras palavras da fala: o empurrão antes de ver a frase inteira */
  const comeco = (t: string) => `${juntarBlocos(blocosDe(t).slice(0, 2))}…`;
  const fimDoPapel = $derived(etapa === "papel" && d && vez >= d.falas.length);
</script>

<Exercicio teclas titulo={d ? d.titulo : "Diálogos"} onvoltar={d && !id ? () => { pararTudo(); d = null; } : onvoltar} voltar={d && !id ? "Diálogos" : "Praticar"}
  dica="Três etapas: ouvir a conversa, montar as falas na ordem e fazer um dos papéis em voz alta. A sua resposta não recebe nota automática: compare a sua gravação com o modelo e diga se saiu.">
  {#if !d}
    <div>
      <h2 class="v-pergunta">Que conversa você quer fazer?</h2>
      <ul class="v-linhas">
        {#each lista as x (x.id)}
          <li><button onclick={() => abrir(x)}><span>{x.titulo}</span><small>{feitos.has(x.id) ? "Feito" : x.nivel}</small></button></li>
        {/each}
      </ul>
    </div>
  {:else if etapa === "papel" && fimDoPapel}
    <Fim numero="{notas.filter(Boolean).length} de {notas.length}" titulo="falas saíram" feitas={notas}>
      {#if !saiuTudo}<p>A conversa conta como feita quando 8 em cada 10 falas saem. Faça este papel mais uma vez.</p>{/if}
      {#snippet acoes()}
        {#if !saiuTudo}<button class="v-grande" onclick={() => comecarPapel(papel)}>Fazer este papel de novo</button>{/if}
        <button class={saiuTudo ? "v-grande" : "v-contorno"} onclick={() => comecarPapel(papel === "A" ? "B" : "A")}>Fazer o outro papel</button>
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
        <p class="v-rot">Sua vez, em {lingua.nome}. Fala {Math.min(minhas, notas.length + 1)} de {minhas}</p>
        {#if f}<p class="v-frase">{f.pt}</p>
          {#if mostrarEn}<p class="modelo" lang={lingua.id}><NaLingua t={f.t} /></p>{#if f.nota}<p class="v-credito">{f.nota}</p>{/if}
          {:else if pista}<p class="modelo" lang={lingua.id}><NaLingua t={comeco(f.t)} /></p>
          {:else}<button class="v-elo" onclick={() => (pista = true)}>Ver uma pista</button>{/if}{/if}
      {/snippet}
      {#snippet verso()}
        <p class="v-rot">{dele.q} está falando</p>
        <p class="v-frase" lang={lingua.id}><NaLingua t={dele.t} /></p>
      {/snippet}
      {#snippet pe()}
        {#if suaVez}
          {#if !mostrarEn}
            {#if temGravador()}
              <button class="v-grava" class:feita={!!minha && !rec} onclick={alternarGravacao} aria-label={rec ? "Parar a gravação" : "Gravar a resposta"}>{#if rec}<i class="v-parar"></i>{:else}<Icone nome="microfone" tamanho={36} />{/if}</button>
              <p class="v-grava-rotulo">{rec ? "Gravando. Toque para parar" : minha ? "Gravado" : "Gravar é opcional"}<kbd aria-hidden="true">Espaço</kbd></p>
              {#if avisoVoz}<p class="v-traducao" role="alert">{avisoVoz}</p>{/if}
            {/if}
            <button data-enter class={minha || !temGravador() ? "v-grande" : "v-contorno"} disabled={!!rec} onclick={() => { mostrarEn = true; void (minha ? compararComModelo() : ouvirModelo()); }}>{minha ? "Comparar com o modelo" : "Já disse. Ouvir o modelo"} <kbd>Enter</kbd></button>
          {:else}
            <button class="v-quieto" onclick={() => void (minha ? compararComModelo() : ouvirModelo())}>{minha ? "Ouvir a minha e o modelo" : "Ouvir o modelo de novo"}</button>
            <div class="v-par"><button class="v-contorno" onclick={() => avaliar(false)}>Não saiu</button><button class="v-grande" data-enter onclick={() => avaliar(true)}>Saiu <kbd>Enter</kbd></button></div>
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
            <button class="v-fala" class:minha={f.q === "B"} onclick={() => { pararTudo(); void tocarFala(k); }} title="Ouvir esta fala" lang={lingua.id}><NaLingua t={f.t} /></button>
            {#if comPt}<span class="v-credito">{f.pt}{#if f.nota}<br />{f.nota}{/if}</span>{/if}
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
        <h2 class="v-pergunta">{montou === null ? "Ponha a conversa em ordem" : montou ? "Na ordem certa, de primeira" : "Na ordem certa"}</h2>
        {#if montou === null}<p class="v-explica" role="status">{errada ? "Esta não vem agora. Toque em outra, e ela sai daqui." : "Toque nas falas, da primeira à última."}</p>
        {:else if !montou}<p class="v-explica">Algumas entraram fora da vez no caminho.</p>{/if}
      </div>
      {#if ordem.length}
        <ol class="conversa">
          {#each ordem as k, n (k)}{@const fora = errada && n === ordem.length - 1}<li class:meu={d.falas[k].q === "B"}>{#if fora}<button class="v-fala fora" class:minha={d.falas[k].q === "B"} onclick={desfazer} title="Tirar esta fala" lang={lingua.id}><NaLingua t={d.falas[k].t} /></button>{:else}<span class="v-fala" class:minha={d.falas[k].q === "B"} lang={lingua.id}><NaLingua t={d.falas[k].t} /></span>{/if}</li>{/each}
        </ol>
      {/if}
      {#if montou === null}
        <div class="v-ops">{#each pilha as p (p.k)}{#if !p.usado}<button lang={lingua.id} onclick={() => pegar(p)}>{d.falas[p.k].t}</button>{/if}{/each}</div>
        {#if ordem.length}<button class="v-quieto" onclick={desfazer}>Tirar a última</button>{/if}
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
  .fixo { position: sticky; bottom: 0; z-index: 2; margin: 0 calc(-1 * var(--beira)); padding: 12px var(--beira) calc(6px + env(safe-area-inset-bottom)); display: grid; gap: 2px; background: var(--papel); }
  .fazer { display: grid; gap: 4px; }
  .modelo { margin: 0; padding-top: 16px; border-top: 1px solid var(--linha); font-size: 1.375rem; line-height: 1.3; font-weight: 640; }
</style>
