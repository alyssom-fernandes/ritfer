<!--
  Editar um cartão: os campos como aparecem nele (CampoRico), ou em texto com as marcas à vista quando
  o HTML tem mais do que o campo sabe devolver igual, e as etiquetas. Num cartão de imagem, abre a
  imagem com as partes (Partes.svelte), que se movem, mudam de tamanho e se apagam. Abre no estudo
  (tecla E) e nos resultados da busca (Baralhos).
  Salvar passa pelo `update_notes` do Anki, entra no desfazer dele e diz "Salvo", com "Desfazer". O que
  se escreve fica guardado (rascunho.ts) até salvar ou descartar. Com `onexcluir` (Baralhos), aparece
  "Excluir": quem abriu exclui.
  Teclas: Ctrl+Enter salva; Esc fecha sem salvar.
-->
<script lang="ts">
  import { onMount } from "svelte";
  import Folha from "./Folha.svelte";
  import Dialogo from "./Dialogo.svelte";
  import AvisoRascunho from "./AvisoRascunho.svelte";
  import CampoRico, { simples } from "./CampoRico.svelte";
  import { avisar } from "./desfazer.svelte";
  import Formato from "./Formato.svelte";
  import { nucleo, urlMidia, type Nota } from "./nucleo";
  import Partes from "./Partes.svelte";
  import { ehImagemComPartes, escreverPartes, lerPartes, type Parte } from "./partes";
  import { rascunho, type Rascunho } from "./rascunho";

  let { alvo, aoLado = false, onfechar, onsalvou, onexcluir }: {
    alvo: { card_id?: number; note_id?: number };
    /** no computador, dentro do painel ao lado da tabela, e não numa folha por cima */
    aoLado?: boolean;
    onfechar: () => void;
    onsalvou: (mudou: boolean) => void;
    /** excluir a nota inteira (todos os cartões dela) */
    onexcluir?: (note_id: number) => void;
  } = $props();

  let corpo = $state<HTMLFormElement>();
  /** no estudo não se sai para os Ajustes: o caminho até o tipo só aparece com a navegação à vista */
  const podeSair = !!document.querySelector(".app.com-navegacao");
  let nota = $state<Nota | null>(null);
  let campos = $state<string[]>([]);
  /** quais campos se escrevem como aparecem; decidido ao abrir, para não trocar no meio */
  let ricos = $state<boolean[]>([]);
  let caixas = $state<(ReturnType<typeof CampoRico> | undefined)[]>([]);
  let etiquetas = $state("");
  let erro = $state("");
  let salvando = $state(false);

  // ---- cartão de imagem: as partes no lugar do código delas
  let partes = $state<Parte[] | null>(null);
  let imagem = $state("");
  let usados = $state<number[]>([]);
  /** as partes que sumiram levam o cartão e o histórico delas */
  const apagadas = $derived(partes ? [...new Set(usados)].filter((n) => !partes!.some((p) => p.n === n)).length : 0);
  $effect(() => {
    if (!partes) return;
    const texto = escreverPartes(partes);
    // o campo só muda quando as partes mudam: abrir e fechar não regrava
    if (texto !== escreverPartes(lerPartes(nota!.campos[0].valor)!)) campos[0] = texto;
    else campos[0] = nota!.campos[0].valor;
  });
  /** o nome no HTML pode vir com &amp; e %20 */
  function urlDaMidia(nome: string): string {
    const t = document.createElement("textarea");
    t.innerHTML = nome;
    try { return urlMidia(decodeURIComponent(t.value)); } catch { return urlMidia(t.value); }
  }
  function abrirPartes() {
    const lidas = ehImagemComPartes(campos[0] ?? "") ? lerPartes(campos[0]) : null;
    const src = /<img[^>]*\bsrc\s*=\s*(?:"([^"]+)"|'([^']+)'|([^\s>]+))/i.exec(campos[1] ?? "");
    if (!lidas || !src) return;
    usados = (lerPartes(nota!.campos[0].valor) ?? []).map((p) => p.n);
    imagem = urlDaMidia(src[1] ?? src[2] ?? src[3]);
    partes = lidas;
  }

  // ---- o que foi escrito e não foi salvo volta ao reabrir o mesmo cartão
  let guardado: Rascunho<{ campos: string[]; etiquetas: string }> | null = null;
  let voltou = $state(false);
  $effect(() => {
    const valor = mudou ? { campos: $state.snapshot(campos), etiquetas } : null;
    if (nota) guardado?.guardar(valor);
    if (!valor) voltou = false;
  });
  let vez = $state(0);
  function jogarFora() {
    guardado?.apagar();
    campos = nota!.campos.map((c) => c.valor);
    etiquetas = nota!.etiquetas.join(" ");
    voltou = false;
    vez++;
    abrirPartes();
  }

  onMount(() => {
    nucleo.notaLer(alvo).then(
      (n) => {
        guardado = rascunho(`editar-${n.note_id}`);
        const antes = guardado.ler();
        nota = n;
        campos = n.campos.map((c) => c.valor);
        etiquetas = n.etiquetas.join(" ");
        if (antes?.campos.length === campos.length) {
          campos = antes.campos;
          etiquetas = antes.etiquetas;
          voltou = true;
        }
        ricos = campos.map((c, i) => simples(c) && simples(n.campos[i].valor));
        abrirPartes();
        if (partes) return;
        // o foco vai para o primeiro campo, com o cursor no fim
        if (!ricos[0]) requestAnimationFrame(() => {
          const t = corpo?.querySelector<HTMLTextAreaElement>("textarea");
          t?.focus();
          t?.setSelectionRange(t.value.length, t.value.length);
        });
      },
      (e) => (erro = `O cartão não abriu: ${e instanceof Error ? e.message : e}`),
    );
    return () => guardado?.soltar();
  });

  async function salvar() {
    if (!nota || salvando || (partes && !partes.length)) return;
    salvando = true;
    erro = "";
    try {
      const r = await nucleo.notaGravar(nota.note_id, campos, etiquetas.split(/\s+/).filter(Boolean));
      const sairam = apagadas;
      guardado?.apagar();
      guardado = null;
      let foram = 0;
      if (sairam) {
        // os cartões das partes apagadas ficaram sem frente: saem agora
        try {
          const v = await nucleo.cartoesVazios();
          const ids = v.notas.filter((x) => x.note_id === nota!.note_id).flatMap((x) => x.card_ids);
          if (ids.length) foram = (await nucleo.cartoesVaziosExcluir(ids)).cartoes;
        } catch { /* salvo; os cartões vazios ficam para "Verificar a coleção", em Ajustes */ }
      }
      onfechar();
      if (r.mudou) avisar(foram ? `Salvo. ${foram} ${foram === 1 ? "cartão excluído" : "cartões excluídos"}.` : "Salvo.", true, foram ? 2 : 1);
      onsalvou(r.mudou);
    } catch (e) {
      erro = `Não foi salvo: ${e instanceof Error ? e.message : e}`;
    } finally {
      salvando = false;
    }
  }

  /** A caixa de texto cresce com o conteúdo, até o limite do CSS; depois rola. */
  function crescer(el: HTMLTextAreaElement, _valor: string) {
    const ajustar = () => { el.style.height = "auto"; el.style.height = `${el.scrollHeight + 2}px`; };
    requestAnimationFrame(ajustar);
    return { update: ajustar };
  }
  const NOMES: Record<string, string> = { Front: "Frente", Back: "Verso", Text: "Texto", "Back Extra": "Verso extra", Extra: "Extra", Header: "Título na frente", Comments: "Comentários", Image: "Imagem", Occlusion: "Partes" };
  /** frente e verso ficam no cartão; um tipo de um campo só, ou de lacunas, usa uma face */
  const nasFaces = $derived(!nota ? 0 : partes ? 2 : /\{\{c\d+::/.test(campos[0] ?? "") ? 1 : Math.min(2, nota.campos.length));
  const comLacunas = $derived(/\{\{c\d+::/.test(nota?.campos[0]?.valor ?? ""));
  const comHtml = $derived(campos.some((c, i) => !ricos[i] && /<\w|&\w+;/.test(c)));
  let descartar = $state(false);
  const mudou = $derived(!!nota && (nota.campos.some((c, i) => c.valor !== campos[i]) || nota.etiquetas.join(" ") !== etiquetas.trim()));
  function podeFechar(porVoltar: boolean): boolean {
    // no voltar do sistema não se pergunta: o escrito fica guardado e volta ao reabrir
    if (!mudou || salvando || porVoltar) return !salvando;
    descartar = true;
    return false;
  }

  function tecla(e: KeyboardEvent) {
    if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      salvar();
    } else if (aoLado && e.key === "Escape" && !document.querySelector("dialog[open]")) {
      e.preventDefault();
      if (podeFechar(false)) onfechar();
    }
  }
</script>

<svelte:window onkeydown={tecla} />

{#if aoLado}
  <section class="ao-lado" aria-label="Editar cartão">
    <header><button type="button" class="v-elo" onclick={() => { if (podeFechar(false)) onfechar(); }}>Cancelar</button>
      <button type="submit" form="form-editar" class="v-grande" disabled={!mudou || salvando || (!!partes && !partes.length)}>{salvando ? "Salvando…" : "Salvar"} <kbd>Ctrl Enter</kbd></button></header>
    {@render miolo()}
  </section>
{:else}
  <Folha titulo="Editar cartão" alta {podeFechar} {onfechar}>
    {#snippet topo(fechar)}
      <button type="button" class="texto" onclick={fechar}>Cancelar</button>
      <h2>Editar cartão</h2>
      <button type="submit" form="form-editar" class="acima" disabled={!mudou || salvando || (!!partes && !partes.length)}>{salvando ? "Salvando…" : "Salvar"}</button>
    {/snippet}
    {@render miolo()}
  </Folha>
{/if}

{#snippet miolo()}
  <form id="form-editar" bind:this={corpo} onsubmit={(e) => { e.preventDefault(); salvar(); }}>
    {#if erro}<p class="v-erro" role="alert">{erro}</p>{/if}
    {#if nota}
      {#if voltou}<AvisoRascunho ondescartar={jogarFora} texto="A mudança que você não salvou voltou." />{/if}
      {#key vez}
      {#if partes}
        <div class="imagem">
          <Partes url={imagem} bind:partes {usados} />
          {#if !partes.length}<p class="v-apoio">Um cartão de imagem precisa de uma parte.</p>
          {:else if apagadas}<p class="v-apoio">{apagadas === 1 ? "O cartão da parte apagada sai" : `Os cartões das ${apagadas} partes apagadas saem`} ao salvar.</p>{/if}
        </div>
      {:else}
        <div class="v-escreve">
          {#each nota.campos.slice(0, nasFaces) as c, i (c.nome)}
            {#if ricos[i]}
              <div class="face"><span class="rotulo"><span aria-hidden="true">{NOMES[c.nome] ?? c.nome}</span>
                  <Formato campo={caixas[i]} valor={campos[i]} lacunas={comLacunas} /></span>
                <CampoRico bind:this={caixas[i]} bind:valor={campos[i]} rotulo={NOMES[c.nome] ?? c.nome} focar={i === 0} lacunas={comLacunas} onaviso={(t) => (erro = t)} /></div>
            {:else}
              <label class="face"><span class="rotulo">{NOMES[c.nome] ?? c.nome}</span>
                <textarea bind:value={campos[i]} use:crescer={campos[i]} rows="2" spellcheck="true"></textarea></label>
            {/if}
          {/each}
        </div>
      {/if}
      {#each nota.campos.slice(nasFaces) as c, k (c.nome)}
        {#if ricos[k + nasFaces]}
          <div class="v-campo"><span>{NOMES[c.nome] ?? c.nome}</span>
            <CampoRico bind:valor={campos[k + nasFaces]} rotulo={NOMES[c.nome] ?? c.nome} /></div>
        {:else}
          <label class="v-campo"><span>{NOMES[c.nome] ?? c.nome}</span>
            <textarea bind:value={campos[k + nasFaces]} use:crescer={campos[k + nasFaces]} rows="1" spellcheck="true"></textarea></label>
        {/if}
      {/each}
      {/key}
      <label class="v-campo"><span>Etiquetas</span>
        <input bind:value={etiquetas} placeholder="Separadas por espaço" autocomplete="off" autocapitalize="off" spellcheck="false" /></label>
      {#if podeSair && !partes}<p class="v-apoio">Tipo {nota.tipo}. <a href="#ajustes/tipos/{nota.tipo_id}">Mudar campos e aparência</a></p>{/if}
      <p class="v-apoio">Editar não muda a data da revisão.{#if nota.cartoes > 1}{" "}A mudança vale para os {nota.cartoes} cartões feitos deste texto.{/if}{#if comHtml}{" "}O texto entre &lt; e &gt; é formatação: &lt;b&gt; é negrito, &lt;br&gt; quebra a linha.{/if}</p>
      {#if onexcluir}<button type="button" class="v-quieto v-perigo excluir" onclick={() => { const id = nota!.note_id; onfechar(); onexcluir(id); }}>{nota.cartoes > 1 ? `Excluir os ${nota.cartoes} cartões` : "Excluir cartão"}</button>{/if}
    {:else if !erro}
      <p class="v-apoio" aria-busy="true">Abrindo o cartão…</p>
    {/if}
  </form>
{/snippet}

{#if descartar}
  <Dialogo titulo="Descartar a mudança?" onfechar={() => (descartar = false)}>
    <p>O que você escreveu ainda não foi salvo.</p>
    <button class="v-grande" onclick={() => (descartar = false)}>Continuar editando</button>
    <button class="v-quieto v-perigo" onclick={() => { descartar = false; guardado?.apagar(); guardado = null; onfechar(); }}>Descartar</button>
  </Dialogo>
{/if}

<style>
  .excluir { margin-top: 14px; }
  :global(:root[data-letra-grande]) header kbd { display: none; }
  .ao-lado header { position: sticky; top: 0; z-index: 2; display: flex; align-items: center; justify-content: space-between; gap: 16px; padding: 0 0 14px; background: var(--papel); }
  .ao-lado .v-grande { width: auto; min-height: 44px; margin: 0; padding: 0 16px; font-size: 1rem; }
  .ao-lado .imagem { --alto-imagem: 34dvh; }
  .imagem { --alto-imagem: 46dvh; margin-bottom: 18px; }
</style>
