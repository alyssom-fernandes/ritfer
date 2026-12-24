<!--
  Escolher um baralho (o "Mudar baralho" do navegador do Anki): a lista dos baralhos normais
  e um nome novo, que cria o baralho. Os filtrados não aparecem: no Anki também não recebem
  cartões por aqui. Com `ontopo`, escolhe onde pôr um baralho: sem nome novo, sem ele mesmo nem os de
  dentro dele (`fora`). O foco começa no primeiro destino; setas, Home, End e a primeira letra andam. Esc fecha.
-->
<script lang="ts">
  import { onMount, tick } from "svelte";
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
      // no toque, o anel de foco só confundiria
      if (matchMedia("(hover: hover)").matches) { await tick(); destinos()[0]?.focus(); }
    } catch (e) {
      erro = `Os baralhos não abriram: ${e instanceof Error ? e.message : e}`;
    }
  });

  let caixa = $state<HTMLUListElement>();
  const destinos = () => [...(caixa?.querySelectorAll<HTMLButtonElement>("button") ?? [])];
  const semAcento = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
  function andarNaLista(e: KeyboardEvent) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const d = destinos(), i = d.indexOf(document.activeElement as HTMLButtonElement);
    let para: HTMLButtonElement | undefined;
    if (e.key === "ArrowDown") para = d[Math.min(d.length - 1, i + 1)];
    else if (e.key === "ArrowUp") para = d[Math.max(0, i - 1)];
    else if (e.key === "Home") para = d[0];
    else if (e.key === "End") para = d.at(-1);
    else if (/^[\p{L}\p{N}]$/u.test(e.key)) para = [...d.slice(i + 1), ...d.slice(0, i + 1)].find((b) => semAcento(b.innerText).startsWith(semAcento(e.key)));
    if (!para) return;
    e.preventDefault(); e.stopPropagation(); para.focus();
  }
  const existe = $derived(lista.some((b) => b.nome === novo.trim()));
</script>

<Folha {titulo} {onfechar}>
  {#if erro}<p class="v-erro" role="alert">{erro}</p>{/if}
  <!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
  <ul class="v-linhas" bind:this={caixa} onkeydown={andarNaLista}>
    {#if ontopo}<li><button type="button" onclick={ontopo}><span>Como matéria separada</span></button></li>{/if}
    {#each lista.filter((b) => !fora.includes(b.id)) as b (b.id)}
      <li style:padding-left="{b.nivel * 20}px"><button type="button" onclick={() => onescolher(b.id)}><span>{b.nome.split("::").at(-1)}</span><small>{b.total.toLocaleString("pt-BR")} {b.total === 1 ? "cartão" : "cartões"}</small></button></li>
    {/each}
  </ul>
  {#if !ontopo}
    <form id="form-mover" onsubmit={(e) => { e.preventDefault(); if (novo.trim()) onescolher(novo.trim()); }}>
      <label class="v-campo"><span>Ou uma matéria nova</span>
        <input bind:value={novo} placeholder="Viagem" autocomplete="off" />
        {#if existe}<small class="v-apoio">Já existe: os cartões vão para lá.</small>{/if}</label>
    </form>
  {/if}
  {#snippet rodape()}{#if novo.trim()}<button type="submit" form="form-mover" class="v-grande">Mover para {novo.trim()}</button>{/if}{/snippet}
</Folha>
