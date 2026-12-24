<!--
  Contrastes gramaticais para brasileiros: escolher a forma certa numa frase, com a regra e o
  contraste depois da tentativa ("Por que errei?"). O erro vai para o banco de erros; o reparo
  traz outra frase do mesmo padrão até três acertos seguidos.
  Copyright (C) 2026 Alyssom Fernandes
  Licença: GNU AGPL-3.0-or-later
-->
<script lang="ts">
  import { lingua } from "../lingua/atual.svelte";
  import Mesa from "./Mesa.svelte";
  import Certeza from "./Certeza.svelte";
  import Fim from "./Fim.svelte";
  import { onDestroy, onMount } from "svelte";
  import { ouvirFala } from "../lingua/tocador";
  import Som from "../lingua/exercicios/Som.svelte";
  import { teclado } from "../lingua/exercicios/tela";
  import { parar } from "./audio";
  import { semSom } from "./semSom.svelte";
  import Exercicio from "./Exercicio.svelte";
  import ExplicarIa from "./ExplicarIa.svelte";
  import NaLingua from "../lingua/NaLingua.svelte";
  import { chaveContraste, completar, contrastes, embaralhar, type Contraste as Padrao, type ItemEscolha } from "./conteudo";
  import { acertoNoPadrao, errosPendentes, eventos, registrar, registrarErro } from "./armazem";

  let { padroes: pedidos = [], onvoltar, titulo = "Contrastes gramaticais" }: { padroes?: string[]; onvoltar: () => void; titulo?: string } = $props();

  let todos = $state<Padrao[]>([]);
  let pendentes = $state<Map<string, number>>(new Map());
  let vistos = new Set<string>();
  let fila = $state<{ p: Padrao; item: ItemEscolha; opcoes: string[] }[]>([]);
  let i = $state(0);
  let escolha = $state<string | null>(null);
  let acertos = $state(0);
  /** as frases que escaparam, para reler no fim da rodada */
  let erradas = $state<string[]>([]);
  let emSessao = $state(false);
  // confiança antes da resposta (opcional): "certeza e errou" é o erro que mais vale rever
  let certeza = $state(false);
  let certezas = $state({ n: 0, ok: 0 });
  /** a frase em português, a pedido, antes de responder (depois, ela aparece sempre) */
  let verPt = $state(false);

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
    const novos = embaralhar(itens.filter((x) => !vistos.has(chaveContraste(x.p, x.item))));
    const velhos = embaralhar(itens.filter((x) => vistos.has(chaveContraste(x.p, x.item))));
    fila = [...novos, ...velhos].slice(0, 8).map((x) => ({ ...x, opcoes: embaralhar(x.item.o) }));
    i = 0; acertos = 0; erradas = []; escolha = null; emSessao = true; certeza = false; verPt = false; certezas = { n: 0, ok: 0 };
  }

  const atual = $derived(fila[i]);
  const certa = $derived(atual ? atual.item.o[atual.item.c] : "");
  const preenchida = (f: string | undefined, palavra: string) => completar(f ?? "", palavra);
  /** a frase em volta da lacuna; a resposta no começo da frase ganha maiúscula */
  const pedacos = (f: string | undefined, o?: string) => { const [antes, ...resto] = (f ?? "").split("___"), cheia = o === undefined ? "" : completar(f ?? "", o); return { antes, depois: resto.join("___"), meio: o === undefined ? "" : cheia.slice(antes.length, cheia.length - resto.join("___").length) || o }; };

  /** a frase certa em voz alta: sozinha ao responder, e de novo no botão ou no Espaço */
  const tocar = async (sozinho = false) => { if (!atual) return; const t = preenchida(atual.item.f, certa), chaveSom = atual.item.a; if (!(await ouvirFala(chaveSom, t).catch(() => false)) && sozinho) semSom.limpar(); };
  onDestroy(parar);
  async function escolher(o: string) {
    if (escolha !== null || !atual) return;
    escolha = o;
    void tocar(true);
    const ok = o === certa;
    const chave = chaveContraste(atual.p, atual.item);
    await registrar({ tipo: "contraste", item: chave, ok, novo: !vistos.has(chave), ...(certeza ? { detalhe: { certeza: true } } : {}) });
    if (certeza) certezas = { n: certezas.n + 1, ok: certezas.ok + (ok ? 1 : 0) };
    vistos.add(chave);
    if (ok) {
      acertos++;
      await acertoNoPadrao(atual.p.id);
    } else {
      erradas = [...erradas, preenchida(atual.item.f, certa)];
      await registrarErro(atual.p.id, atual.p.titulo, { errado: preenchida(atual.item.f, o), certo: preenchida(atual.item.f, certa) });
    }
  }
  function proximo() { parar(); semSom.limpar(); escolha = null; certeza = false; verPt = false; i++; }
  function tecla(e: KeyboardEvent) {
    if (!emSessao || !atual) return;
    if (escolha !== null) return teclado(e, { espaco: () => void tocar(), enter: proximo });
    const n = Number(e.key);
    if (n >= 1 && n <= atual.opcoes.length) { e.preventDefault(); escolher(atual.opcoes[n - 1]); }
    else if ((e.key === "c" || e.key === "C") && !e.ctrlKey && !e.metaKey && !e.altKey) { e.preventDefault(); certeza = !certeza; }
  }
</script>

<svelte:window onkeydown={tecla} />

