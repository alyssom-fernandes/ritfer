<!--
  Falar sem modelo: responder a uma pergunta ouvida, descrever uma foto sua ou recontar uma
  história curta. Você grava e ouve; se quiser, escreve o que disse e o app marca os erros
  típicos (regras locais) ou pede uma versão corrigida à IA. A foto e as gravações ficam só
  neste aparelho.
  Copyright (C) 2026 Alyssom Fernandes
  Licença: GNU AGPL-3.0-or-later
-->
<script lang="ts">
  import { lingua } from "../lingua/atual.svelte";
  import NaLingua from "../lingua/NaLingua.svelte";
  import { ouvirFala } from "../lingua/tocador";
  import Mesa from "./Mesa.svelte";
  import Fim from "./Fim.svelte";
  import AvisoRascunho from "../AvisoRascunho.svelte";
  import { rascunho } from "../rascunho";
  import Icone from "../Icone.svelte";
  import { onDestroy, onMount, tick, untrack } from "svelte";
  import Exercicio from "./Exercicio.svelte";
  import { nivelGuardado } from "./nivel";
  import { corridoDe } from "./leitura";
  import { embaralhar, perguntas, type Pergunta } from "./conteudo";
  import { eventos, guardarGravacao, registrar, somarTempo } from "./armazem";
  import QuisDizer from "./QuisDizer.svelte";
  import Entendeu from "./Entendeu.svelte";
  import { ouvir, falarPortugues, parar } from "./audio";
  import { revisar, type Achado } from "./regras";
  import { GRAVACAO_NAO_GUARDADA, MICROFONE_FECHADO, microfone, temGravador, tocarGravacao, type Gravacao } from "../voz";
  import { EM_INGLES, respostaIa, temChaveIa } from "../idioma/ia";
  import type { IdLingua } from "../lingua/linguas";
  import { textos, type Texto } from "../idioma/pacote";

  let { id, onvoltar }: { id?: string; onvoltar: () => void } = $props();

  type Modo = "pergunta" | "foto" | "recontar";
  /** para quem travou diante da foto */
  const COMECOS: Record<IdLingua, string[]> = {
    en: ["In this photo, I can see…", "There is… / There are…", "I think they are…"],
    es: ["En esta foto veo…", "Hay…", "Creo que están…"],
    fr: ["Sur cette photo, je vois…", "Il y a…", "Je pense qu’ils sont…"],
    de: ["Auf diesem Foto sehe ich…", "Es gibt…", "Ich glaube, sie sind…"],
    ja: ["この写真には…があります。", "…がいます。", "…と思います。"],
  };
  // o id pode ser uma pergunta ou "recontar:<texto>" (o botão Recontar este texto, no leitor)
  const recontarId = untrack(() => id?.startsWith("recontar:") ? id.slice(9) : null);
  let modo = $state<Modo | null>(untrack(() => id) ? (recontarId ? "recontar" : "pergunta") : null);
  let lista = $state<Pergunta[]>([]);
  let feitas = new Set<string>();
  let p = $state<Pergunta | null>(null);
  let texto = $state.raw<Texto | null>(null);
  let foto = $state<string | null>(null);
  const mic = microfone();
  let rec = $state<Gravacao | null>(null);
  let avisoVoz = $state("");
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
  /** o texto digitado volta com o mesmo item, mesmo que o app feche no meio */
  const guardado = rascunho<{ modo: Modo; item: string; escrito: string }>("falar");
  let voltou = $state(false);
  /** as cinco perguntas da rodada (uma só, quando a Trilha pediu aquela) */
  const POR_RODADA = 5;
  let notas = $state<boolean[]>([]);
  let acabou = $state(false);
  let travou = $state(false);
  let ptEscrito = $state(false);

  onMount(async () => {
    lista = await perguntas();
    // já dá para começar, com as de iniciante; o nível guardado ajusta em seguida
    doNivel = lista.filter((x) => x.nivel === "A1");
    void acharNivel();
    feitas = new Set((await eventos({ tipo: "fala" })).map((e) => e.item));
    if (recontarId) void abrirRecontar(recontarId);
    else if (id) { const x = lista.find((y) => y.id === id); if (x) abrirPergunta(x); }
  });
  onDestroy(() => { mic.soltar(); parar(); guardado.soltar(); if (foto) URL.revokeObjectURL(foto); });

  function limpar() {
    mic.soltar(); rec = null; avisoVoz = "";
    minha = null; escrito = ""; marcas = null; corrigido = ""; erroIa = ""; mostrarAjuda = false; travou = false; ptEscrito = false; voltou = false; escrever = false;
  }
  function sairDoModo() { guardado.soltar(); parar(); limpar(); modo = null; acabou = false; notas = []; }
  const itemAtual = () => (modo === "pergunta" ? p?.id : modo === "recontar" ? texto?.id : "foto") ?? "";
  /** a cada tecla, e não num efeito: trocar de item não pode apagar o que ficou escrito no outro */
  function anotar() {
    marcas = null;
    guardado.guardar(escrito.trim() ? { modo: modo!, item: itemAtual(), escrito } : null);
  }
  function trazerEscrito() {
    const r = guardado.ler();
    if (r && r.modo === modo && r.item === itemAtual()) { escrito = r.escrito; escrever = true; voltou = true; }
  }
  function descartar() { guardado.apagar(); escrito = ""; voltou = false; marcas = null; }
  /** as perguntas até o nível da pessoa; sem nível conhecido, as de iniciante */
  let doNivel: Pergunta[] = [];
  const nestaRodada = new Set<string>();
  async function acharNivel() {
    const ate = ["A1", "A2", "B1", "B2"].slice(0, (await nivelGuardado()) ?? 1);
    doNivel = lista.filter((x) => ate.includes(x.nivel));
    // poucas do nível: entram as do seguinte, que ainda são próximas
    if (doNivel.length < POR_RODADA) doNivel = [...doNivel, ...lista.filter((x) => !ate.includes(x.nivel)).sort((a, b) => a.nivel.localeCompare(b.nivel)).slice(0, POR_RODADA - doNivel.length)];
  }
  function comecarPerguntas() { nestaRodada.clear(); notas = []; acabou = false; abrirPergunta(); }
  function abrirPergunta(x?: Pergunta) {
    modo = "pergunta"; limpar();
    const r = !x && !notas.length ? guardado.ler() : null;
    const antes = p?.id;
    p = x ?? (r?.modo === "pergunta" ? lista.find((y) => y.id === r.item) : undefined)
      ?? [...embaralhar(doNivel.filter((y) => !feitas.has(y.id))), ...embaralhar(doNivel), ...lista].find((y) => y.id !== antes && !nestaRodada.has(y.id)) ?? null;
    if (p) nestaRodada.add(p.id);
    trazerEscrito();
    scrollTo(0, 0);
    if (p) void ouvirFala(p.a, p.t);
  }
  async function abrirRecontar(idTexto?: string) {
    modo = "recontar"; limpar(); fase = "ler"; usadas = new Set();
    const todos = await textos();
    const r = guardado.ler();
    const alvo = idTexto ?? (r?.modo === "recontar" ? r.item : undefined);
    const pedido = alvo ? todos.find((t) => t.id === alvo) : undefined;
    scrollTo(0, 0);
    if (pedido) { texto = pedido; trazerEscrito(); if (voltou) fase = "falar"; return; }
    const ts = todos.filter((t) => !t.fonte && (t.nivel === "A1" || t.nivel === "A2") && t.n <= (lingua.id === "ja" ? 260 : 120));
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
      const g = rec; rec = null;
      minha = await g.parar();
      await somarTempo("fala", Date.now() - inicio);
      const chave = modo === "pergunta" ? `fala:${p?.id}` : modo === "recontar" ? `recontar:${texto?.id}` : "foto";
      await guardarGravacao({ chave, tipo: "fala", blob: minha }).catch(() => { avisoVoz = GRAVACAO_NAO_GUARDADA; });
    } else {
      avisoVoz = ""; parar();
      try {
        const g = await mic.gravar();
        if (g) { rec = g; inicio = Date.now(); }
      } catch { avisoVoz = MICROFONE_FECHADO; }
    }
  }
  let gravando = false;
  async function anotarResultado(ok: boolean) {
    const item = modo === "pergunta" ? p!.id : modo === "recontar" ? `recontar:${texto!.id}` : "foto";
    await registrar({ tipo: "fala", item, ok, novo: !feitas.has(item), detalhe: { modo } });
    feitas.add(item);
    notas = [...notas, ok];
  }
  function seguir() {
    guardado.apagar();
    if (modo === "pergunta") {
      if (id || notas.length >= POR_RODADA) { mic.soltar(); parar(); acabou = true; scrollTo(0, 0); }
      else abrirPergunta();
    } else if (modo === "recontar" && !recontarId) void abrirRecontar();
    else if (modo === "recontar") { mic.soltar(); acabou = true; }
    else { limpar(); if (foto) URL.revokeObjectURL(foto); foto = null; }
  }
  async function concluir(ok: boolean) {
    if (gravando) return;
    gravando = true;
    try { await anotarResultado(ok); seguir(); } finally { gravando = false; }
  }
  /** travar conta uma vez e mostra uma saída: um jeito de responder, para tentar de novo */
  async function travei() {
    if (gravando || travou) return;
    gravando = true;
    try {
      mic.soltar(); rec = null; travou = true;
      await anotarResultado(false);
      if (modo === "pergunta") void ouvirFala(p!.am, p!.modelo);
    } finally { gravando = false; }
  }
  function tentarDeNovo() {
    parar(); travou = false; minha = null; avisoVoz = "";
    // a nova tentativa é a que vale na rodada
    notas = notas.slice(0, -1);
    if (modo === "recontar") fase = "ler";
  }
  /** o fim de um texto longo não pode deixar a vez de falar fora da vista */
  async function contar() { fase = "falar"; await tick(); scrollTo(0, 0); }
  function revisarEscrito() { marcas = revisar(escrito); }
  async function corrigirIa() {
    pensando = true; erroIa = "";
    try {
      corrigido = await respostaIa(
        `You correct ${EM_INGLES[lingua.id]} written by a Brazilian learner. Reply in this exact format: first line, the corrected text only. Then a blank line. Then up to 3 short bullet points in Brazilian Portuguese explaining the main corrections. Keep the learner's meaning and level; change only what is wrong or very unnatural.`,
        escrito,
      );
    } catch (e) { erroIa = (e as Error).message; }
    pensando = false;
  }
  const chavesTexto = $derived(texto ? texto.palavras.map((k) => k.f ?? k.t).slice(0, 8) : []);
