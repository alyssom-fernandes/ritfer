<!--
  O cartão escolhido na tabela, ao lado dela: a pergunta (um clique vira), quando volta, as últimas respostas e o que
  se faz com ele. "Editar" troca o cartão pelos campos, no mesmo lugar.
  Copyright (C) 2026 Alyssom Fernandes
  Licença: GNU AGPL-3.0-or-later
-->
<script lang="ts">
  import { untrack } from "svelte";
  import EditarNota from "./EditarNota.svelte";
  import Icone from "./Icone.svelte";
  import type { Acao } from "./MenuContexto.svelte";
  import { nucleo, type Cartao, type CartaoInfo } from "./nucleo";
  import Monte from "./Monte.svelte";
  import PalcoCartao from "./PalcoCartao.svelte";
  let { id, porNota = false, varios = 1, quando, acoes, editando = false, revelado = $bindable(false), vez = 0, onpronto, onsalvou, onexcluir }: {
    id: number;
    porNota?: boolean;
    /** quantos estão escolhidos: com mais de um, o painel é do grupo */
    varios?: number;
    /** "Volta em 5 dias" */
    quando: string;
    acoes: Acao[];
    editando?: boolean;
    revelado?: boolean;
    /** cresce quando o cartão pode ter mudado */
    vez?: number;
    onpronto: () => void;
    onsalvou: (mudou: boolean) => void;
    onexcluir: (note_id: number) => void;
  } = $props();
  let cartao = $state.raw<Cartao | null>(null);
  let info = $state.raw<CartaoInfo | null>(null);
  let falhou = $state(false);
  let pedido = 0;
  // andar depressa com as setas não monta um cartão por linha: espera a pessoa parar
  $effect(() => {
    const alvo = id, nota = porNota, meu = ++pedido;
    void vez;
    const espera = setTimeout(async () => {
      try {
        const [c, i] = await Promise.all([nucleo.filaEscuta("busca", 1, `${nota ? "nid" : "cid"}:${alvo}`), nota ? null : nucleo.cartaoInfo(alvo).catch(() => null)]);
        if (meu !== pedido) return;
        const x = c.cartoes[0];
        cartao = x ? { id: x.id, fila: "revisao", frente: x.frente, verso: x.verso, css: x.css ?? "", rotulos: [], digitar: null } : null; info = i; revelado = false; falhou = false;
      } catch { if (meu === pedido) { cartao = null; info = null; falhou = true; } }
    }, untrack(() => cartao) ? 70 : 0);
    return () => clearTimeout(espera);
  });
  const NOTAS = ["", "De novo", "Difícil", "Bom", "Fácil"], GIRO = [0, 14, 7, 3, 0];
  const dia = new Intl.DateTimeFormat("pt-BR", { day: "numeric", month: "short" });
  const ultimas = $derived((info?.historico ?? []).filter((h) => h.nota > 0).slice(0, 4).reverse());
</script>

<aside class="lado" aria-label="O cartão escolhido">
  {#if editando}
    {#key id}<EditarNota aoLado alvo={porNota ? { note_id: id } : { card_id: id }} onfechar={onpronto} {onsalvou} {onexcluir} />{/key}
  {:else if varios > 1}
    <div class="grupo"><Monte n={varios} max={24} /><p>{varios.toLocaleString("pt-BR")} cartões</p></div>
    {@render botoes()}
  {:else}
    <div class="mesinha">
      {#if cartao}{#key cartao.id}<PalcoCartao {cartao} {revelado} cheio ontocar={() => (revelado = !revelado)} />{/key}
      {:else if falhou}<p class="v-apoio">O cartão não abriu.</p>{/if}
    </div>
    <p class="quando">{quando}{#if info?.revisoes}<span>{info.revisoes} {info.revisoes === 1 ? "resposta" : "respostas"}{info.lapsos ? `, ${info.lapsos} ${info.lapsos === 1 ? "erro" : "erros"}` : ""}</span>{/if}</p>
    {#if ultimas.length}
      <ul class="ultimas" aria-label="Últimas respostas">
        {#each ultimas as h (h.quando_ms)}<li><i style:background="var(--nota-{h.nota})" style:transform="rotate({GIRO[h.nota]}deg)" aria-hidden="true"></i><b>{NOTAS[h.nota]}</b><small>{dia.format(h.quando_ms).replace(/ de |\.$/g, " ").trim()}</small></li>{/each}
      </ul>
    {/if}
    {@render botoes()}
  {/if}
</aside>

{#snippet botoes()}
  <div class="acoes">
    {#each acoes as a (a.nome)}<button class:perigo={a.perigo} onclick={a.fazer}><Icone nome={a.icone} tamanho={18} /><span>{a.nome}</span>{#if a.tecla}<kbd>{a.tecla}</kbd>{/if}</button>{/each}
  </div>
{/snippet}

<style>
  /* 10 px de cada lado: o fundo de quem está sob o mouse passa do texto sem fazer o painel rolar de lado */
  .lado { min-height: 0; overflow-y: auto; margin: 0 -10px; padding: 0 10px 24px; }
  .mesinha { height: clamp(220px, 36vh, 420px); display: grid; }
  .mesinha > :global(.palco) { height: 100%; }
  .grupo { padding: 8px 6px 0; }
  .grupo :global(.monte) { --e: 5px; --v: 3px; --fio: var(--peca); }
  .grupo p { margin: 20px 0 0; font-size: min(2.125rem, 10.63vw); line-height: 1.05; font-weight: 740; font-stretch: 108%; letter-spacing: -0.02em; }
  .quando { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 2px 16px; margin: 18px 0 0; font-size: 1rem; font-weight: 640; }
  .quando span { font-weight: 500; color: var(--grafite); }
  .ultimas { list-style: none; display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 8px; margin: 14px 0 0; padding: 0; }
  .ultimas li { display: grid; justify-items: start; }
  .ultimas i { width: 12px; height: 17px; margin: 2px 0 8px 2px; border-radius: 3px; }
  .ultimas b { font-size: 0.875rem; font-weight: 640; }
  .ultimas small { font-size: 0.8125rem; color: var(--grafite); }
  .acoes { display: grid; gap: 1px; margin: 18px -10px 0; }
  .acoes button { min-height: 38px; display: flex; align-items: center; gap: 11px; padding: 0 10px; border: 0; border-radius: 8px; background: none; color: var(--tinta); font: inherit; font-size: 0.9375rem; font-weight: 580; text-align: left; cursor: pointer; }
  .acoes button > :global(.icone) { color: var(--grafite); }
  .acoes button:hover { background: var(--ritmo-suave); }
  .acoes button:active { background: var(--superficie-2); }
  .acoes .perigo, .acoes .perigo > :global(.icone) { color: var(--erro); }
  .acoes kbd { margin-left: auto; }
  @media (pointer: coarse) { .acoes button { min-height: 44px; } }
</style>