<Exercicio {titulo} dica="Escolha a forma que completa a frase. Depois da resposta aparece a regra e um contraste. Os erros vão para a lista de reparo, que traz outras frases do mesmo ponto até você acertar três seguidas." onvoltar={emSessao && !pedidos.length ? () => (emSessao = false) : onvoltar}
  voltar={emSessao && !pedidos.length ? "Pontos" : "Praticar"} progresso={emSessao && atual ? `${i + 1} de ${fila.length}` : ""}>
  {#if !emSessao}
    <div>
      <h2 class="v-pergunta">Que ponto você quer treinar?</h2>
      <p class="v-explica">Onde o português mais puxa para o erro.</p>
    </div>
    <button class="v-grande" onclick={() => comecar(todos.map((p) => p.id))} disabled={!todos.length}>Misturar todos</button>
    <ul class="v-linhas">
      {#each todos as p (p.id)}
        <li><button onclick={() => comecar([p.id])}><span>{p.titulo}</span>{#if pendentes.get(p.id)}<small>{pendentes.get(p.id)} para refazer</small>{/if}</button></li>
      {/each}
    </ul>
  {:else if atual}
    <Mesa retorno={escolha !== null ? { estado: escolha === certa ? "certo" : "quase", titulo: escolha === certa ? "Certo" : certeza ? "Você tinha certeza: este vale rever" : `Você marcou ${escolha === "—" ? "nada" : `“${escolha}”`}`, anuncio: escolha === certa ? atual.item.e : `A forma certa é ${certa === "—" ? "nenhuma palavra" : certa}. ${atual.item.e}`, acao: proximo, rotulo: i + 1 >= fila.length ? "Ver o resultado" : "Próxima" } : null}>
      {#snippet frente()}
        <p class="v-frase" lang={lingua.id}><NaLingua t={pedacos(atual.item.f).antes} /><span class="lacuna"></span><NaLingua t={pedacos(atual.item.f).depois} /></p>
        <!-- o nome do ponto não aparece aqui: "for, since e ago" já dizia o que estava em jogo -->
        {#if atual.item.pista}<p class="v-traducao">{atual.item.pista}</p>{/if}
        {#if verPt}<p class="v-traducao em-pt" role="status">{atual.item.pt}</p>
        {:else}<button class="v-elo" onclick={() => (verPt = true)}>Em português</button>{/if}
      {/snippet}
      {#snippet verso()}
        <p class="v-frase" lang={lingua.id}>{#if certa === "—"}<NaLingua t={pedacos(atual.item.f).antes} /><b>∅</b><NaLingua t={pedacos(atual.item.f).depois} />{:else}{@const x = pedacos(atual.item.f, certa)}<NaLingua t={x.antes} /><b><NaLingua t={x.meio} /></b><NaLingua t={x.depois} />{/if}</p>
        <p class="v-traducao">{atual.item.pt}</p>
        <p class="porque">{atual.item.e}</p>
        {#if escolha !== certa}
          <p class="v-credito">{atual.p.regra}</p>
          <ul class="contraste" lang={lingua.id}>{#each atual.p.contraste as c, n (n)}<li>{#if n}<NaLingua t={c} />{:else}<s><NaLingua t={c} /></s>{/if}</li>{/each}</ul>
        {/if}
      {/snippet}
      {#snippet pe()}
        <div class="v-ops curtas" class:tres={atual.opcoes.length > 2 || atual.opcoes.some((o) => o.length > 11)} role="group" aria-label="Opções">
          {#each atual.opcoes as o, n (o)}<button lang={o === "—" ? "pt-BR" : lingua.id} onclick={() => escolher(o)}><kbd>{n + 1}</kbd>{o === "—" ? "nada" : o}</button>{/each}
        </div>
        <Certeza bind:certeza semTecla />
      {/snippet}
      {#snippet extra()}<Som ontocar={() => tocar()} rotulo="Ouvir a frase" />{/snippet}
      {#snippet depois()}{#if escolha !== null && escolha !== certa}<ExplicarIa frase={atual.item.f ?? ""} certa={preenchida(atual.item.f, certa)} tentativa={preenchida(atual.item.f, escolha)} />{/if}{/snippet}
    </Mesa>
  {:else}
    <Fim numero="{acertos} de {fila.length}" titulo={acertos === fila.length ? "Tudo certo nesta rodada" : "certas"} certas={acertos} total={fila.length} rever={erradas}>
      {#if acertos < fila.length}<p>As erradas voltam com outras frases do mesmo ponto, em Refazer o que você errou.</p>{/if}
      {#if certezas.n}<p>Quando você tinha certeza: {certezas.ok} de {certezas.n} certas.{certezas.ok < certezas.n ? " As que falharam são regras que você acha que sabe: leia de novo." : ""}</p>{/if}
      {#snippet acoes()}
        <button class="v-grande" onclick={() => comecar(pedidos.length ? pedidos : [...new Set(fila.map((x) => x.p.id))])}>Outra rodada</button>
        <button class="v-quieto" onclick={onvoltar}>Voltar</button>
      {/snippet}
    </Fim>
  {/if}
</Exercicio>

<style>
  .lacuna { display: inline-block; min-width: 3em; min-height: 1.1em; border-bottom: 3px solid var(--dobra); vertical-align: bottom; }
  .v-frase b { font-weight: 800; text-decoration: underline; text-decoration-color: var(--grifo); text-decoration-thickness: 3px; text-underline-offset: 6px; }
  .porque { margin: 0; font-size: 1.0625rem; line-height: 1.45; font-weight: 560; }
  .contraste { list-style: none; margin: 0; padding: 0; }
  .contraste li { padding: 9px 0; border-top: 1px solid var(--linha); font-size: 1rem; font-weight: 620; }
</style>
