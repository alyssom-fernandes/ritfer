<!--
  Ritfer: Praticar, o painel de exercícios de inglês. Os exercícios ficam fora do FSRS e do
  baralho: o que se mede aqui (acertos por habilidade, itens novos, erros que voltam) é guardado
  neste aparelho (armazem.ts). No alto, o que pede atenção hoje: erros para reparar e palavras
  guardadas para virar cartão.
  Copyright (C) 2026 Alyssom Fernandes
  Licença: GNU AGPL-3.0-or-later
-->
<script lang="ts">
  import { onMount, setContext, untrack } from "svelte";
  import Dica from "../Dica.svelte";
  import Ditado from "./Ditado.svelte";
  import Reconstruir from "./Reconstruir.svelte";
  import Destaques from "./Destaques.svelte";
  import QuatroTresDois from "./QuatroTresDois.svelte";
  import Fracas from "./Fracas.svelte";
  import Reversa from "./Reversa.svelte";
  import { vencidos as destaquesVencidos } from "./destaques";
  import Contrastes from "./Contrastes.svelte";
  import OrdemOuvida from "./OrdemOuvida.svelte";
  import Pares from "./Pares.svelte";
  import Acento from "./Acento.svelte";
  import PerfilPronuncia from "./PerfilPronuncia.svelte";
  import Sistema from "./Sistema.svelte";
  import Escada from "./Escada.svelte";
  import Dialogos from "./Dialogos.svelte";
  import Roleplay from "./Roleplay.svelte";
  import FalaLivre from "./FalaLivre.svelte";
  import Escrita from "./Escrita.svelte";
  import Historias from "./Historias.svelte";
  import Legendas from "./Legendas.svelte";
  import Candidatos from "./Candidatos.svelte";
  import Licao from "./Licao.svelte";
  import Nivelamento from "./Nivelamento.svelte";
  import BancoErros from "./BancoErros.svelte";
  import ConversaIa from "./ConversaIa.svelte";
  import RevisaoTema from "./RevisaoTema.svelte";
  import { candidatos, errosPendentes, resumoPorTipo, type TipoPratica } from "./armazem";
  import { CHAVE_FILTROS, GRUPOS, lerFiltros, passa as passaFiltro, recomendar, type Cartao, type Filtro } from "./catalogo";
  import { temChaveIa } from "../idioma/ia";

  let { pedido = null, ontrilha, onler }: { pedido?: { ex: string; arg?: string; de?: "trilha" | "hoje" | "ler" } | null; ontrilha?: () => void; onler?: () => void } = $props();
  const inicial = untrack(() => pedido);
  let aberto = $state<{ ex: string; arg?: string } | null>(inicial ? { ...inicial } : null);
  let vindoDaTrilha = $state(!!inicial && inicial.de !== "hoje" && inicial.de !== "ler");
  // o exercício aberto pelo leitor (Recontar este texto) volta para o texto
  let vindoDoLer = $state(!!inicial && inicial.de === "ler");
  // o exercício aberto pela Trilha volta para a Trilha (e o botão diz isso)
  const origem = $state({ rotulo: "Praticar" });
  $effect(() => { origem.rotulo = vindoDaTrilha && ontrilha ? "Trilha" : vindoDoLer && onler ? "Texto" : "Praticar"; });
  setContext("ritfer:origem-exercicio", origem);

  let pendentes = $state(0);
  let guardadas = $state(0);
  let destaquesHoje = $state(0);
  let resumo = $state<Map<TipoPratica, { recente: [number, number]; antes: [number, number] }>>(new Map());

  async function atualizar() {
    [pendentes, guardadas, resumo, destaquesHoje] = await Promise.all([
      errosPendentes().then((l) => l.length), candidatos().then((l) => l.length), resumoPorTipo(), destaquesVencidos().then((l) => l.length),
    ]);
  }
  onMount(atualizar);
  function abrir(ex: string, arg?: string) { aberto = { ex, arg }; scrollTo(0, 0); }
  // aberto de dentro de outra tela da prática (perfil de pronúncia, banco de erros): volta para ela
  let pilha: { ex: string; arg?: string }[] = [];
  function abrirDe(ex: string, arg?: string) { if (aberto) pilha.push(aberto); abrir(ex, arg); }
  function voltar() {
    const antes = pilha.pop();
    if (antes) { aberto = antes; scrollTo(0, 0); return; }
    if (vindoDaTrilha && ontrilha) { ontrilha(); return; }
    if (vindoDoLer && onler) { onler(); return; }
    aberto = null; vindoDaTrilha = false; vindoDoLer = false; void atualizar(); scrollTo(0, 0);
  }

  function numeros(tipos: TipoPratica[]): string {
    let feitos = 0, certos = 0;
    for (const t of tipos) { const r = resumo.get(t); if (r) { feitos += r.recente[1]; certos += r.recente[0]; } }
    return feitos ? `${certos} de ${feitos} certos em 14 dias` : "";
  }
  const semIa = !temChaveIa();

  // filtros deste aparelho: sem som agora (ônibus, biblioteca), sem microfone, só rodadas curtas
  let filtros = $state(lerFiltros());
  function alternar(f: Filtro) {
    const n = new Set(filtros);
    if (n.has(f)) n.delete(f); else n.add(f);
    filtros = n;
    try { localStorage.setItem(CHAVE_FILTROS, JSON.stringify([...n])); } catch { /* vale só agora */ }
  }
  const FILTROS: { id: Filtro; rotulo: string; dica: string }[] = [
    { id: "semSom", rotulo: "Sem som agora", dica: "Esconde os exercícios que só funcionam ouvindo (ditado, sons parecidos, rádio, vídeo)." },
    { id: "semMic", rotulo: "Sem microfone", dica: "Esconde os exercícios de falar em voz alta." },
    { id: "curto", rotulo: "Até 5 min", dica: "Só as rodadas curtas." },
  ];
  const passa = (c: Cartao) => passaFiltro(c, filtros);
  const escondidos = $derived(GRUPOS.flatMap((g) => g.itens).filter((c) => !passa(c)).length);
  const recomendado = $derived(recomendar(resumo, filtros, semIa));
  const grupos = $derived(GRUPOS.map((g) => ({ ...g, itens: g.itens.filter(passa) })).filter((g) => g.itens.length));
  // no celular, cada grupo é uma linha que abre (como a lista de Ajustes do iOS): os 27 cartões
  // com descrição davam 5,6 telas; a descrição fica para o computador
  const movel = matchMedia("(max-width: 44.9375em)").matches;
  let abertos = $state<Set<string>>(new Set());
  function alternarGrupo(t: string) {
    const n = new Set(abertos);
    if (n.has(t)) n.delete(t); else n.add(t);
    abertos = n;
  }
