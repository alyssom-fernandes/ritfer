<!--
  Falar sem modelo: responder a uma pergunta ouvida, descrever uma foto sua ou recontar uma
  história curta. Você grava e ouve; se quiser, escreve o que disse e o app marca os erros
  típicos (regras locais) ou pede uma versão corrigida à IA. A foto e as gravações ficam só
  neste aparelho.
  Copyright (C) 2026 Alyssom Fernandes
  Licença: GNU AGPL-3.0-or-later
-->
<script lang="ts">
  import Mesa from "./Mesa.svelte";
  import Icone from "../Icone.svelte";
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

<Exercicio titulo={modo === "pergunta" ? "Responder" : modo === "foto" ? "Descrever uma foto" : modo === "recontar" ? "Recontar" : "Falar sem modelo"}
  onvoltar={modo && !id ? () => { modo = null; limpar(); } : onvoltar} voltar={modo && !id ? "Temas" : "Praticar"}
  dica="Fale em voz alta sem ler. Gravar é opcional: ouvir a própria voz mostra onde travou. Escrever o que disse ajuda a achar os erros que se repetem.">
  {#if !modo}
    <div>
      <h2 class="v-pergunta">Sobre o que você quer falar?</h2>
      <ul class="v-linhas">
        <li><button onclick={() => abrirPergunta()}><span>Responder a uma pergunta<em>Ouça e responda com duas ou três frases</em></span></button></li>
        <li><button onclick={() => { modo = "foto"; limpar(); }}><span>Descrever uma foto sua<em>Escolha uma foto do aparelho e diga o que tem nela</em></span></button></li>
        <li><button onclick={() => abrirRecontar()}><span>Recontar uma história<em>Leia um texto curto e conte com as suas palavras</em></span></button></li>
      </ul>
    </div>
  {:else if modo === "recontar" && fase === "ler" && texto}
    <h2 class="v-pergunta" lang="en">{texto.titulo}</h2>
    <p class="corpo" lang="en">{texto.texto_en}</p>
    <button class="v-grande" onclick={() => (fase = "falar")}>Li. Agora vou contar</button>
  {:else}
    {@const pronto = modo !== "foto" || !!foto}
    <Mesa>
      {#snippet frente()}
        {#if modo === "pergunta" && p}
          <p class="v-frase" lang="en">{p.en}</p>
          {#if mostrarAjuda}<p class="v-traducao">Um começo: <b lang="en">{p.ajuda}</b></p>{/if}
          <div class="ajudas">
            <button class="v-elo" onclick={() => ouvir(audio.fala(p!.id), p!.en)}>Ouvir</button>
            <button class="v-elo" onclick={() => falarPortugues(p!.pt)}>Em português</button>
            <button class="v-elo" onclick={() => (mostrarAjuda = !mostrarAjuda)} aria-expanded={mostrarAjuda}>Um começo</button>
          </div>
        {:else if modo === "foto"}
          {#if foto}<img class="foto" src={foto} alt="A foto escolhida" />
          {:else}<p class="v-frase">O que está acontecendo na foto?</p>{/if}
          <p class="v-traducao">Diga o que tem nela, quem está e o que veio antes e depois.</p>
        {:else if texto}
          <p class="v-frase">Conte a história sem olhar</p>
          <p class="v-traducao">Toque nas palavras que você usou.</p>
          <div class="v-palavras usei" role="group" aria-label="Palavras que você usou" lang="en">
            {#each chavesTexto as c (c)}<button class="v-palavra" aria-pressed={usadas.has(c)} onclick={() => { const s = new Set(usadas); if (s.has(c)) s.delete(c); else s.add(c); usadas = s; }}>{c}</button>{/each}
          </div>
        {/if}
      {/snippet}
      {#snippet pe()}
        {#if !pronto}
          <label class="v-grande v-arquivo"><Icone nome="imagem" tamanho={22} />Escolher uma foto<input type="file" accept="image/*" onchange={escolherFoto} /></label>
          <p class="v-grava-rotulo">A foto não sai do aparelho</p>
        {:else}
          {#if temGravador()}
            <button class="v-grava" class:feita={!!minha && !rec} onclick={alternarGravacao} aria-label={rec ? "Parar a gravação" : minha ? "Gravar de novo" : "Gravar a resposta"}>{#if rec}<i class="v-parar"></i>{:else}<Icone nome="microfone" tamanho={36} />{/if}</button>
            <p class="v-grava-rotulo">{rec ? "Gravando. Toque para parar" : minha ? "Gravado. Toque para gravar de novo" : "Gravar é opcional"}</p>
          {/if}
          {#if minha && !rec}<button class="v-contorno" onclick={() => tocarGravacao(minha!)}><Icone nome="tocar" tamanho={18} />Ouvir a minha gravação</button>{/if}
          <div class="v-par"><button class="v-contorno" onclick={() => concluir(false)}>Travei</button><button class={(minha && !rec) || !temGravador() ? "v-grande" : "v-contorno"} onclick={() => concluir(modo === "recontar" ? usadas.size >= Math.ceil(chavesTexto.length / 2) : true)}>{modo === "recontar" ? "Contei tudo" : "Consegui"}</button></div>
        {/if}
      {/snippet}
      {#snippet depois()}
        {#if pronto}
          {#if modo === "foto"}<label class="v-quieto v-arquivo">Trocar a foto<input type="file" accept="image/*" onchange={escolherFoto} /></label>{/if}
          {#if modo === "recontar"}<button class="v-quieto" onclick={() => (fase = "ler")}>Ver o texto de novo</button>{/if}
          <Entendeu audio={minha} onusar={(t) => { escrito = t; marcas = null; corrigido = ""; escrever = true; }} />
          <div class="v-secoes">
            <details bind:open={escrever}>
              <summary><span>Escrever o que eu disse<em>Para achar os erros que se repetem</em></span></summary>
              <div class="escrita">
                <label class="v-campo"><span class="so-leitor">O que você disse</span><textarea bind:value={escrito} lang="en" rows="4" spellcheck="false"></textarea></label>
                <button class="v-contorno" onclick={revisarEscrito} disabled={!escrito.trim()}>Marcar erros comuns</button>
                {#if temChaveIa()}<button class="v-quieto" onclick={corrigirIa} disabled={!escrito.trim() || pensando} aria-busy={pensando}>{pensando ? "Corrigindo…" : "Corrigir com IA"}</button>{/if}
                {#if marcas}
                  {#if marcas.length}
                    <ul class="marcas">{#each marcas as m (m.inicio)}<li><p lang="en"><s>{m.trecho}</s> <b>{m.sugestao}</b></p><p class="v-traducao">{m.explica}</p></li>{/each}</ul>
                  {:else}<p class="v-traducao">Nenhum dos erros comuns que o app conhece. Outros podem passar.</p>{/if}
                {/if}
                {#if corrigido}<div class="v-ia"><p class="v-rot">Sugestão da IA, que pode errar</p><p class="pre">{corrigido}</p></div>{/if}
                {#if erroIa}<p class="v-traducao" role="alert">{erroIa}</p>{/if}
              </div>
            </details>
          </div>
          <QuisDizer fonte="fala" />
        {/if}
      {/snippet}
    </Mesa>
  {/if}
</Exercicio>

<style>
  .ajudas { display: flex; flex-wrap: wrap; gap: 4px 20px; }
  .corpo { margin: 0; font-size: 20px; line-height: 1.65; white-space: pre-line; }
  .foto { width: 100%; max-height: 300px; object-fit: contain; border-radius: 10px; }
  .usei [aria-pressed="true"] { background: var(--marca); color: var(--marca-tinta); }
  .v-secoes { border-top: 1px solid var(--linha); }
  .escrita { display: grid; gap: 10px; padding: 4px 0 18px; }
  .marcas { list-style: none; margin: 0; padding: 0; }
  .marcas li { padding: 12px 0; border-top: 1px solid var(--linha); }
  .marcas p { margin: 0; font-size: 17px; }
  .marcas p + p { margin-top: 4px; font-size: 15.5px; }
  s { color: var(--grafite); }
  b { color: var(--tinta); font-weight: 680; }
  .pre { white-space: pre-wrap; }
</style>
