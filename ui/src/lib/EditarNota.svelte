<!--
  Editar a nota de um cartão: os campos em texto (o HTML do Anki, sem editor rico)
  e as etiquetas. Abre no estudo (tecla E) e nos resultados da busca (Baralhos).
  Salvar passa pelo `update_notes` do Anki e entra no desfazer dele. Com `onexcluir` (Baralhos),
  aparece "Excluir": quem abriu pergunta antes e exclui.
  Teclas: Ctrl+Enter salva; Esc fecha sem salvar.
-->
<script lang="ts">
  import { onMount } from "svelte";
  import Folha from "./Folha.svelte";
  import Dialogo from "./Dialogo.svelte";
  import { nucleo, type Nota } from "./nucleo";

  let { alvo, onfechar, onsalvou, onexcluir }: {
    alvo: { card_id?: number; note_id?: number };
    onfechar: () => void;
    onsalvou: (mudou: boolean) => void;
    /** excluir a nota inteira (todos os cartões dela) */
    onexcluir?: (note_id: number) => void;
  } = $props();

  let corpo = $state<HTMLFormElement>();
  let nota = $state<Nota | null>(null);
  let campos = $state<string[]>([]);
  let etiquetas = $state("");
  let erro = $state("");
  let salvando = $state(false);

  onMount(() => {
    nucleo.notaLer(alvo).then(
      (n) => {
        nota = n;
        campos = n.campos.map((c) => c.valor);
        etiquetas = n.etiquetas.join(" ");
        // o foco vai para o primeiro campo, com o cursor no fim
        requestAnimationFrame(() => {
          const t = corpo?.querySelector<HTMLTextAreaElement>("textarea");
          t?.focus();
          t?.setSelectionRange(t.value.length, t.value.length);
        });
      },
      (e) => (erro = `A nota não abriu: ${e instanceof Error ? e.message : e}`),
    );
  });

  async function salvar() {
    if (!nota || salvando) return;
    salvando = true;
    erro = "";
    try {
      const r = await nucleo.notaGravar(nota.note_id, campos, etiquetas.split(/\s+/).filter(Boolean));
      onfechar();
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
  const NOMES: Record<string, string> = { Front: "Frente", Back: "Verso", Text: "Texto", "Back Extra": "Verso extra", Extra: "Extra" };
  /** frente e verso ficam no cartão; um tipo de um campo só, ou de lacunas, usa uma face */
  const nasFaces = $derived(!nota ? 0 : /\{\{c\d+::/.test(campos[0] ?? "") ? 1 : Math.min(2, nota.campos.length));
  const comHtml = $derived(campos.some((c) => /<\w|&\w+;/.test(c)));
  let descartar = $state(false);
  const mudou = $derived(!!nota && (nota.campos.some((c, i) => c.valor !== campos[i]) || nota.etiquetas.join(" ") !== etiquetas.trim()));
  function podeFechar(): boolean {
    if (!mudou || salvando) return !salvando;
    descartar = true;
    return false;
  }

  function tecla(e: KeyboardEvent) {
    if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      salvar();
    }
  }
</script>

<svelte:window onkeydown={tecla} />

<Folha titulo="Editar cartão" alta {podeFechar} {onfechar}>
  {#snippet topo(fechar)}
    <button type="button" class="texto" onclick={fechar}>Cancelar</button>
    <h2>Editar cartão</h2>
    <button type="submit" form="form-editar" class="acima" disabled={!mudou || salvando}>{salvando ? "Salvando…" : "Salvar"}</button>
  {/snippet}

  <form id="form-editar" bind:this={corpo} onsubmit={(e) => { e.preventDefault(); salvar(); }}>
    {#if erro}<p class="v-erro" role="alert">{erro}</p>{/if}
    {#if nota}
      <div class="v-escreve">
        {#each nota.campos.slice(0, nasFaces) as c, i (c.nome)}
          <label class="face"><span class="rotulo">{NOMES[c.nome] ?? c.nome}</span>
            <textarea bind:value={campos[i]} use:crescer={campos[i]} rows="2" spellcheck="true"></textarea></label>
        {/each}
      </div>
      {#each nota.campos.slice(nasFaces) as c, k (c.nome)}
        <label class="v-campo"><span>{NOMES[c.nome] ?? c.nome}</span>
          <textarea bind:value={campos[k + nasFaces]} use:crescer={campos[k + nasFaces]} rows="1" spellcheck="true"></textarea></label>
      {/each}
      <label class="v-campo"><span>Etiquetas</span>
        <input bind:value={etiquetas} placeholder="Separadas por espaço" autocomplete="off" autocapitalize="off" spellcheck="false" /></label>
      <p class="v-apoio">Editar não muda a data da revisão.{#if nota.cartoes > 1}{" "}A mudança vale para os {nota.cartoes} cartões desta nota.{/if}{#if comHtml}{" "}O texto entre &lt; e &gt; é formatação: &lt;b&gt; é negrito, &lt;br&gt; quebra a linha.{/if}</p>
      {#if onexcluir}<button type="button" class="v-quieto v-perigo excluir" onclick={() => { const id = nota!.note_id; onfechar(); onexcluir(id); }}>Excluir cartão</button>{/if}
    {:else if !erro}
      <p class="v-apoio" aria-busy="true">Abrindo o cartão…</p>
    {/if}
  </form>
</Folha>

{#if descartar}
  <Dialogo titulo="Descartar a mudança?" onfechar={() => (descartar = false)}>
    <p>O que você escreveu ainda não foi salvo.</p>
    <button class="v-grande" onclick={() => (descartar = false)}>Continuar editando</button>
    <button class="v-quieto v-perigo" onclick={() => { descartar = false; onfechar(); }}>Descartar</button>
  </Dialogo>
{/if}

<style>
  .excluir { margin-top: 14px; }
</style>
