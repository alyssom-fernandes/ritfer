<!--
  Banco de erros: os pontos em que você erra, com quantas vezes, a última vez e exemplos do
  que escreveu. "Reparar" abre um exercício do mesmo ponto com frases novas; três acertos
  seguidos tiram o ponto da fila de reparo (ele continua aqui, como histórico).
  Copyright (C) 2026 Alyssom Fernandes
  Licença: GNU AGPL-3.0-or-later
-->
<script lang="ts">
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
    <section class="bloco"><p>Nenhum erro guardado ainda. Eles aparecem aqui quando você erra nos contrastes, em Transformar e corrigir ou na escrita.</p></section>
  {:else}
    <ul class="lista">
      {#each lista as e (e.padrao)}
        <li class="bloco" class:resolvido={e.acertosDepois >= 3}>
          <div class="cabeca">
            <h2>{e.rotulo}</h2>
            <span class="estado">{e.acertosDepois >= 3 ? "Reparado" : `${e.acertosDepois} de 3 acertos seguidos`}</span>
          </div>
          <p>{e.vezes} {e.vezes === 1 ? "erro" : "erros"}, o último em {data(e.ultimo)}.{#if comCerteza.get(e.padrao)}{" "}<strong class="certeza">{comCerteza.get(e.padrao) === 1 ? "Uma vez" : `${comCerteza.get(e.padrao)} vezes`} com certeza: vale rever primeiro.</strong>{/if}</p>
          {#if regras.get(e.padrao) ?? explicacaoDoPadrao(e.padrao)}<p class="regra">{regras.get(e.padrao) ?? explicacaoDoPadrao(e.padrao)}</p>{/if}
          {#if e.exemplos.length}
            <ul class="exemplos">
              {#each e.exemplos.slice(-3).reverse() as x (x.em)}<li lang="en"><s>{x.errado}</s> → {x.certo}</li>{/each}
            </ul>
          {/if}
          {#if comContraste.has(e.padrao) || comSistema.has(e.padrao)}
            <button class="botao" class:principal={e.acertosDepois < 3} onclick={() => reparar(e.padrao)}>Reparar</button>
          {/if}
        </li>
      {/each}
    </ul>
  {/if}
</Exercicio>

<style>
  .lista { list-style: none; padding: 0; margin: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 340px), 1fr)); gap: var(--e3); }
  .cabeca { display: flex; justify-content: space-between; gap: var(--e2); align-items: baseline; flex-wrap: wrap; }
  .cabeca h2 { margin: 0; font-size: var(--t1); }
  .estado { color: var(--grafite); font-size: var(--t-1); font-weight: 600; }
  .resolvido .estado { color: var(--nota-3-texto); }
  .regra { color: var(--tinta) !important; }
  .exemplos { margin: 0; padding-left: 1.2em; display: grid; gap: 2px; font-size: var(--t-1); }
  .exemplos s { color: var(--nota-1-texto); }
  .bloco > .botao { justify-self: start; margin-top: var(--e2); }
  .certeza { color: var(--erro-texto); }
</style>
