<!--
  Ajustes, Dados e backups: um botão só para as três conferências do Anki (o banco, os arquivos de imagem e som, e os
  cartões que ficaram sem pergunta), cada resultado com o que dá para fazer ali mesmo.
  Copyright (C) 2026 Alyssom Fernandes
  Licença: GNU AGPL-3.0-or-later
-->
<script lang="ts">
  import { avisar, aviso } from "../desfazer.svelte";
  import { nucleo, type RelatorioMidia } from "../nucleo";

  let { ocupado = false, onver, onmudou }: {
    /** outra coisa mexe na coleção (um backup, a sincronização) */
    ocupado?: boolean;
    /** abre a busca de Matérias com esta consulta */
    onver?: (consulta: string) => void;
    /** algo foi consertado ou excluído: relê os números, sem sair desta tela */
    onmudou?: () => void;
  } = $props();

  type Vazios = Awaited<ReturnType<typeof nucleo.cartoesVazios>>;
  let fase = $state<"" | "banco" | "midia" | "vazios">("");
  let banco = $state.raw<string[] | null>(null);
  let midia = $state.raw<RelatorioMidia | null>(null);
  let vazios = $state.raw<Vazios | null>(null);
  let erro = $state("");
  /** quantos arquivos foram para a lixeira agora; -1: já havia algo nela */
  let naLixeira = $state(0);
  let apagar = $state(false);
  let agindo = $state(false);

  const FASES = { banco: "Verificando o banco…", midia: "Verificando imagens e sons…", vazios: "Procurando cartões vazios…" };
  const n = new Intl.NumberFormat("pt-BR");
  const conta = (q: number, um: string, varios: string) => `${n.format(q)} ${q === 1 ? um : varios}`;

  async function verificar() {
    if (fase) return;
    erro = ""; banco = null; midia = null; vazios = null; apagar = false;
    try {
      fase = "banco"; banco = (await nucleo.verificarBanco()).problemas;
      fase = "midia"; midia = await nucleo.verificarMidia(); naLixeira = midia.tem_lixeira ? -1 : 0;
      fase = "vazios"; vazios = await nucleo.cartoesVazios();
      if (banco.length) onmudou?.();
    } catch (e) {
      erro = `A verificação parou: ${e instanceof Error ? e.message : e}`;
    } finally {
      fase = "";
    }
  }
  /** uma ação por vez; o erro aparece no lugar do resultado */
  async function agir(fazer: () => Promise<void>) {
    if (agindo) return;
    agindo = true; erro = "";
    try { await fazer(); } catch (e) { erro = `Não deu certo: ${e instanceof Error ? e.message : e}`; } finally { agindo = false; }
  }
  const relerMidia = async () => { midia = await nucleo.verificarMidia(); if (!midia.tem_lixeira) naLixeira = 0; };
  const paraLixeira = () => agir(async () => { naLixeira = (await nucleo.midiaLixeira(midia!.sem_uso)).arquivos; await relerMidia(); });
  const restaurar = () => agir(async () => { await nucleo.midiaLixeiraRestaurar(); await relerMidia(); });
  const esvaziar = () => agir(async () => { await nucleo.midiaLixeiraEsvaziar(); apagar = false; await relerMidia(); });
  const excluirVazios = () => agir(async () => {
    const r = await nucleo.cartoesVaziosExcluir(vazios!.notas.flatMap((x) => x.card_ids));
    avisar(`${conta(r.cartoes, "cartão vazio excluído", "cartões vazios excluídos")}.`);
    vazios = await nucleo.cartoesVazios(); onmudou?.();
  });
  // desfeita a exclusão, os vazios voltam à lista
  $effect(() => { if (aviso.mudou) void nucleo.cartoesVazios().then((v) => { if (vazios) vazios = v; }, () => {}); });
  const ids = $derived(vazios?.notas.flatMap((x) => x.card_ids) ?? []);
</script>

