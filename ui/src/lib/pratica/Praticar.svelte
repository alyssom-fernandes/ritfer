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
    { id: "semSom", rotulo: "Sem som", dica: "Esconde os exercícios que só funcionam ouvindo (ditado, sons parecidos, rádio, vídeo)." },
    { id: "semMic", rotulo: "Sem microfone", dica: "Esconde os exercícios de falar em voz alta." },
    { id: "curto", rotulo: "Até 5 min", dica: "Só as rodadas curtas." },
  ];
  const passa = (c: Cartao) => passaFiltro(c, filtros);
  const escondidos = $derived(GRUPOS.flatMap((g) => g.itens).filter((c) => !passa(c)).length);
  const recomendado = $derived(recomendar(resumo, filtros, semIa));
  const grupos = $derived(GRUPOS.map((g) => ({ ...g, itens: g.itens.filter(passa) })).filter((g) => g.itens.length));
  // no computador os grupos já vêm abertos; no celular, só o primeiro
  const largo = matchMedia("(min-width: 68.75em)").matches;
</script>

{#if aberto}
  <div>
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
  <div class="v-pagina praticar">
    <!-- o título visível é o da área (Inglês), em cima das abas -->
    <h2 class="so-leitor">Praticar</h2>

    {#if recomendado}
      <button class="v-destaque" onclick={() => abrir(recomendado.c.ex, recomendado.c.arg)}>
        <strong>{recomendado.c.titulo}</strong><span>{recomendado.c.texto}. {recomendado.c.min} min</span><b class="ir">Começar</b></button>
    {/if}

    {#if pendentes || guardadas || destaquesHoje}
      <h2>Para hoje</h2>
      <ul class="v-linhas">
        {#if pendentes}<li><button onclick={() => abrir("erros")}><span>Refazer o que você errou</span><small>{pendentes} {pendentes === 1 ? "item" : "itens"}</small></button></li>{/if}
        {#if destaquesHoje}<li><button onclick={() => abrir("destaques")}><span>Frases que você destacou</span><small>{destaquesHoje}</small></button></li>{/if}
        {#if guardadas}<li><button onclick={() => abrir("candidatos")}><span>Palavras guardadas</span><small>{guardadas}</small></button></li>{/if}
      </ul>
    {/if}

    <div class="v-fichas" role="group" aria-label="Mostrar só">
      {#each FILTROS as f (f.id)}<button aria-pressed={filtros.has(f.id)} title={f.dica} onclick={() => alternar(f.id)}>{f.rotulo}</button>{/each}
    </div>
    {#if escondidos}<p class="v-apoio escondidos">{escondidos} {escondidos === 1 ? "exercício escondido" : "exercícios escondidos"} pelos filtros.</p>{/if}

    <div class="v-secoes">
      {#each grupos as g, n (g.titulo)}
        <details open={largo || n === 0}>
          <summary class="abre"><span>{g.titulo}<em>{g.dica}. {g.itens.length} {g.itens.length === 1 ? "exercício" : "exercícios"}</em></span></summary>
          <ul class="v-linhas">
            {#each g.itens as c (c.ex)}
              <li><button class="ex" onclick={() => abrir(c.ex, c.arg)}><span>{c.titulo}<em>{c.ia && semIa ? "Precisa da chave da IA, em Ajustes" : c.texto}{#if numeros(c.tipos)}<br />{numeros(c.tipos)}{/if}</em></span><small>{c.min} min</small></button></li>
            {/each}
          </ul>
        </details>
      {/each}
    </div>
  </div>
{/if}

<style>
  .escondidos { margin: -12px 0 14px; }
  .trilha-nota { max-width: 560px; margin: 0 auto; padding: 0 22px 24px; font-size: 14px; color: var(--grafite); }
  @media (min-width: 68.75em) { .trilha-nota { max-width: 760px; } }
</style>
