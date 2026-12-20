<!--
  Falar sem modelo: responder a uma pergunta ouvida, descrever uma foto sua ou recontar uma
  história curta. Você grava e ouve; se quiser, escreve o que disse e o app marca os erros
  típicos (regras locais) ou pede uma versão corrigida à IA. A foto e as gravações ficam só
  neste aparelho.
  Copyright (C) 2026 Alyssom Fernandes
  Licença: GNU AGPL-3.0-or-later
-->
<script lang="ts">
  import { onDestroy, onMount, untrack } from "svelte";
  import Exercicio from "./Exercicio.svelte";
  import { audio, embaralhar, perguntas, type Pergunta } from "./conteudo";
  import { eventos, guardarGravacao, registrar, somarTempo } from "./armazem";
  import QuisDizer from "./QuisDizer.svelte";
  import Entendeu from "./Entendeu.svelte";
  import { ouvir, falarPortugues } from "./audio";
  import { revisar, type Achado } from "./regras";
  import { gravar, temGravador, tocarGravacao, type Gravacao } from "../voz";
  import { respostaIa, temChaveIa } from "../idioma/ia";
  import { textos, type Texto } from "../idioma/pacote";

  let { id, onvoltar }: { id?: string; onvoltar: () => void } = $props();

  type Modo = "pergunta" | "foto" | "recontar";
  // o id pode ser uma pergunta ou "recontar:<texto>" (o botão Recontar este texto, no leitor)
  const recontarId = untrack(() => id?.startsWith("recontar:") ? id.slice(9) : null);
  let modo = $state<Modo | null>(untrack(() => id) ? (recontarId ? "recontar" : "pergunta") : null);
  let lista = $state<Pergunta[]>([]);
  let feitas = new Set<string>();
  let p = $state<Pergunta | null>(null);
  let texto = $state<Texto | null>(null);
  let foto = $state<string | null>(null);
  let rec = $state<Gravacao | null>(null);
  let inicio = 0;
  let minha = $state<Blob | null>(null);
  let escrito = $state("");
  let marcas = $state<Achado[] | null>(null);
  let corrigido = $state("");
  let pensando = $state(false);
  let erroIa = $state("");
  let mostrarAjuda = $state(false);
  let usadas = $state(new Set<string>());
  let fase = $state<"ler" | "falar">("ler");
  let escrever = $state(false);

  onMount(async () => {
    lista = await perguntas();
    feitas = new Set((await eventos({ tipo: "fala" })).map((e) => e.item));
    if (recontarId) void abrirRecontar(recontarId);
    else if (id) { const x = lista.find((y) => y.id === id); if (x) abrirPergunta(x); }
  });
  onDestroy(() => { if (foto) URL.revokeObjectURL(foto); });

  function limpar() { minha = null; escrito = ""; marcas = null; corrigido = ""; erroIa = ""; mostrarAjuda = false; }
  function abrirPergunta(x?: Pergunta) {
    modo = "pergunta"; limpar();
    p = x ?? [...embaralhar(lista.filter((y) => !feitas.has(y.id))), ...embaralhar(lista)][0];
    if (p) void ouvir(audio.fala(p.id), p.en);
  }
  async function abrirRecontar(idTexto?: string) {
    modo = "recontar"; limpar(); fase = "ler"; usadas = new Set();
    const todos = await textos();
    const pedido = idTexto ? todos.find((t) => t.id === idTexto) : undefined;
    if (pedido) { texto = pedido; return; }
    const ts = todos.filter((t) => t.fonte === "Ritfer" && (t.nivel === "A1" || t.nivel === "A2") && t.num_palavras <= 120);
    texto = embaralhar(ts)[0] ?? null;
  }
  function escolherFoto(e: Event) {
    const f = (e.target as HTMLInputElement).files?.[0];
    if (!f) return;
    if (foto) URL.revokeObjectURL(foto);
    foto = URL.createObjectURL(f);
    limpar();
  }
  async function alternarGravacao() {
    if (rec) {
      minha = await rec.parar(); rec = null;
      await somarTempo("fala", Date.now() - inicio);
      const chave = modo === "pergunta" ? `fala:${p?.id}` : modo === "recontar" ? `recontar:${texto?.id}` : "foto";
      await guardarGravacao({ chave, tipo: "fala", blob: minha }).catch(() => {});
    } else { rec = await gravar(); inicio = Date.now(); }
  }
  async function concluir(ok: boolean) {
    const item = modo === "pergunta" ? p!.id : modo === "recontar" ? `recontar:${texto!.id}` : "foto";
    await registrar({ tipo: "fala", item, ok, novo: !feitas.has(item), detalhe: { modo } });
    feitas.add(item);
    if (modo === "pergunta") abrirPergunta(); else if (modo === "recontar") void abrirRecontar(); else limpar();
  }
  function revisarEscrito() { marcas = revisar(escrito); }
  async function corrigirIa() {
    pensando = true; erroIa = "";
    try {
      corrigido = await respostaIa(
        "You correct English written by a Brazilian learner. Reply in this exact format: first line, the corrected text only. Then a blank line. Then up to 3 short bullet points in Brazilian Portuguese explaining the main corrections. Keep the learner's meaning and level; change only what is wrong or very unnatural.",
        escrito,
      );
    } catch (e) { erroIa = (e as Error).message; }
    pensando = false;
  }
  const chavesTexto = $derived(texto ? texto.palavras_chave.map((k) => k.en).slice(0, 8) : []);