</script>

{#if aberto}
  <div class="pagina">
    {#if aberto.ex === "ditado"}<Ditado onvoltar={voltar} />
    {:else if aberto.ex === "reconstruir"}<Reconstruir onvoltar={voltar} />
    {:else if aberto.ex === "destaques"}<Destaques onvoltar={voltar} />
    {:else if aberto.ex === "432"}<QuatroTresDois onvoltar={voltar} />
    {:else if aberto.ex === "fracas"}<Fracas onvoltar={voltar} />
    {:else if aberto.ex === "reversa"}<Reversa onvoltar={voltar} />
    {:else if aberto.ex === "conectada"}<Ditado modo={"conectada"} onvoltar={voltar} />
    {:else if aberto.ex === "ordem"}<OrdemOuvida onvoltar={voltar} />
    {:else if aberto.ex === "pares"}<Pares contraste={aberto.arg} onvoltar={voltar} />
    {:else if aberto.ex === "contrastes"}<Contrastes padroes={aberto.arg ? aberto.arg.split(",") : []} onvoltar={voltar} />
    {:else if aberto.ex === "sistema"}<Sistema padrao={aberto.arg} onvoltar={voltar} />
    {:else if aberto.ex === "escada"}<Escada onvoltar={voltar} />
    {:else if aberto.ex === "escrita"}<Escrita onvoltar={voltar} />
    {:else if aberto.ex === "dialogos"}<Dialogos id={aberto.arg} onvoltar={voltar} />
    {:else if aberto.ex === "roleplay"}<Roleplay id={aberto.arg} onvoltar={voltar} />
    {:else if aberto.ex === "fala"}<FalaLivre id={aberto.arg} onvoltar={voltar} />
    {:else if aberto.ex === "historias"}<Historias filtro={aberto.arg} onvoltar={voltar} onrecontar={(id) => abrirDe("fala", `recontar:${id}`)} />
    {:else if aberto.ex === "radio"}<Historias radio filtro={aberto.arg} onvoltar={voltar} />
    {:else if aberto.ex === "licao"}<Licao onvoltar={voltar} />
    {:else if aberto.ex === "legendas"}<Legendas onvoltar={voltar} />
    {:else if aberto.ex === "candidatos"}<Candidatos onvoltar={voltar} />
    {:else if aberto.ex === "acento"}<Acento onvoltar={voltar} />
    {:else if aberto.ex === "pronuncia"}<PerfilPronuncia onvoltar={voltar} onabrir={(ex, arg) => abrirDe(ex, arg)} />
    {:else if aberto.ex === "erros"}<BancoErros onvoltar={voltar} onreparar={(ex, arg) => abrirDe(ex, arg)} />
    {:else if aberto.ex === "nivelamento"}<Nivelamento onvoltar={voltar} onabrir={abrir} />
    {:else if aberto.ex === "ia"}<ConversaIa onvoltar={voltar} />
    {:else if aberto.ex === "tema-rev"}<RevisaoTema onvoltar={voltar} />
    {/if}
    {#if vindoDaTrilha}<p class="trilha-nota">Aberto pela trilha: na aba Trilha, o passo é recalculado pelo que você acertou aqui.</p>{/if}
  </div>
{:else}
  <div class="pagina praticar">
    <!-- o título visível é o da área (Inglês), na linha das abas -->
    <h2 class="so-leitor">Praticar</h2>

    {#if pendentes || guardadas || destaquesHoje}
      <div class="hoje" role="group" aria-label="Para hoje">
        {#if pendentes}<button class="botao principal" onclick={() => abrir("erros")}>Reparar {pendentes} {pendentes === 1 ? "erro" : "erros"}</button>{/if}
        {#if destaquesHoje}<button class="botao" onclick={() => abrir("destaques")}>{destaquesHoje} {destaquesHoje === 1 ? "destaque volta" : "destaques voltam"} hoje</button>{/if}
        {#if guardadas}<button class="botao" onclick={() => abrir("candidatos")}>{guardadas} {guardadas === 1 ? "palavra guardada" : "palavras guardadas"}</button>{/if}
      </div>
    {/if}

    <div class="filtros" role="group" aria-label="Filtros">
      {#each FILTROS as f (f.id)}
        <button class="filtro" aria-pressed={filtros.has(f.id)} title={f.dica} onclick={() => alternar(f.id)}>{f.rotulo}</button>
      {/each}
      {#if escondidos}<span class="escondidos">{escondidos} escondidos pelos filtros</span>{/if}
    </div>

    {#if recomendado}
      <section class="recomendado" aria-labelledby="t-recomendado">
        <h2 id="t-recomendado">Recomendado agora</h2>
        <button class="ex destaque" onclick={() => abrir(recomendado.c.ex, recomendado.c.arg)}>
          <span class="titulo">{recomendado.c.titulo}</span>
          <span class="texto">{recomendado.c.texto}</span>
          <span class="motivo">{recomendado.motivo}</span>
          <span class="meta">cerca de {recomendado.c.min} min</span>
        </button>
      </section>
    {/if}

    {#each grupos as g, n (g.titulo)}
      {@const aberto = !movel || abertos.has(g.titulo)}
      <section class="grupo" class:linha={movel} aria-labelledby="grupo-{n}">
        {#if movel}
          <h2 id="grupo-{n}" class="cabeca-grupo">
            <button class="abre" aria-expanded={aberto} aria-controls="itens-{n}" onclick={() => alternarGrupo(g.titulo)}>
              <span class="nome">{g.titulo}</span><span class="qtd">{g.itens.length}</span><span class="seta" aria-hidden="true">›</span>
            </button>
          </h2>
        {:else}
          <h2 id="grupo-{n}" class="com-dica">{g.titulo} <Dica rotulo="Sobre {g.titulo}" texto={g.dica} /></h2>
        {/if}
        {#if aberto}
        {#if movel}<p class="dica-grupo">{g.dica}</p>{/if}
        <ul class="grade" id="itens-{n}">
          {#each g.itens as c (c.ex)}
            <li>
              <button class="ex" onclick={() => abrir(c.ex, c.arg)}>
                <span class="titulo">{c.titulo}</span>
                <span class="texto">{c.texto}</span>
                {#if c.ia && semIa}<span class="meta">Precisa da chave da IA (Ajustes, seção IA)</span>
                {:else}<span class="meta">cerca de {c.min} min{#if numeros(c.tipos)} · {numeros(c.tipos)}{/if}</span>{/if}
              </button>
            </li>
          {/each}
        </ul>
        {/if}
      </section>
    {/each}
  </div>
{/if}

<style>
  .hoje { display: flex; flex-wrap: wrap; gap: var(--e2); margin-bottom: var(--e5); }
  .grupo { margin-bottom: var(--e6); }
  .grupo h2 { font-size: var(--t2); margin: 0 0 var(--e3); }
  .grade { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 260px), 1fr)); gap: var(--e3); }
  .ex { width: 100%; height: 100%; text-align: left; font: inherit; color: var(--tinta); background: var(--superficie); border: 0; border-radius: var(--r-palco); box-shadow: var(--sombra-palco); padding: var(--e4) var(--e4) var(--e4); cursor: pointer; display: grid; gap: 4px; align-content: start; }
  .ex:hover { background: var(--superficie-2); }
  .titulo { font-weight: 680; font-size: var(--t1); }
  .texto { color: var(--grafite); font-size: var(--t-1); line-height: 1.4; }
  .meta { color: var(--grafite); font-size: var(--t-1); font-weight: 600; margin-top: 4px; }
  .filtros { display: flex; flex-wrap: wrap; align-items: center; gap: var(--e2); margin-bottom: var(--e5); }
  .filtro { font: inherit; font-size: var(--t-1); font-weight: 600; border: 1px solid var(--linha-forte); background: none; color: var(--grafite); border-radius: 999px; padding: 6px 14px; min-height: 36px; cursor: pointer; }
  .filtro:hover { color: var(--tinta); }
  .filtro[aria-pressed="true"] { background: var(--marca); border-color: var(--marca); color: var(--marca-tinta); }
  .escondidos { color: var(--grafite); font-size: var(--t-1); }
  .recomendado { margin-bottom: var(--e6); max-width: 560px; }
  .recomendado h2 { font-size: var(--t2); margin: 0 0 var(--e3); }
  .destaque { box-shadow: var(--sombra-palco), inset 0 0 0 2px var(--marca); }
  .motivo { color: var(--ritmo); font-size: var(--t-1); font-weight: 600; margin-top: 4px; }
  /* celular: grupos em linhas que abrem; cartões sem descrição, mais baixos */
  .grupo.linha { margin-bottom: var(--e2); }
  .cabeca-grupo { margin: 0 !important; }
  .abre { width: 100%; min-height: 52px; display: flex; align-items: center; gap: var(--e2); font: inherit; font-size: var(--t1); font-weight: 680; color: var(--tinta); text-align: left;
    background: var(--superficie); border: 0; border-radius: var(--r-palco); box-shadow: var(--sombra-palco); padding: 0 var(--e4); cursor: pointer; }
  .abre .nome { flex: 1; }
  .abre .qtd { color: var(--grafite); font-size: var(--t-1); font-weight: 600; font-variant-numeric: tabular-nums; }
  .abre .seta { color: var(--grafite); font-size: var(--t2); line-height: 1; transition: transform var(--d-rapida); }
  .abre[aria-expanded="true"] .seta { transform: rotate(90deg); }
  .dica-grupo { color: var(--grafite); font-size: var(--t-1); margin: var(--e2) var(--e1); }
  .linha .grade { gap: var(--e2); }
  .linha .ex { padding: var(--e3) var(--e4); min-height: 52px; }
  .linha .ex .texto { display: none; }
  .linha .ex .meta { margin-top: 0; }
  @media (max-width: 44.9375em) {
    .hoje, .filtros { margin-bottom: var(--e3); }
    .recomendado { margin-bottom: var(--e4); }
    .recomendado h2 { font-size: var(--t1); margin-bottom: var(--e2); }
  }
  .trilha-nota { color: var(--grafite); font-size: var(--t-1); margin-top: var(--e5); }
</style>
