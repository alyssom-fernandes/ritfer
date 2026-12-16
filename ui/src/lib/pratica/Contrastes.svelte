<!--
  Contrastes gramaticais para brasileiros: escolher a forma certa numa frase, com a regra e o
  contraste depois da tentativa ("Por que errei?"). O erro vai para o banco de erros; o reparo
  traz outra frase do mesmo padrão até três acertos seguidos.
  Copyright (C) 2026 Alyssom Fernandes
  Licença: GNU AGPL-3.0-or-later
-->
<script lang="ts">
  import { onMount } from "svelte";
  import Exercicio from "./Exercicio.svelte";
  import Retorno from "./Retorno.svelte";
  import ExplicarIa from "./ExplicarIa.svelte";
  import { contrastes, embaralhar, type ItemContraste, type Padrao } from "./conteudo";
  import { acertoNoPadrao, errosPendentes, eventos, registrar, registrarErro } from "./armazem";

  let { padroes: pedidos = [], onvoltar, titulo = "Contrastes gramaticais" }: { padroes?: string[]; onvoltar: () => void; titulo?: string } = $props();

  let todos = $state<Padrao[]>([]);
  let pendentes = $state<Map<string, number>>(new Map());
  let vistos = new Set<string>();
  let fila = $state<{ p: Padrao; item: ItemContraste; opcoes: string[] }[]>([]);
  let i = $state(0);
  let escolha = $state<string | null>(null);
  let acertos = $state(0);
  let emSessao = $state(false);
  // confiança antes da resposta (opcional): "certeza e errou" é o erro que mais vale rever
  let certeza = $state(false);
  let certezas = $state({ n: 0, ok: 0 });

  onMount(async () => {
    todos = await contrastes();
    pendentes = new Map((await errosPendentes()).map((e) => [e.padrao, e.vezes]));
    vistos = new Set((await eventos({ tipo: "contraste" })).map((e) => e.item));
    if (pedidos.length) comecar(pedidos);
  });

  /** 8 frases: dos padrões pedidos, as nunca vistas primeiro, depois as outras, embaralhadas */
  function comecar(ids: string[]) {
    const ps = todos.filter((p) => ids.includes(p.id));
    const itens = ps.flatMap((p) => p.itens.map((item) => ({ p, item })));
    const novos = embaralhar(itens.filter((x) => !vistos.has(`${x.p.id}:${x.item.f}`)));
    const velhos = embaralhar(itens.filter((x) => vistos.has(`${x.p.id}:${x.item.f}`)));
    fila = [...novos, ...velhos].slice(0, 8).map((x) => ({ ...x, opcoes: embaralhar(x.item.o) }));
    i = 0; acertos = 0; escolha = null; emSessao = true; certeza = false; certezas = { n: 0, ok: 0 };
  }

  const atual = $derived(fila[i]);
  const certa = $derived(atual ? atual.item.o[atual.item.c] : "");
  const preenchida = (f: string, palavra: string) => f.replace("___", palavra === "—" ? "" : palavra).replace(/\s{2,}/g, " ").replace(/\s+([.,?!])/g, "$1");

  async function escolher(o: string) {
    if (escolha !== null || !atual) return;
    escolha = o;
    const ok = o === certa;
    const chave = `${atual.p.id}:${atual.item.f}`;
    await registrar({ tipo: "contraste", item: chave, ok, novo: !vistos.has(chave), ...(certeza ? { detalhe: { certeza: true } } : {}) });
    if (certeza) certezas = { n: certezas.n + 1, ok: certezas.ok + (ok ? 1 : 0) };
    vistos.add(chave);
    if (ok) {
      acertos++;
      await acertoNoPadrao(atual.p.id);
    } else {
      await registrarErro(atual.p.id, atual.p.titulo, { errado: preenchida(atual.item.f, o), certo: preenchida(atual.item.f, certa) });
    }
  }
  function proximo() { escolha = null; certeza = false; i++; }
  function tecla(e: KeyboardEvent) {
    if (!emSessao || !atual) return;
    const n = Number(e.key);
    if (escolha === null && n >= 1 && n <= atual.opcoes.length) { e.preventDefault(); escolher(atual.opcoes[n - 1]); }
    else if (escolha === null && (e.key === "c" || e.key === "C") && !e.ctrlKey && !e.metaKey && !e.altKey) { e.preventDefault(); certeza = !certeza; }
    else if (escolha !== null && e.key === "Enter") { e.preventDefault(); proximo(); }
  }
</script>

<svelte:window onkeydown={tecla} />

