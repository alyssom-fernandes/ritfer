<!--
  A paleta de ações (Ctrl+K ou "/"): um campo que filtra o que dá para fazer de qualquer tela.
  A primeira linha é a busca de cartões com o texto digitado (o que o Ctrl+K fazia antes), a não ser
  que o nome de uma ação comece por ele: "ouvir" e Enter abre "Ouvir as revisões", e a busca fica na
  linha de baixo. Depois vêm as áreas, estudar, criar cartão e cada exercício. Setas escolhem, Enter
  abre, Esc fecha. Busca sem acento e por qualquer parte do nome.
  Copyright (C) 2026 Alyssom Fernandes
  Licença: GNU AGPL-3.0-or-later
-->
<script lang="ts" module>
  export interface Acao { id: string; rotulo: string; grupo: string; fazer: () => void; /** outros nomes por que se procura */ chaves?: string }
</script>

<script lang="ts">
  import { onMount, tick } from "svelte";
  import { gruposDaLingua, type Grupo } from "./pratica/catalogo";
  import { camada } from "./voltar";
  let { acoes, onbuscar, onexercicio, onfechar }: {
    acoes: Acao[];
    onbuscar: (texto: string) => void;
    onexercicio: (ex: string) => void;
    onfechar: () => void;
  } = $props();

  let texto = $state("");
  let escolhida = $state(0);
  let campo = $state<HTMLInputElement>();
  let caixa = $state<HTMLDialogElement>();

  const sem = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  let grupos = $state.raw<Grupo[]>([]);
  onMount(() => void gruposDaLingua().then((g) => (grupos = g)));
  const exercicios = $derived(grupos.flatMap((g): Acao[] => g.itens.map((c) => ({
    id: `ex:${c.ex}`, rotulo: c.titulo, grupo: `Praticar, ${g.titulo}`, fazer: () => onexercicio(c.ex),
  }))));
  const lista = $derived.by(() => {
    const q = sem(texto.trim());
    const todas = [...acoes, ...exercicios].filter((a) => !q || sem(`${a.rotulo} ${a.grupo} ${a.chaves ?? ""}`).includes(q));
    const buscar: Acao = { id: "buscar", rotulo: q ? `Buscar cartões: “${texto.trim()}”` : "Buscar cartões", grupo: "Cartões", fazer: () => onbuscar(texto.trim()) };
    const pedida = q.length >= 3 ? todas.filter((a) => sem(a.rotulo).startsWith(q)) : [];
    return [...pedida, buscar, ...todas.filter((a) => !pedida.includes(a))].slice(0, 12);
  });
  $effect(() => { void texto; escolhida = 0; });

  onMount(() => { caixa?.showModal(); void tick().then(() => campo?.focus()); return camada(() => caixa?.close()); });
  function executar(a: Acao | undefined) { if (!a) return; onfechar(); a.fazer(); }
  function tecla(e: KeyboardEvent) {
    if (e.key === "ArrowDown") { e.preventDefault(); escolhida = Math.min(escolhida + 1, lista.length - 1); }
    else if (e.key === "ArrowUp") { e.preventDefault(); escolhida = Math.max(escolhida - 1, 0); }
    // a janela fecha neste mesmo toque: sem parar aqui, o Enter seguia para a tela de baixo e, no Hoje, começava o estudo
    else if (e.key === "Enter") { e.preventDefault(); e.stopPropagation(); executar(lista[escolhida]); }
  }
</script>

<dialog bind:this={caixa} class="paleta" aria-label="Ações" onclose={onfechar} onclick={(e) => { if (e.target === caixa) caixa?.close(); }}>
  <input bind:this={campo} bind:value={texto} onkeydown={tecla} placeholder="O que você quer fazer? (ex.: ditado, novo cartão, ajustes)"
    role="combobox" aria-expanded="true" aria-controls="paleta-lista" aria-activedescendant="paleta-{escolhida}" autocomplete="off" />
  <ul id="paleta-lista" role="listbox">
    {#each lista as a, i (a.id)}
      <li id="paleta-{i}" role="option" aria-selected={i === escolhida}>
        <button class:ativa={i === escolhida} onclick={() => executar(a)} onmousemove={() => (escolhida = i)} tabindex="-1">
          <span class="rot">{a.rotulo}</span><span class="grupo">{a.grupo}</span>
        </button>
      </li>
    {/each}
  </ul>
  <p class="dicas"><span><kbd>↑</kbd> <kbd>↓</kbd> escolher</span> <span><kbd>Enter</kbd> abrir</span> <span><kbd>Esc</kbd> fechar</span></p>
</dialog>

<style>
  .paleta { width: min(640px, calc(100vw - 2 * var(--e4))); margin: 12vh auto auto; padding: 0; border: 0; border-radius: var(--r-palco); background: var(--superficie); color: var(--tinta); box-shadow: 0 24px 64px -16px rgb(0 0 0 / 0.5); }
  .paleta::backdrop { background: var(--veu); }
  input { width: 100%; box-sizing: border-box; font: inherit; font-size: var(--t1); padding: var(--e4); border: 0; border-bottom: 1px solid var(--linha); background: none; color: var(--tinta); outline: none; }
  ul { list-style: none; margin: 0; padding: var(--e2); display: grid; gap: 2px; max-height: 52vh; overflow: auto; }
  button { width: 100%; display: flex; justify-content: space-between; gap: var(--e3); align-items: baseline; font: inherit; text-align: left; border: 0; background: none; color: var(--tinta); padding: 10px var(--e3); border-radius: var(--r-controle); cursor: pointer; min-height: 44px; }
  button.ativa { background: var(--superficie-2); }
  .grupo { color: var(--grafite); font-size: var(--t-1); white-space: nowrap; }
  .dicas { display: flex; flex-wrap: wrap; gap: 4px 18px; margin: 0; padding: var(--e2) var(--e4) var(--e3); color: var(--grafite); font-size: var(--t-1); border-top: 1px solid var(--linha); }
</style>
