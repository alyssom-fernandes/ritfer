<!--
  Diálogos curtos do dia a dia, desmontados: ouvir a conversa inteira (com o português ao
  lado, se quiser), montar as falas na ordem e depois fazer um dos papéis: a outra pessoa fala,
  você vê o que dizer em português, responde em voz alta (pode gravar) e ouve o modelo.
  Conteúdo próprio (CC0); áudio do Kokoro-82M.
  Copyright (C) 2026 Alyssom Fernandes
  Licença: GNU AGPL-3.0-or-later
-->
<script lang="ts">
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
    <ul class="lista">
      {#each lista as x (x.id)}
        <li><button class="item" onclick={() => abrir(x)}><strong>{x.titulo}</strong><span>{x.objetivo} · {x.nivel}{feitos.has(x.id) ? " · feito ✓" : ""}</span></button></li>
      {/each}
    </ul>
  {:else}
    <p class="objetivo">{d.objetivo}</p>
    <div class="etapas" role="tablist" aria-label="Etapa">
      <button role="tab" aria-selected={etapa === "ouvir"} onclick={() => { pararTudo(); etapa = "ouvir"; }}>1. Ouvir</button>
      <button role="tab" aria-selected={etapa === "montar"} onclick={comecarMontar}>2. Montar</button>
      <button role="tab" aria-selected={etapa === "papel"} onclick={() => comecarPapel(papel)}>3. Fazer um papel</button>
    </div>

    {#if etapa === "ouvir"}
      <section class="bloco">
        <div class="acoes">
          {#if tocando >= 0}<button class="botao" onclick={pararTudo}>Parar</button>{:else}<button class="botao principal" onclick={() => ouvirTudo()}>Ouvir a conversa</button>{/if}
          <label class="troca"><input type="checkbox" bind:checked={comPt} /> Mostrar o português</label>
        </div>
        <ol class="falas">
          {#each d.falas as f, k (k)}
            <li class:agora={tocando === k}>
              <button class="fala" onclick={() => { pararTudo(); void tocar(audio.dialogo(d!.id, k)); }} title="Ouvir esta fala">
                <span class="quem">{f.q}</span><span class="en" lang="en">{f.en}</span>
                {#if comPt}<span class="ptf">{f.pt}</span>{/if}
              </button>
            </li>
          {/each}
        </ol>
        <button class="botao" onclick={comecarMontar}>Próxima etapa: montar</button>
      </section>
    {:else if etapa === "montar"}
      <section class="bloco">
        <p>Toque nas falas na ordem da conversa.</p>
        <ol class="falas montadas">
          {#each ordem as k, n (k)}<li class:certa={montou !== null && k === n} class:errada={montou !== null && k !== n}><span class="quem">{d.falas[k].q}</span> <span lang="en">{d.falas[k].en}</span></li>{/each}
        </ol>
        <div class="pilha">
          {#each pilha as p (p.k)}{#if !p.usado}<button class="botao fala-b" lang="en" onclick={() => pegar(p)}>{d.falas[p.k].en}</button>{/if}{/each}
        </div>
        {#if montou === null}
          <button class="botao" onclick={desfazer} disabled={!ordem.length}>Desfazer a última</button>
        {:else}
          <p class="veredito" class:ok={montou}>{montou ? "Na ordem certa." : "A ordem certa está na etapa Ouvir."}</p>
          <div class="acoes"><button class="botao" onclick={comecarMontar}>Montar de novo</button><button class="botao principal" onclick={() => comecarPapel("B")}>Próxima etapa: fazer um papel</button></div>
        {/if}
      </section>
    {:else}
      <section class="bloco">
        <div class="acoes">
          <span>Você é:</span>
          {#each ["A", "B"] as p (p)}<button class="botao" class:principal={papel === p} onclick={() => comecarPapel(p as "A" | "B")}>{p}</button>{/each}
        </div>
        {#if fimDoPapel}
          <h2>{notas.filter(Boolean).length} de {notas.length} falas saíram</h2>
          <div class="acoes"><button class="botao principal" onclick={() => comecarPapel(papel === "A" ? "B" : "A")}>Fazer o outro papel</button><button class="botao" onclick={() => (d = null)}>Outro diálogo</button></div>
        {:else if tocando >= 0}
          <p class="ouvindo" aria-live="polite"><span class="quem">{d.falas[tocando].q}</span> <span lang="en">{d.falas[tocando].en}</span></p>
        {:else if d.falas[vez]}
          <div class="sua-vez" aria-live="polite">
            <p class="rotulo">Sua vez. Diga em inglês:</p>
            <p class="ptv">{d.falas[vez].pt}</p>
            {#if mostrarEn}<p class="en" lang="en">{d.falas[vez].en}</p>{/if}
            <div class="acoes">
              {#if temGravador()}<button class="botao" class:gravando={!!rec} onclick={alternarGravacao}>{rec ? "Parar a gravação" : "Gravar a resposta"}</button>{/if}
              <button class="botao" onclick={() => { mostrarEn = true; void (minha ? compararComModelo() : ouvirModelo()); }}>{minha ? "Ouvir a minha e o modelo" : "Ouvir o modelo"}</button>
            </div>
            {#if mostrarEn}
              <div class="acoes"><button class="botao principal" onclick={() => avaliar(true)}>Saiu</button><button class="botao" onclick={() => avaliar(false)}>Não saiu</button></div>
            {/if}
          </div>
        {/if}
      </section>
    {/if}
  {/if}
</Exercicio>

<style>
  .lista { list-style: none; padding: 0; margin: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 260px), 1fr)); gap: var(--e2); }
  .item { width: 100%; text-align: left; font: inherit; color: var(--tinta); background: var(--superficie); border: 0; border-radius: var(--r-controle); box-shadow: var(--sombra-palco); padding: var(--e3) var(--e4); cursor: pointer; display: grid; gap: 2px; }
  .item span { color: var(--grafite); font-size: var(--t-1); }
  .item:hover { background: var(--superficie-2); }
  .objetivo { color: var(--grafite); margin: 0; }
  .etapas { display: flex; gap: 4px; flex-wrap: wrap; }
  .etapas button { font: inherit; font-weight: 620; border: 0; border-radius: 999px; padding: 6px 14px; background: none; color: var(--grafite); cursor: pointer; box-shadow: inset 0 0 0 1px var(--linha-forte); }
  .etapas button[aria-selected="true"] { background: var(--marca); color: var(--marca-tinta); box-shadow: none; }
  .acoes { display: flex; gap: var(--e2); flex-wrap: wrap; align-items: center; }
  .troca { display: inline-flex; gap: 6px; align-items: center; color: var(--grafite); }
  .falas { list-style: none; padding: 0; margin: 0; display: grid; gap: 4px; }
  .fala { width: 100%; text-align: left; font: inherit; color: var(--tinta); border: 0; background: none; padding: 8px 10px; border-radius: var(--r-controle); cursor: pointer; display: grid; grid-template-columns: 1.6em 1fr; gap: 2px 8px; }
  .fala:hover { background: var(--ritmo-suave); }
  .agora .fala { background: var(--marca-suave); }
  .quem { font-weight: 700; color: var(--grafite); }
  .en { font-size: var(--t1); }
  .ptf { grid-column: 2; color: var(--grafite); font-size: var(--t-1); }
  .montadas li { padding: 6px 10px; border-radius: var(--r-controle); background: var(--papel); }
  .montadas li.certa { box-shadow: inset 3px 0 0 var(--nota-3); }
  .montadas li.errada { box-shadow: inset 3px 0 0 var(--nota-1); }
  .pilha { display: grid; gap: 6px; }
  .fala-b { justify-content: flex-start; text-align: left; }
  .veredito { font-weight: 650; color: var(--nota-1-texto) !important; font-size: var(--t0) !important; }
  .veredito.ok { color: var(--nota-3-texto) !important; }
  .ouvindo { font-size: var(--t1) !important; color: var(--tinta) !important; }
  .sua-vez { display: grid; gap: var(--e2); }
  .rotulo { color: var(--grafite); font-weight: 600; margin: 0; }
  .ptv { font-size: var(--t2); margin: 0; }
  .gravando { box-shadow: inset 0 0 0 2px var(--nota-1); }
</style>