<Exercicio {titulo} dica="Escolha a forma que completa a frase. Depois da resposta aparece a regra e um contraste. Os erros vão para a lista de reparo, que traz outras frases do mesmo ponto até você acertar três seguidas." onvoltar={emSessao && !pedidos.length ? () => (emSessao = false) : onvoltar}
  voltar={emSessao && !pedidos.length ? "Contrastes" : "Praticar"} progresso={emSessao && atual ? `${i + 1} de ${fila.length}` : ""}>
  {#if !emSessao}
    <ul class="lista-padroes">
      {#each todos as p (p.id)}
        <li>
          <button class="padrao" onclick={() => comecar([p.id])}>
            <span class="nome">{p.titulo}</span>
            {#if pendentes.get(p.id)}<span class="pend">{pendentes.get(p.id)} erro{pendentes.get(p.id)! > 1 ? "s" : ""} para reparar</span>{/if}
          </button>
        </li>
      {/each}
    </ul>
    <button class="botao principal" onclick={() => comecar(todos.map((p) => p.id))} disabled={!todos.length}>Misturar todos</button>
  {:else if atual}
    <section class="bloco cartao-ex">
      <p class="tipo">{atual.p.titulo}</p>
      <p class="frase" lang="en">{#each atual.item.f.split("___") as parte, k (k)}{parte}{#if k === 0}<span class="lacuna" class:ok={escolha !== null}>{escolha !== null ? (certa === "—" ? "∅" : certa) : "___"}</span>{/if}{/each}</p>
      <button class="certeza" aria-pressed={certeza} disabled={escolha !== null} onclick={() => (certeza = !certeza)}
        title="Marque antes de responder quando tiver certeza (tecla C). Errar com certeza mostra o que mais vale rever.">{certeza ? "✓ Tenho certeza" : "Tenho certeza"}</button>
      <div class="opcoes" role="group" aria-label="Opções">
        {#each atual.opcoes as o, n (o)}
          <button class="botao opcao" class:certa={escolha !== null && o === certa} class:errada={escolha === o && o !== certa}
            disabled={escolha !== null} onclick={() => escolher(o)}><kbd>{n + 1}</kbd> {o === "—" ? "(nada)" : o}</button>
        {/each}
      </div>
      {#if escolha !== null}
        <Retorno estado={escolha === certa ? "certo" : "erro"} titulo={escolha === certa ? "Certo" : certeza ? "Errou com certeza: este vale rever" : "Ainda não"} acao={proximo} rotuloAcao="Próxima"
          anuncio={escolha === certa ? atual.item.e : `A forma certa é ${certa === "—" ? "nenhuma palavra" : certa}. ${atual.item.e}`}>
          <p>{atual.item.e}</p>
          {#if escolha !== certa}
            <p class="regra">{atual.p.regra}</p>
            <ul class="contraste" lang="en">{#each atual.p.contraste as c (c)}<li>{c}</li>{/each}</ul>
            <ExplicarIa frase={atual.item.f} certa={preenchida(atual.item.f, certa)} tentativa={preenchida(atual.item.f, escolha)} />
          {/if}
        </Retorno>
      {/if}
    </section>
  {:else}
    <section class="bloco fim">
      <h2>{acertos} de {fila.length} certas</h2>
      <p>{acertos === fila.length ? "Tudo certo nesta rodada." : "As erradas foram para a lista de reparo: elas voltam com outras frases do mesmo ponto."}</p>
      {#if certezas.n}<p class="calibra">Com certeza: {certezas.ok} de {certezas.n} certas.{certezas.ok < certezas.n ? " As certezas que falharam são as regras que você acha que sabe: leia de novo a regra delas." : " A sua certeza bateu."}</p>{/if}
      <div class="acoes">
        <button class="botao principal" onclick={() => comecar(pedidos.length ? pedidos : [...new Set(fila.map((x) => x.p.id))])}>Outra rodada</button>
        <button class="botao" onclick={onvoltar}>Voltar</button>
      </div>
    </section>
  {/if}
</Exercicio>

<style>
  .lista-padroes { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 260px), 1fr)); gap: var(--e2); }
  .padrao { width: 100%; text-align: left; font: inherit; color: var(--tinta); background: var(--superficie); border: 0; border-radius: var(--r-controle); box-shadow: var(--sombra-palco); padding: var(--e3) var(--e4); cursor: pointer; display: grid; gap: 2px; }
  .padrao:hover { background: var(--superficie-2); }
  .nome { font-weight: 650; }
  .pend { color: var(--nota-1-texto); font-size: var(--t-1); font-weight: 600; }
  .cartao-ex { gap: var(--e3); }
  .tipo { color: var(--grafite); font-weight: 600; }
  .frase { font-size: var(--t2); line-height: 1.4; margin: 0; max-width: none; }
  .lacuna { display: inline-block; min-width: 3.5em; border-bottom: 2px solid var(--marca); text-align: center; color: var(--marca); font-weight: 700; }
  .lacuna.ok { color: var(--nota-3-texto); border-color: var(--nota-3); }
  .opcoes { display: flex; flex-wrap: wrap; gap: var(--e2); }
  .opcao { font-size: var(--t1); }
  .opcao kbd { font-size: var(--t-1); color: var(--grafite); }
  .opcao.certa { box-shadow: inset 0 0 0 2px var(--nota-3); }
  .opcao.errada { box-shadow: inset 0 0 0 2px var(--nota-1); }
  .opcao:disabled { opacity: 1; cursor: default; }
  .regra, .contraste { margin: 0; }
  .certeza { justify-self: start; font: inherit; font-size: var(--t-1); font-weight: 600; border: 1px solid var(--linha-forte); background: var(--papel); color: var(--tinta); border-radius: 999px; padding: 6px 14px; min-height: 36px; cursor: pointer; }
  .certeza[aria-pressed="true"] { background: var(--marca); border-color: var(--marca); color: var(--marca-tinta); }
  .certeza:disabled { cursor: default; }
  .calibra { color: var(--grafite); }
  .regra { color: var(--tinta); }
  .contraste { padding-left: 1.2em; color: var(--grafite); }
  .fim .acoes { display: flex; gap: var(--e2); flex-wrap: wrap; }
</style>
