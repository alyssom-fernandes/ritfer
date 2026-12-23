<!--
  Escolher um baralho (o "Mudar baralho" do navegador do Anki): a lista dos baralhos normais
  e um nome novo, que cria o baralho. Os filtrados não aparecem: no Anki também não recebem
  cartões por aqui. Com `ontopo`, escolhe onde pôr um baralho: sem nome novo, sem ele mesmo nem os de
  dentro dele (`fora`). Esc fecha.
-->
<script lang="ts">
  import { onMount } from "svelte";
  import Folha from "./Folha.svelte";
  import { nucleo, type Baralho } from "./nucleo";

  let { titulo, onescolher, onfechar, fora = [], ontopo }: {
    titulo: string;
    /** o id de um baralho da lista ou o nome de um novo */
    onescolher: (baralho: number | string) => void;
    onfechar: () => void;
    fora?: number[];
    /** tirar de dentro de outro */
    ontopo?: () => void;
  } = $props();

  let lista = $state<{ id: number; nome: string; nivel: number; total: number }[]>([]);
  let novo = $state("");
  let erro = $state("");

  onMount(async () => {
    try {
      const r = await nucleo.baralhos();
      const saida: { id: number; nome: string; nivel: number; total: number }[] = [];
      const andar = (bs: Baralho[], pai: string, nivel: number) => {
        for (const b of bs) {
          const nome = pai ? `${pai}::${b.nome}` : b.nome;
          if (!b.filtrado) saida.push({ id: b.id, nome, nivel, total: b.total });
          andar(b.filhos, nome, nivel + 1);
        }
      };
      andar(r.baralhos, "", 0);
      lista = saida;
    } catch (e) {
      erro = `Os baralhos não abriram: ${e instanceof Error ? e.message : e}`;
    }
  });

  const existe = $derived(lista.some((b) => b.nome === novo.trim()));
</script>

<Folha {titulo} {onfechar}>
  {#if erro}<p class="v-erro" role="alert">{erro}</p>{/if}
  <ul class="v-linhas">
    {#if ontopo}<li><button type="button" onclick={ontopo}><span>Fora de qualquer baralho</span></button></li>{/if}
    {#each lista.filter((b) => !fora.includes(b.id)) as b (b.id)}
      <li style:padding-left="{b.nivel * 20}px"><button type="button" onclick={() => onescolher(b.id)}><span>{b.nome.split("::").at(-1)}</span><small>{b.total.toLocaleString("pt-BR")} {b.total === 1 ? "cartão" : "cartões"}</small></button></li>
    {/each}
  </ul>
  {#if !ontopo}
    <form id="form-mover" onsubmit={(e) => { e.preventDefault(); if (novo.trim()) onescolher(novo.trim()); }}>
      <label class="v-campo"><span>Ou um baralho novo</span>
        <input bind:value={novo} placeholder="Viagem" autocomplete="off" />
        {#if existe}<small class="v-apoio">Esse baralho já existe: os cartões vão para ele.</small>{/if}</label>
    </form>
  {/if}
  {#snippet rodape()}{#if novo.trim()}<button type="submit" form="form-mover" class="v-grande">Mover para {novo.trim()}</button>{/if}{/snippet}
</Folha>