<section class="bloco verificar" aria-labelledby="t-verificar" id="aj-verificar">
  <h2 id="t-verificar">Verificar a coleção</h2>
  <p class="linha-estado">Conserta o banco e acha arquivos perdidos e cartões vazios. Antes, faz um backup.</p>
  <div class="acoes">
    <button class={banco && !fase ? "" : "primario"} onclick={verificar} disabled={!!fase || ocupado}>{fase ? FASES[fase] : banco ? "Verificar de novo" : "Verificar agora"}</button>
  </div>
  <div role="status" class="so-leitor">{fase ? FASES[fase] : vazios ? "Verificação pronta." : ""}</div>
  {#if erro}<div class="quadro ruim" role="alert"><p>{erro}</p></div>{/if}
  {#if banco}
    <ul class="resultados">
      <li>
        <strong>Banco</strong>
        <div>
          {#if banco.length}
            <span>{conta(banco.length, "problema consertado", "problemas consertados")}</span>
            <div class="botoes">{@render quais(banco)}</div>
          {:else}<span>Sem problemas</span>{/if}
        </div>
      </li>
      {#if midia}
        <li>
          <strong>Imagens e sons</strong>
          {#if !midia.faltando.length && !midia.sem_uso.length && !midia.tem_lixeira}<div><span>Tudo no lugar</span></div>{/if}
          {#if midia.faltando.length}
            <div>
              <span>{conta(midia.faltando.length, "arquivo faltando", "arquivos faltando")} em {conta(midia.notas_faltando.length, "nota", "notas")}</span>
              <div class="botoes">
                {@render quais(midia.faltando)}
                {#if onver}<button class="discreto" onclick={() => onver(`nid:${midia!.notas_faltando.join(",")}`)}>Abrir os cartões</button>{/if}
              </div>
            </div>
          {/if}
          {#if midia.sem_uso.length}
            <div>
              <span>{conta(midia.sem_uso.length, "arquivo sem uso", "arquivos sem uso")}</span>
              <div class="botoes">
                {@render quais(midia.sem_uso)}
                <button class="discreto" onclick={paraLixeira} disabled={agindo}>Mandar para a lixeira</button>
              </div>
            </div>
          {/if}
          {#if midia.tem_lixeira}
            <div>
              <span>{apagar ? "Os arquivos da lixeira somem de vez." : naLixeira > 0 ? `${conta(naLixeira, "arquivo", "arquivos")} na lixeira` : "Há arquivos na lixeira"}</span>
              <div class="botoes">
                {#if apagar}
                  <button class="discreto" onclick={() => (apagar = false)}>Cancelar</button>
                  <button class="perigo" onclick={esvaziar} disabled={agindo}>Apagar mesmo</button>
                {:else}
                  <button class="discreto" onclick={restaurar} disabled={agindo}>Restaurar</button>
                  <button class="discreto" onclick={() => (apagar = true)} disabled={agindo}>Esvaziar a lixeira</button>
                {/if}
              </div>
            </div>
          {/if}
        </li>
      {/if}
      {#if vazios}
        <li>
          <strong>Cartões vazios</strong>
          <div>
            {#if vazios.cartoes}
              <span>{conta(vazios.cartoes, "cartão sem pergunta", "cartões sem pergunta")}</span>
              <div class="botoes">
                {#if onver}<button class="discreto" onclick={() => onver(`cid:${ids.join(",")}`)}>Abrir os cartões</button>{/if}
                <button class="discreto" onclick={excluirVazios} disabled={agindo}>{vazios.cartoes === 1 ? "Excluir" : `Excluir os ${n.format(vazios.cartoes)}`}</button>
              </div>
            {:else}<span>Nenhum</span>{/if}
          </div>
        </li>
      {/if}
    </ul>
  {/if}
</section>

{#snippet quais(lista: string[])}
  <details><summary>Ver quais</summary><ul>{#each lista.slice(0, 1000) as x, i (i)}<li>{x}</li>{/each}{#if lista.length > 1000}<li>e mais {n.format(lista.length - 1000)}</li>{/if}</ul></details>
{/snippet}

<style>
  .resultados { list-style: none; margin: 6px 0 0; padding: 0; }
  /* o que se verificou de um lado, o que se achou do outro */
  .resultados > li { display: grid; grid-template-columns: 9.5em minmax(0, 1fr); gap: 0 14px; padding: 6px 0; border-top: 1px solid var(--linha); }
  .resultados > li > div { grid-column: 2; }
  .resultados strong { padding: 11px 0; font-size: 1rem; font-weight: 680; line-height: 1.4; }
  .resultados span { display: inline-block; margin-right: 18px; padding: 11px 0; font-size: 1rem; line-height: 1.4; color: var(--grafite); }
  .botoes { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 20px; margin: -6px 0 4px -2px; }
  details { margin-left: 2px; font-size: 0.9375rem; color: var(--grafite); }
  details[open] { flex-basis: 100%; order: 9; }
  summary { display: inline-flex; align-items: center; min-height: 44px; color: var(--tinta); font-weight: 620; text-decoration: underline; text-decoration-color: var(--ritmo); text-underline-offset: 4px; cursor: pointer; list-style: none; }
  summary::-webkit-details-marker { display: none; }
  details ul { max-height: 240px; margin: 0 0 8px; padding: 0 0 0 18px; overflow-y: auto; overflow-wrap: anywhere; line-height: 1.5; }
  @media (max-width: 30em) {
    .resultados > li { grid-template-columns: minmax(0, 1fr); padding: 10px 0; }
    .resultados > li > div { grid-column: 1; }
    .resultados strong { padding: 0; }
    .resultados span { padding: 5px 0; }
  }
</style>