</script>

<Exercicio titulo={modo === "pergunta" ? "Responder a uma pergunta" : modo === "foto" ? "Descrever uma foto" : modo === "recontar" ? "Recontar uma história" : "Falar sem modelo"}
  onvoltar={modo && !id ? () => { modo = null; limpar(); } : onvoltar} voltar={modo && !id ? "Falar sem modelo" : "Praticar"}
  dica="Fale em voz alta sem ler. Gravar é opcional: ouvir a própria voz mostra onde travou. Escrever o que disse ajuda a achar os erros que se repetem.">
  {#if !modo}
    <div class="modos">
      <button class="modo" onclick={() => abrirPergunta()}><strong>Responder a uma pergunta</strong><span>Ouça a pergunta e responda com duas ou três frases.</span></button>
      <button class="modo" onclick={() => { modo = "foto"; limpar(); }}><strong>Descrever uma foto sua</strong><span>Escolha uma foto do aparelho e descreva o que tem nela.</span></button>
      <button class="modo" onclick={() => abrirRecontar()}><strong>Recontar uma história</strong><span>Leia um texto curto e conte de novo com as suas palavras.</span></button>
    </div>
  {:else}
    <section class="bloco cartao-ex">
      {#if modo === "pergunta" && p}
        <p class="nivel">{p.nivel}</p>
        <p class="pergunta" lang="en">{p.en}</p>
        <div class="acoes">
          <button class="botao" onclick={() => ouvir(audio.fala(p!.id), p!.en)}>Ouvir a pergunta</button>
          <button class="botao" onclick={() => falarPortugues(p!.pt)}>Em português</button>
          <button class="botao" onclick={() => (mostrarAjuda = !mostrarAjuda)} aria-expanded={mostrarAjuda}>Um começo</button>
        </div>
        {#if mostrarAjuda}<p class="ajuda" lang="en">{p.ajuda}</p>{/if}
      {:else if modo === "foto"}
        <label class="botao arquivo">Escolher uma foto<input type="file" accept="image/*" onchange={escolherFoto} /></label>
        {#if foto}<img class="foto" src={foto} alt="A foto escolhida" />{/if}
        <p class="ajuda">Diga: o que tem na foto, onde foi, quem está, o que aconteceu antes e depois.</p>
      {:else if modo === "recontar" && texto}
        {#if fase === "ler"}
          <h2 class="tit" lang="en">{texto.titulo}</h2>
          <p class="corpo" lang="en">{texto.texto_en}</p>
          <button class="botao principal" onclick={() => (fase = "falar")}>Li. Esconder o texto e recontar</button>
        {:else}
          <p class="ajuda">Conte a história de novo, em voz alta, sem olhar. Depois marque as palavras-chave que você usou.</p>
          <div class="chaves" role="group" aria-label="Palavras-chave que você usou">
            {#each chavesTexto as c (c)}
              <label class="chave"><input type="checkbox" checked={usadas.has(c)} onchange={() => { const s = new Set(usadas); if (s.has(c)) s.delete(c); else s.add(c); usadas = s; }} /> <span lang="en">{c}</span></label>
            {/each}
          </div>
          <button class="botao" onclick={() => (fase = "ler")}>Ver o texto de novo</button>
        {/if}
      {/if}

      {#if modo !== "recontar" || fase === "falar"}
        <div class="acoes">
          {#if temGravador()}<button class="botao" class:gravando={!!rec} onclick={alternarGravacao}>{rec ? "Parar a gravação" : "Gravar a resposta"}</button>{/if}
          {#if minha}<button class="botao" onclick={() => tocarGravacao(minha!)}>Ouvir a minha gravação</button>{/if}
        </div>
        <Entendeu audio={minha} onusar={(t) => { escrito = t; marcas = null; corrigido = ""; escrever = true; }} />
        <QuisDizer fonte="fala" />
        <details class="escrever" bind:open={escrever}>
          <summary>Escrever o que eu disse (opcional)</summary>
          <textarea bind:value={escrito} lang="en" rows="4" spellcheck="false" aria-label="O que você disse"></textarea>
          <div class="acoes">
            <button class="botao" onclick={revisarEscrito} disabled={!escrito.trim()}>Marcar erros comuns</button>
            {#if temChaveIa()}<button class="botao" onclick={corrigirIa} disabled={!escrito.trim() || pensando} aria-busy={pensando}>{pensando ? "Corrigindo…" : "Corrigir com IA"}</button>{/if}
          </div>
          {#if marcas}
            {#if marcas.length}
              <ul class="marcas">{#each marcas as m (m.inicio)}<li><strong lang="en">{m.trecho}</strong> → <span lang="en">{m.sugestao}</span>. {m.explica}</li>{/each}</ul>
            {:else}<p class="ajuda">Nenhum dos erros comuns que o app conhece. Outros erros podem passar.</p>{/if}
          {/if}
          {#if corrigido}<div class="ia"><p class="rotulo">Sugestão da IA (pode errar)</p><p class="pre">{corrigido}</p></div>{/if}
          {#if erroIa}<p class="ajuda" role="alert">{erroIa}</p>{/if}
        </details>
        <div class="acoes fim">
          <button class="botao principal" onclick={() => concluir(modo === "recontar" ? usadas.size >= Math.ceil(chavesTexto.length / 2) : true)}>{modo === "recontar" ? "Concluir" : "Consegui responder"}</button>
          <button class="botao" onclick={() => concluir(false)}>Travei: próxima</button>
        </div>
      {/if}
    </section>
  {/if}
</Exercicio>

<style>
  .modos { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 260px), 1fr)); gap: var(--e2); }
  .modo { font: inherit; text-align: left; border: 0; border-radius: var(--r-controle); background: var(--superficie); box-shadow: var(--sombra-palco); padding: var(--e3) var(--e4); color: var(--tinta); cursor: pointer; display: grid; gap: 2px; }
  .modo span { color: var(--grafite); font-size: var(--t-1); }
  .modo:hover { background: var(--superficie-2); }
  .cartao-ex { gap: var(--e3); }
  .nivel { color: var(--grafite); font-weight: 600; }
  .pergunta { font-size: var(--t3); margin: 0; line-height: 1.25; }
  .acoes { display: flex; gap: var(--e2); flex-wrap: wrap; }
  .ajuda { color: var(--grafite) !important; font-size: var(--t0) !important; }
  .arquivo { position: relative; justify-self: start; }
  .arquivo input { position: absolute; inset: 0; opacity: 0; cursor: pointer; }
  .foto { max-width: 100%; max-height: 360px; border-radius: var(--r-controle); justify-self: start; }
  .tit { font-size: var(--t2); margin: 0; }
  .corpo { font-size: var(--t1); line-height: 1.6; white-space: pre-line; color: var(--tinta) !important; max-width: 70ch; }
  .chaves { display: flex; flex-wrap: wrap; gap: var(--e2); }
  .chave { display: inline-flex; gap: 6px; align-items: center; padding: 6px 10px; border-radius: 999px; box-shadow: inset 0 0 0 1px var(--linha-forte); }
  .gravando { box-shadow: inset 0 0 0 2px var(--nota-1); }
  .escrever { display: grid; gap: var(--e2); }
  .escrever summary { cursor: pointer; color: var(--grafite); font-weight: 600; }
  .escrever[open] { display: grid; gap: var(--e2); }
  textarea { font: inherit; font-size: var(--t1); padding: 10px 14px; border-radius: var(--r-controle); border: 1px solid var(--linha-forte); background: var(--papel); color: var(--tinta); width: 100%; box-sizing: border-box; margin-top: var(--e2); }
  .marcas { margin: 0; padding-left: 1.2em; display: grid; gap: 4px; }
  .ia { border-left: 3px solid var(--marca); padding: var(--e2) var(--e3); background: var(--papel); }
  .ia p { margin: 0; }
  .rotulo { color: var(--grafite); font-size: var(--t-1); font-weight: 600; }
  .pre { white-space: pre-wrap; }
  .fim { margin-top: var(--e2); }
</style>
