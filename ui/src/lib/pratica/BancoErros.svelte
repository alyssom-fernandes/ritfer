<!--
  Banco de erros: os pontos em que você erra, com quantas vezes, a última vez e exemplos do
  que escreveu. "Reparar" abre um exercício do mesmo ponto com frases novas; três acertos
  seguidos tiram o ponto da fila de reparo (ele continua aqui, como histórico).
  Copyright (C) 2026 Alyssom Fernandes
  Licença: GNU AGPL-3.0-or-later
-->
<script lang="ts">
  import { lingua } from "../lingua/atual.svelte";
  import { onMount } from "svelte";
  import Exercicio from "./Exercicio.svelte";
  import { erros, eventos, type ErroPadrao } from "./armazem";
  import { contrastes, sistema } from "./conteudo";
  import { explicacaoDoPadrao } from "./regras";

  let { onvoltar, onreparar }: { onvoltar: () => void; onreparar: (ex: string, arg?: string) => void } = $props();
  let lista = $state<ErroPadrao[]>([]);
  let comContraste = $state(new Set<string>());
  let comSistema = $state(new Set<string>());
  let regras = $state(new Map<string, string>());
  /** pontos em que a pessoa marcou "Tenho certeza" e errou (nos Contrastes): o erro que mais vale rever */
  let comCerteza = $state(new Map<string, number>());

  onMount(async () => {
    const [es, cs, si, evs] = await Promise.all([erros(), contrastes(), sistema(), eventos({ tipo: "contraste" })]);
    const certos = new Map<string, number>();
    for (const ev of evs) if (!ev.ok && ev.detalhe?.certeza) { const p = ev.item.split(":")[0]; certos.set(p, (certos.get(p) ?? 0) + 1); }
    comCerteza = certos;
    lista = es.sort((a, b) => Number(b.acertosDepois < 3) - Number(a.acertosDepois < 3) || (certos.get(b.padrao) ?? 0) - (certos.get(a.padrao) ?? 0) || b.vezes - a.vezes);
    comContraste = new Set(cs.map((c) => c.id));
    regras = new Map(cs.map((c) => [c.id, c.regra]));
    comSistema = new Set([...si.transformar, ...si.corrigir].map((x) => x.padrao));
  });
  const data = (ms: number) => new Date(ms).toLocaleDateString("pt-BR", { day: "numeric", month: "short" }).replace(/\.$/, "");
  function reparar(p: string) {
    if (comContraste.has(p)) onreparar("contrastes", p);
    else if (comSistema.has(p)) onreparar("sistema", p);
  }
</script>

<Exercicio titulo="Banco de erros" {onvoltar}
  dica="Cada linha é um ponto de gramática em que você errou, nos contrastes, nos exercícios de transformar e corrigir ou na escrita. O ponto sai da fila de reparo depois de três acertos seguidos.">
  {#if !lista.length}
    <div class="v-vazio"><i></i>
      <h2 class="v-pergunta">Nenhum erro guardado</h2>
      <p class="v-explica">Eles aparecem aqui quando você erra nos contrastes, em Transformar e corrigir ou na escrita.</p>
    </div>
    <button class="v-contorno" onclick={onvoltar}>Voltar</button>
  {:else}
    <div>
      <h2 class="v-pergunta">Erros que se repetem</h2>
      <p class="v-explica">Três acertos seguidos e o ponto sai da fila.</p>
    </div>
    <div class="v-secoes">
      {#each lista as e, n (e.padrao)}
        <details open={n === 0}>
          <summary><span>{e.rotulo}<em>{e.acertosDepois >= 3 ? "Resolvido" : `${e.vezes} ${e.vezes === 1 ? "erro" : "erros"}, ${e.acertosDepois} de 3 acertos seguidos`}</em></span></summary>
          <div class="dentro">
            {#if regras.get(e.padrao) ?? explicacaoDoPadrao(e.padrao)}<p class="regra">{regras.get(e.padrao) ?? explicacaoDoPadrao(e.padrao)}</p>{/if}
            {#if e.exemplos.length}
              <ul>
                {#each e.exemplos.slice(-3).reverse() as x (x.em)}<li lang={lingua.id}><s>{x.errado}</s><b>{x.certo}</b></li>{/each}
              </ul>
            {/if}
            <p class="v-credito">O último em {data(e.ultimo)}.{#if comCerteza.get(e.padrao)}{" "}{comCerteza.get(e.padrao) === 1 ? "Uma vez você tinha" : `Em ${comCerteza.get(e.padrao)} vezes você tinha`} certeza: vale rever primeiro.{/if}</p>
            {#if comContraste.has(e.padrao) || comSistema.has(e.padrao)}
              <button class={e.acertosDepois < 3 ? "v-grande" : "v-contorno"} onclick={() => reparar(e.padrao)}>Treinar este ponto</button>
            {/if}
          </div>
        </details>
      {/each}
    </div>
  {/if}
</Exercicio>

<style>
  .v-secoes { border-top: 1px solid var(--linha); }
  .dentro { display: grid; gap: 14px; padding-bottom: 20px; }
  .regra { margin: 0; font-size: 1.03125rem; line-height: 1.5; }
  ul { list-style: none; margin: 0; padding: 0; }
  li { padding: 10px 0; display: grid; gap: 2px; border-top: 1px solid var(--linha); font-size: 1.0625rem; line-height: 1.4; }
  s { color: var(--grafite); }
  b { font-weight: 660; }
</style>
