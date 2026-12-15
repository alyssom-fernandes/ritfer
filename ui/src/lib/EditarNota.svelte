<!--
  Editar a nota de um cartão: os campos em texto (o HTML do Anki, sem editor rico)
  e as etiquetas. Abre no estudo (tecla E) e nos resultados da busca (Baralhos).
  Salvar passa pelo `update_notes` do Anki e entra no desfazer dele.
  Teclas: Ctrl+Enter salva; Esc fecha sem salvar.
-->
<script lang="ts">
  import { onMount } from "svelte";
  import { nucleo, type Nota } from "./nucleo";

  let { alvo, onfechar, onsalvou }: {
    alvo: { card_id?: number; note_id?: number };
    onfechar: () => void;
    onsalvou: (mudou: boolean) => void;
  } = $props();

  let caixa: HTMLDialogElement;
  let nota = $state<Nota | null>(null);
  let campos = $state<string[]>([]);
  let etiquetas = $state("");
  let erro = $state("");
  let salvando = $state(false);

  onMount(() => {
    caixa.showModal();
    nucleo.notaLer(alvo).then(
      (n) => {
        nota = n;
        campos = n.campos.map((c) => c.valor);
        etiquetas = n.etiquetas.join(" ");
        // o foco vai para o primeiro campo, com o cursor no fim
        requestAnimationFrame(() => {
          const t = caixa.querySelector<HTMLTextAreaElement>("textarea");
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
      caixa.close();
      onsalvou(r.mudou);
    } catch (e) {
      erro = `Não foi salvo: ${e instanceof Error ? e.message : e}`;
    } finally {
      salvando = false;
    }
  }

  /** A caixa de texto cresce com o conteúdo, até um limite; depois rola. */
  function crescer(el: HTMLTextAreaElement) {
    const ajustar = () => {
      el.style.height = "auto";
      el.style.height = `${Math.min(el.scrollHeight + 2, 320)}px`;
    };
    requestAnimationFrame(ajustar);
    el.addEventListener("input", ajustar);
    return { destroy: () => el.removeEventListener("input", ajustar) };
  }

  function tecla(e: KeyboardEvent) {
    if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      salvar();
    }
  }
</script>

<dialog
  bind:this={caixa}
  class="editar"
  aria-labelledby="t-editar"
  onclose={onfechar}
  onkeydown={tecla}
  onclick={(e) => { if (e.target === caixa) caixa.close(); }}
>
  <form method="dialog" onsubmit={(e) => { e.preventDefault(); salvar(); }}>
    <header>
      <h2 id="t-editar">Editar a nota</h2>
      {#if nota}
        <p class="sub">
          {nota.tipo}{#if nota.cartoes > 1}{" "}· a mudança vale para os {nota.cartoes} cartões desta nota{/if}
        </p>
      {/if}
    </header>

    {#if nota}
      <div class="campos">
        {#each nota.campos as c, i (c.nome)}
          <label>
            <span class="nome">{c.nome}</span>
            <textarea bind:value={campos[i]} use:crescer rows="2" spellcheck="true"></textarea>
          </label>
        {/each}
        <label>
          <span class="nome">Etiquetas <span class="dica">separadas por espaço</span></span>
          <input bind:value={etiquetas} autocomplete="off" spellcheck="false" />
        </label>
      </div>
      <p class="nota">O texto é o HTML do Anki: negrito é <code>&lt;b&gt;</code>, quebra de linha é <code>&lt;br&gt;</code>.</p>
    {:else if !erro}
      <p class="carregando" aria-busy="true">Abrindo a nota…</p>
    {/if}

    {#if erro}<p class="erro" role="alert">{erro}</p>{/if}

    <footer>
      <button type="button" class="discreto" onclick={() => caixa.close()}>Cancelar <kbd>Esc</kbd></button>
      <button type="submit" class="primario" disabled={!nota || salvando}>
        {salvando ? "Salvando…" : "Salvar"} <kbd>Ctrl Enter</kbd>
      </button>
    </footer>
  </form>
</dialog>

<style>
  .editar {
    width: min(640px, calc(100vw - 24px));
    max-height: calc(100dvh - 24px);
    padding: 0;
    border: 0;
    border-radius: var(--r-palco);
    background: var(--superficie);
    color: var(--tinta);
    box-shadow: var(--sombra-palco), 0 0 0 1px var(--linha);
  }
  .editar::backdrop { background: rgb(12 11 9 / 0.5); backdrop-filter: blur(3px); }
  @media (prefers-reduced-motion: no-preference) {
    .editar[open] { animation: abre var(--d-media) var(--mola); }
    @keyframes abre { from { opacity: 0; transform: translateY(10px) scale(0.985); } }
  }
  form { display: grid; gap: var(--e4); padding: var(--e5); }
  h2 { margin: 0; font-size: var(--t2); font-weight: var(--peso-titulo); font-stretch: var(--largura-titulo); letter-spacing: -0.015em; }
  .sub { margin: 2px 0 0; color: var(--grafite); }
  .campos { display: grid; gap: var(--e4); }
  label { display: grid; gap: 6px; }
  .nome { font-size: var(--t-1); font-weight: 600; color: var(--grafite); }
  .dica { font-weight: 450; }
  textarea, input {
    font: inherit;
    font-size: max(1rem, var(--t0));
    color: var(--tinta);
    background: var(--papel);
    border: 1px solid var(--linha-forte);
    border-radius: var(--r-controle);
    padding: 10px 12px;
    width: 100%;
    resize: vertical;
    line-height: 1.45;
  }
  textarea:focus-visible, input:focus-visible { outline: 2px solid var(--foco); outline-offset: 0; border-color: transparent; }
  .nota, .carregando { margin: 0; font-size: var(--t-1); color: var(--grafite); }
  code { font-size: 0.95em; }
  .erro { margin: 0; padding: 10px 14px; border-radius: var(--r-controle); box-shadow: inset 3px 0 0 var(--nota-1), inset 0 0 0 1px var(--linha); }
  footer { display: flex; justify-content: flex-end; gap: var(--e2); flex-wrap: wrap; }
  footer button {
    border: 1px solid var(--linha-forte);
    background: none;
    border-radius: var(--r-controle);
    padding: 10px 16px;
    min-height: 44px;
    font-weight: 600;
    cursor: pointer;
    display: inline-flex;
    gap: var(--e2);
    align-items: center;
  }
  footer .discreto { border-color: transparent; color: var(--grafite); }
  footer .primario { background: var(--tinta); color: var(--papel); border-color: transparent; }
  footer .primario kbd { color: inherit; border-color: color-mix(in srgb, var(--papel) 30%, transparent); }
  footer button:disabled { opacity: 0.5; cursor: default; }
  @media (max-width: 560px) {
    form { padding: var(--e4); }
    footer button { flex: 1; justify-content: center; }
  }
</style>