</script>

<Exercicio teclas titulo={modo === "pergunta" ? "Responder" : modo === "foto" ? "Descrever uma foto" : modo === "recontar" ? "Recontar" : "Falar sem modelo"}
  onvoltar={modo && !id ? sairDoModo : onvoltar} voltar={modo && !id ? "Temas" : "Praticar"}
  progresso={modo === "pergunta" && !id && !acabou ? `${Math.min(POR_RODADA, notas.length + (travou ? 0 : 1))} de ${POR_RODADA}` : undefined}
  dica="Fale em voz alta sem ler. Gravar é opcional: ouvir a própria voz mostra onde travou. Escrever o que disse ajuda a achar os erros que se repetem.">
  {#if !modo}
    <div>
      <h2 class="v-pergunta">Sobre o que você quer falar?</h2>
      <ul class="v-linhas">
        <li><button onclick={comecarPerguntas}><span>Responder a perguntas<em>Cinco perguntas: ouça e responda com duas ou três frases</em></span></button></li>
        <li><button onclick={() => { modo = "foto"; notas = []; limpar(); }}><span>Descrever uma foto sua<em>Escolha uma foto do aparelho e diga o que tem nela</em></span></button></li>
        <li><button onclick={() => { notas = []; acabou = false; void abrirRecontar(); }}><span>Recontar uma história<em>Leia um texto curto e conte com as suas palavras</em></span></button></li>
      </ul>
    </div>
  {:else if acabou}
    <Fim numero="{notas.filter(Boolean).length} de {notas.length}" titulo={modo === "recontar" ? (notas.at(-1) ? "história contada" : "história por contar") : notas.length === 1 ? "resposta saiu" : "respostas saíram"} feitas={notas}>
      {#snippet acoes()}
        {#if id}<button class="v-grande" onclick={() => { acabou = false; notas = []; if (recontarId) void abrirRecontar(recontarId); else abrirPergunta(p!); }}>Fazer de novo</button>
        {:else}<button class="v-grande" onclick={comecarPerguntas}>Mais cinco perguntas</button><button class="v-quieto" onclick={sairDoModo}>Escolher outro tema</button>{/if}
      {/snippet}
    </Fim>
  {:else if modo === "recontar" && fase === "ler" && texto}
    <h2 class="v-pergunta" lang={lingua.id}><NaLingua t={texto.titulo} /></h2>
    <div class="corpo" lang={lingua.id}>{#each corridoDe(texto).split("\n\n") as x, k (k)}<p><NaLingua t={x} /></p>{/each}</div>
    <button class="v-grande" onclick={contar}>Li. Agora vou contar</button>
  {:else}
    {@const pronto = modo !== "foto" || !!foto}
    <Mesa>
      {#snippet frente()}
        {#if modo === "pergunta" && p}
          <p class="v-frase" lang={lingua.id}><NaLingua t={p.t} /></p>
          {#if ptEscrito}<p class="v-traducao em-pt">{p.pt}</p>{/if}
          {#if travou}<p class="v-traducao modelo" role="status">Um jeito de responder: <b lang={lingua.id}><NaLingua t={p.modelo} /></b></p>
          {:else if mostrarAjuda}<p class="v-traducao">Um começo: <b lang={lingua.id}><NaLingua t={p.ajuda} /></b></p>{/if}
          <div class="ajudas">
            <button class="v-elo" onclick={() => ouvirFala(p!.a, p!.t)}>Ouvir</button>
            <button class="v-elo" aria-expanded={ptEscrito} onclick={() => { ptEscrito = !ptEscrito; if (ptEscrito) void falarPortugues(p!.pt); }}>Em português</button>
            {#if !travou}<button class="v-elo" onclick={() => (mostrarAjuda = !mostrarAjuda)} aria-expanded={mostrarAjuda}>Um começo</button>
            {:else}<button class="v-elo" onclick={() => ouvirFala(p!.am, p!.modelo)}>Ouvir o modelo</button>{/if}
          </div>
        {:else if modo === "foto"}
          {#if foto}<img class="foto" src={foto} alt="A foto escolhida" />
          {:else}<p class="v-frase">O que está acontecendo na foto?</p>{/if}
          <p class="v-traducao">Diga o que tem nela, quem está e o que veio antes e depois.</p>
          {#if travou}<p class="v-traducao modelo" role="status">Três começos: {#each COMECOS[lingua.id] as x (x)}<b lang={lingua.id}><NaLingua t={x} /></b>{" "}{/each}</p>{/if}
        {:else if texto}
          <p class="v-frase">Conte a história sem olhar</p>
          <p class="v-traducao">Toque nas palavras que você usou.</p>
          <div class="v-palavras usei" role="group" aria-label="Palavras que você usou" lang={lingua.id}>
            {#each chavesTexto as c (c)}<button class="v-palavra" aria-pressed={usadas.has(c)} onclick={() => { const s = new Set(usadas); if (s.has(c)) s.delete(c); else s.add(c); usadas = s; }}>{c}</button>{/each}
          </div>
        {/if}
      {/snippet}
      {#snippet pe()}
        {#if travou}
          <button class="v-grande" onclick={tentarDeNovo}>{modo === "recontar" ? "Ler o texto e tentar de novo" : "Tentar de novo"}</button>
          <button class="v-quieto" onclick={seguir}>{modo === "foto" ? "Escolher outra foto" : modo === "recontar" ? (recontarId ? "Terminar" : "Outra história") : id ? "Terminar" : notas.length >= POR_RODADA ? "Ver o resultado" : "Próxima pergunta"}</button>
        {:else if !pronto}
          <label class="v-grande v-arquivo"><Icone nome="imagem" tamanho={22} />Escolher uma foto<input type="file" accept="image/*" onchange={escolherFoto} /></label>
          <p class="v-grava-rotulo">A foto não sai do aparelho</p>
        {:else}
          {#if temGravador()}
            <button class="v-grava" class:feita={!!minha && !rec} onclick={alternarGravacao} aria-label={rec ? "Parar a gravação" : minha ? "Gravar de novo" : "Gravar a resposta"}>{#if rec}<i class="v-parar"></i>{:else}<Icone nome="microfone" tamanho={36} />{/if}</button>
            <p class="v-grava-rotulo">{rec ? "Gravando. Toque para parar" : minha ? "Gravado. Toque para gravar de novo" : "Gravar é opcional"}<kbd aria-hidden="true">Espaço</kbd></p>
          {/if}
          {#if avisoVoz}<p class="v-traducao" role="alert">{avisoVoz}</p>{/if}
          {#if minha && !rec}<button class="v-contorno" onclick={() => tocarGravacao(minha!)}><Icone nome="tocar" tamanho={18} />Ouvir a minha gravação</button>{/if}
          <div class="v-par"><button class="v-contorno" onclick={travei}>Travei</button><button data-enter class={(minha && !rec) || !temGravador() ? "v-grande" : "v-contorno"} onclick={() => concluir(modo === "recontar" ? usadas.size >= Math.ceil(chavesTexto.length / 2) : true)}>{modo === "recontar" ? "Contei tudo" : "Consegui"} <kbd>Enter</kbd></button></div>
        {/if}
      {/snippet}
      {#snippet depois()}
        {#if pronto}
          {#if modo === "foto"}<label class="v-quieto v-arquivo">Trocar a foto<input type="file" accept="image/*" onchange={escolherFoto} /></label>{/if}
          {#if modo === "recontar"}<button class="v-quieto" onclick={() => (fase = "ler")}>Ver o texto de novo</button>{/if}
          <Entendeu audio={minha} onusar={(t) => { escrito = t; corrigido = ""; escrever = true; anotar(); }} />
          <div class="v-secoes">
            <details bind:open={escrever}>
              <summary><span>Escrever o que eu disse<em>Para achar os erros que se repetem</em></span></summary>
              <div class="escrita">
                {#if voltou}<AvisoRascunho ondescartar={descartar} />{/if}
                <label class="v-campo"><span class="so-leitor">O que você disse</span><textarea bind:value={escrito} oninput={anotar} lang={lingua.id} rows="4" spellcheck="false"></textarea></label>
                <button class="v-contorno" onclick={revisarEscrito} disabled={!escrito.trim()}>Marcar erros comuns</button>
                {#if temChaveIa()}<button class="v-quieto" onclick={corrigirIa} disabled={!escrito.trim() || pensando} aria-busy={pensando}>{pensando ? "Corrigindo…" : "Corrigir com IA"}</button>{/if}
                {#if marcas}
                  {#if marcas.length}
                    <ul class="marcas">{#each marcas as m (m.inicio)}<li><p lang={lingua.id}><s>{m.trecho}</s> <b>{m.sugestao}</b></p><p class="v-traducao">{m.explica}</p></li>{/each}</ul>
                  {:else}<p class="v-traducao">Não achei nenhum dos erros comuns que o app conhece. Ele não confere a frase inteira.</p>{/if}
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
  .corpo { margin: 0; font-size: 1.25rem; line-height: 1.65; white-space: pre-line; }
  .modelo b { display: block; margin-top: 4px; font-size: 1.1875rem; line-height: 1.35; }
  .foto { width: 100%; max-height: 300px; object-fit: contain; border-radius: 10px; }
  .usei [aria-pressed="true"] { background: var(--marca); color: var(--marca-tinta); }
  .v-secoes { border-top: 1px solid var(--linha); }
  .escrita { display: grid; gap: 10px; padding: 4px 0 18px; }
  .marcas { list-style: none; margin: 0; padding: 0; }
  .marcas li { padding: 12px 0; border-top: 1px solid var(--linha); }
  .marcas p { margin: 0; font-size: 1.0625rem; }
  .marcas p + p { margin-top: 4px; font-size: 0.96875rem; }
  s { color: var(--grafite); }
  b { color: var(--tinta); font-weight: 680; }
  .pre { white-space: pre-wrap; }
</style>
