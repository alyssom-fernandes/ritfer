<!--
  Escolher um baralho (o "Mudar baralho" do navegador do Anki): a lista dos baralhos normais
  e um nome novo, que cria o baralho. Os filtrados não aparecem: no Anki também não recebem
  cartões por aqui. Esc fecha.
-->
<script lang="ts">
  import { onMount } from "svelte";
  import { nucleo, type Baralho } from "./nucleo";

  let { titulo, onescolher, onfechar }: {
    titulo: string;
    /** o id de um baralho da lista ou o nome de um novo */
    onescolher: (baralho: number | string) => void;
    onfechar: () => void;
  } = $props();

  let caixa: HTMLDialogElement;
  let lista = $state<{ id: number; nome: string; nivel: number }[]>([]);
  let novo = $state("");
  let erro = $state("");

  onMount(async () => {
    caixa.showModal();
    try {
      const r = await nucleo.baralhos();
      const saida: { id: number; nome: string; nivel: number }[] = [];
      const andar = (bs: Baralho[], pai: string, nivel: number) => {
        for (const b of bs) {
          const nome = pai ? `${pai}::${b.nome}` : b.nome;
          if (!b.filtrado) saida.push({ id: b.id, nome, nivel });
          andar(b.filhos, nome, nivel + 1);
        }
      };
      andar(r.baralhos, "", 0);
      lista = saida;
    } catch (e) {
      erro = `Os baralhos não abriram: ${e instanceof Error ? e.message : e}`;
    }
  });

  function escolher(b: number | string) {
    caixa.close();
    onescolher(b);
  }
</script>

<dialog bind:this={caixa} class="folha" aria-labelledby="t-escolher" onclose={onfechar}
  onclick={(e) => { if (e.target === caixa) caixa.close(); }}>
  <div class="conteudo">
    <h2 id="t-escolher">{titulo}</h2>
    {#if erro}<p class="erro" role="alert">{erro}</p>{/if}
    <ul>
      {#each lista as b (b.id)}
        <li><button type="button" onclick={() => escolher(b.id)} style:--nivel={b.nivel}>{b.nome.split("::").at(-1)}</button></li>
      {/each}
    </ul>
    <form onsubmit={(e) => { e.preventDefault(); if (novo.trim()) escolher(novo.trim()); }}>
      <label for="baralho-novo" class="so-leitor">Novo baralho</label>
      <input id="baralho-novo" bind:value={novo} placeholder="Novo baralho (use :: para um subbaralho)" autocomplete="off" />
      <button type="submit" class="botao" disabled={!novo.trim()}>Criar</button>
    </form>
    <button type="button" class="botao cancelar" onclick={() => caixa.close()}>Cancelar</button>
  </div>
</dialog>

<style>
  .folha {
    width: min(460px, calc(100vw - 24px));
    max-height: calc(100dvh - 24px);
    padding: 0;
    border: 0;
    border-radius: var(--r-palco);
    background: var(--superficie);
    color: var(--tinta);
    box-shadow: var(--sombra-palco), 0 0 0 1px var(--linha);
  }
  .folha::backdrop { background: rgb(12 11 30 / 0.5); backdrop-filter: blur(3px); }
  .conteudo { display: grid; gap: var(--e3); padding: var(--e5); max-height: calc(100dvh - 24px); }
  h2 { margin: 0; font-size: var(--t1); }
  ul { list-style: none; margin: 0; padding: 0; overflow-y: auto; max-height: 50dvh; border-radius: var(--r-controle); box-shadow: inset 0 0 0 1px var(--linha); }
  li + li { border-top: 1px solid var(--linha); }
  ul button {
    width: 100%; min-height: 44px; border: 0; background: none; color: var(--tinta); font: inherit; text-align: left; cursor: pointer;
    padding: 10px 14px 10px calc(14px + var(--nivel) * 18px);
  }
  ul button:hover, ul button:focus-visible { background: var(--superficie-2); }
  form { display: flex; gap: var(--e2); }
  input {
    flex: 1; min-width: 0; min-height: 44px; font: inherit; font-size: max(1rem, var(--t0)); color: var(--tinta);
    background: var(--papel); border: 1px solid var(--linha-forte); border-radius: var(--r-controle); padding: 8px 12px;
  }
  .botao { min-height: 44px; }
  .erro { margin: 0; }
  @media (max-width: 35em) { .conteudo { padding: var(--e4); } }
</style>
