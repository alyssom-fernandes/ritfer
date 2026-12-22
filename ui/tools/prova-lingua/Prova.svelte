<!-- Ritfer: prova do lado do app com qualquer língua antes de haver tela para ela: um texto que se lê, se
     ouve e se toca, um ditado e um cartão. Usa o pacote de conteudo/ferramentas/prova.
     Copyright (C) 2026 Alyssom Fernandes. Licença: GNU AGPL-3.0-or-later -->
<script lang="ts">
  import { LINGUAS, ehLingua, type IdLingua } from "../../src/lib/lingua/linguas";
  import { baixar, instalado, remover, situacao } from "../../src/lib/lingua/pacotes";
  import { apoio, pratica, textos, completar, type ApoioLingua, type FraseDitado, type Texto, type Contraste } from "../../src/lib/lingua/conteudo";
  import { comparar, type Resultado } from "../../src/lib/lingua/comparar";
  import { urlDaFala } from "../../src/lib/lingua/som";
  import type { Token } from "../../src/lib/lingua/texto";
  import TextoLingua from "../../src/lib/lingua/TextoLingua.svelte";
  import CampoLingua from "../../src/lib/lingua/CampoLingua.svelte";

  const pedida = new URLSearchParams(location.search).get("l");
  const l: IdLingua = ehLingua(pedida) ? pedida : "ja";
  const tag = LINGUAS[l].tag;
  let ap = $state.raw<ApoioLingua | null>(null), texto = $state.raw<Texto | null>(null), frase = $state.raw<FraseDitado | null>(null), contraste = $state.raw<Contraste | null>(null);
  let andamento = $state(""), furigana = $state(true), tocada = $state.raw<Token | null>(null), escrito = $state(""), resultado = $state.raw<Resultado | null>(null), envios = $state(0), virado = $state(false), erro = $state(""), tocou = $state("");
  const som = new Audio();

  async function abrirTudo() {
    ap = await apoio(l);
    texto = (await textos(l))[0];
    const p = await pratica(l);
    frase = p.ditado[0]; contraste = p.contrastes[0];
  }
  async function trazer() {
    erro = "";
    try { await baixar(l, ["base", "audio"], (f, t) => (andamento = `${f} de ${t}`)); await abrirTudo(); } catch (e) { erro = (e as Error).message; }
  }
  async function tirar() { await remover(l); ap = null; texto = null; andamento = JSON.stringify((await situacao(l)).ocupa); }
  async function ouvir(a?: string) { const u = await urlDaFala(l, a); if (!u) { erro = "sem gravação"; return; } som.src = u; tocou = ""; try { await som.play(); tocou = `${Math.round(som.duration * 1000)} ms`; } catch (e) { tocou = (e as Error).name; } }
  function conferir() { envios++; resultado = comparar(l, frase!.t, escrito, { cortes: ap!.cortes, leituraDe: ap!.leituraDe }); }
  void instalado(l).then((m) => m && abrirTudo());
</script>

{#snippet linha(t: string, toque = false)}<TextoLingua a={ap!} {t} {furigana} tocar={toque ? (k) => (tocada = k) : undefined} />{/snippet}

<main>
  <h1>{LINGUAS[l].nome}</h1>
  <p><button onclick={trazer}>Baixar</button> <button onclick={tirar}>Remover</button> <span id="andamento">{andamento}</span> <span id="tocou">{tocou}</span> <span id="erro" role="alert">{erro}</span></p>
  {#if ap && texto}
    <label><input type="checkbox" bind:checked={furigana} /> Leitura em cima</label>
    <section id="texto">
      <h2 lang={tag}>{@render linha(texto.titulo)}</h2>
      {#each texto.paragrafos as p, i (i)}
        <p class="par">{#if p.q}<b lang={tag}>{@render linha(p.q)}</b>{/if}<span lang={tag}>{#each p.f as f (f[0])}{@render linha(f[0], true)}{/each}</span>
          <button class="ouvir" onclick={() => ouvir(p.f[0][2])}>Ouvir</button><small>{p.f.map((f) => f[1]).join(" ")}</small></p>
      {/each}
      <p id="tocada" lang={tag}>{#if tocada}{tocada.t}|{tocada.lema ?? tocada.t}|{(tocada.leitura ?? []).map((x) => x[1] ?? x[0]).join("")}{/if}</p>
    </section>
  {/if}
  {#if ap && frase}
    <section id="ditado">
      <button onclick={() => ouvir(frase!.a)}>Ouvir</button>
      <CampoLingua {l} bind:valor={escrito} rotulo="O que você ouviu" aoEnviar={conferir} />
      <p>envios: <output id="envios">{envios}</output></p>
      {#if resultado}<p id="resultado" lang={tag} data-certo={resultado.certo}>{#each resultado.ops as o, i (i)}<span class={o.tipo} title={o.tipo === "troca" ? o.causa : ""}>{o.tipo === "sobra" ? o.digitado : (o.mostra ?? o.esperado)}</span>{/each}</p>{/if}
    </section>
  {/if}
  {#if ap && contraste}
    {@const it = contraste.itens[0]}
    <section id="cartao" class:virado>
      <button onclick={() => (virado = !virado)}><span lang={tag} class="face">{@render linha(virado ? completar(it.f!, it.o[it.c]) : it.f!)}</span>{#if virado}<small>{it.pt}</small>{/if}</button>
    </section>
  {/if}
</main>

<style>
  main { max-width: 640px; margin: 0 auto; padding: 20px; font-size: 1.1rem; }
  .par { line-height: 2.2; margin: 0 0 12px; } .par b { margin-right: 10px; } .par small { display: block; line-height: 1.4; opacity: 0.7; }
  h2 { line-height: 1.9; }
  .troca { background: rgb(230 160 60 / 0.35); } .falta { text-decoration: underline; opacity: 0.6; } .sobra { text-decoration: line-through; }
  #cartao button { all: unset; display: grid; gap: 12px; padding: 32px; border: 1px solid; border-radius: 12px; } .face { font-size: 1.9rem; line-height: 1.9; font-weight: 600; }
</style>
