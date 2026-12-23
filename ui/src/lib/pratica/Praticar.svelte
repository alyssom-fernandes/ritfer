<!--
  Ritfer: Praticar, o painel de exercícios da língua da tela. Os exercícios ficam fora do FSRS e do
  baralho: o que se mede aqui (acertos por habilidade, itens novos, erros que voltam) é guardado
  neste aparelho (armazem.ts). No alto, o que pede atenção hoje: erros para reparar e palavras
  guardadas para virar cartão.
  Copyright (C) 2026 Alyssom Fernandes
  Licença: GNU AGPL-3.0-or-later
-->
<script lang="ts">
  import { onMount, setContext, tick, untrack } from "svelte";
  import Ditado from "./Ditado.svelte";
  import Reconstruir from "./Reconstruir.svelte";
  import Destaques from "./Destaques.svelte";
  import QuatroTresDois from "./QuatroTresDois.svelte";
  import Reversa from "./Reversa.svelte";
  import { vencidos as destaquesVencidos } from "./destaques";
  import Contrastes from "./Contrastes.svelte";
  import OrdemOuvida from "./OrdemOuvida.svelte";
  import ProprioDaLingua from "./ProprioDaLingua.svelte";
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
  import LicaoPronta from "./LicaoPronta.svelte";
  import Nivelamento from "./Nivelamento.svelte";
  import BancoErros from "./BancoErros.svelte";
  import ConversaIa from "./ConversaIa.svelte";
  import RevisaoTema from "./RevisaoTema.svelte";
  import { candidatos, errosPendentes } from "./armazem";
  import { CHAVE_FILTROS, gruposDaLingua, lerFiltros, type Grupo, passa as passaFiltro, placar, recomendar, resumoPorExercicio, type Cartao, type Feito, type Filtro } from "./catalogo";
  import { licaoDeAgora, type LicaoDeAgora } from "./licaoDeAgora";
  import { proximoPasso } from "./passos";
  import { temChaveIa } from "../idioma/ia";

  let { pedido = null, ontrilha, onler, onhoje }: { /** aberto pelo Hoje: a volta é para lá */ onhoje?: () => void; pedido?: { ex: string; arg?: string; de?: "trilha" | "hoje" | "ler" } | null; ontrilha?: () => void; onler?: () => void } = $props();
  const inicial = untrack(() => pedido);
  let aberto = $state<{ ex: string; arg?: string } | null>(inicial ? { ...inicial } : null);
  let vindoDaTrilha = $state(!!inicial && inicial.de !== "hoje" && inicial.de !== "ler");
  // o exercício aberto pelo leitor (Recontar este texto) volta para o texto
  let vindoDoLer = $state(!!inicial && inicial.de === "ler");
  let vindoDoHoje = $state(!!inicial && inicial.de === "hoje");
  // o exercício aberto pela Trilha volta para a Trilha (e o botão diz isso)
  const origem = $state<{ rotulo: string; proximo?: () => Promise<{ nome: string; ir: () => void } | null> }>({ rotulo: "Praticar" });
  $effect(() => {
    origem.rotulo = vindoDaTrilha && ontrilha ? "Trilha" : vindoDoLer && onler ? "Texto" : vindoDoHoje && onhoje ? "Hoje" : "Praticar";
    origem.proximo = vindoDaTrilha ? async () => {
      const x = await proximoPasso([aberto?.ex, aberto?.arg].filter(Boolean).join("/"));
      return x && { nome: x.nome, ir: () => abrir(x.ex, x.arg) };
    } : undefined;
  });
  setContext("ritfer:origem-exercicio", origem);

  let pendentes = $state(0);
  let guardadas = $state(0);
  let destaquesHoje = $state(0);
  let resumo = $state<Map<string, Feito> | null>(null);
  let todos = $state.raw<Grupo[]>([]);
  let licao = $state.raw<LicaoDeAgora | null>(null);

  async function atualizar() {
    [licao, todos, pendentes, guardadas, resumo, destaquesHoje] = await Promise.all([
      licaoDeAgora().catch(() => null), gruposDaLingua(), errosPendentes().then((l) => l.length), candidatos().then((l) => l.length), resumoPorExercicio(), destaquesVencidos().then((l) => l.length),
    ]);
  }
  onMount(atualizar);
  // a volta de um exercício encontra o painel como ele estava: a rolagem e as gavetas abertas
  let altura = 0;
  let vez = $state(0);
  function abrir(ex: string, arg?: string) { if (!aberto) altura = scrollY; aberto = { ex, arg }; vez++; scrollTo(0, 0); }
  // aberto de dentro de outra tela da prática (perfil de pronúncia, banco de erros): volta para ela
  let pilha: { ex: string; arg?: string }[] = [];
  function abrirDe(ex: string, arg?: string) { if (aberto) pilha.push(aberto); abrir(ex, arg); }
  function voltar() {
    const antes = pilha.pop();
    if (antes) { aberto = antes; scrollTo(0, 0); return; }
    if (vindoDaTrilha && ontrilha) { ontrilha(); return; }
    if (vindoDoLer && onler) { onler(); return; }
    if (vindoDoHoje && onhoje) { onhoje(); return; }
    aberto = null; vindoDaTrilha = false; vindoDoLer = false; vindoDoHoje = false; void atualizar();
    void tick().then(() => scrollTo(0, altura));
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
  const escondidos = $derived(todos.flatMap((g) => g.itens).filter((c) => !passa(c)).length);
  // só com a prática lida: antes dela, todo mundo pareceria nunca ter feito nada
  const recomendado = $derived(resumo && recomendar(todos, resumo, filtros, semIa));
  const grupos = $derived(todos.map((g) => ({ ...g, itens: g.itens.filter(passa) })).filter((g) => g.itens.length));
  // no computador os grupos já vêm abertos; no celular, só o primeiro
  const largo = matchMedia("(min-width: 68.75em)").matches;
  const CHAVE_GAVETAS = "ritfer:praticar-gavetas";
  let gavetas = $state<Record<string, boolean>>((() => { try { return JSON.parse(sessionStorage.getItem(CHAVE_GAVETAS) ?? "{}"); } catch { return {}; } })());
  function gaveta(titulo: string, aberta: boolean) {
    gavetas = { ...gavetas, [titulo]: aberta };
    try { sessionStorage.setItem(CHAVE_GAVETAS, JSON.stringify(gavetas)); } catch { /* vale até sair da aba */ }
  }
</script>

{#if aberto}
  {#key vez}
  <div>
    {#if aberto.ex === "pronta"}<LicaoPronta capacidade={aberto.arg} onvoltar={voltar} onabrir={abrirDe} />
    {:else if aberto.ex === "ditado"}<Ditado onvoltar={voltar} />
    {:else if aberto.ex === "reconstruir"}<Reconstruir onvoltar={voltar} />
    {:else if aberto.ex === "destaques"}<Destaques onvoltar={voltar} />
    {:else if aberto.ex === "432"}<QuatroTresDois onvoltar={voltar} />
    {:else if aberto.ex === "reversa"}<Reversa onvoltar={voltar} />
    {:else if aberto.ex === "ordem"}<OrdemOuvida onvoltar={voltar} />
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
    {:else if aberto.ex === "pronuncia"}<PerfilPronuncia onvoltar={voltar} onabrir={(ex, arg) => abrirDe(ex, arg)} />
    {:else if aberto.ex === "erros"}<BancoErros onvoltar={voltar} onreparar={(ex, arg) => abrirDe(ex, arg)} />
    {:else if aberto.ex === "nivelamento"}<Nivelamento onvoltar={voltar} onabrir={abrir} />
    {:else if aberto.ex === "ia"}<ConversaIa onvoltar={voltar} />
    {:else if aberto.ex === "tema-rev"}<RevisaoTema onvoltar={voltar} />
    <!-- o que sobra é próprio da língua: o nome vem do pacote dela -->
    {:else}<ProprioDaLingua ex={aberto.ex} arg={aberto.arg} onvoltar={voltar} />
    {/if}
  </div>
  {/key}
{:else}
  <div class="v-pagina praticar">
    <!-- o título visível é o da área, em cima das abas -->
    <h2 class="so-leitor">Praticar</h2>

    {#if licao}
      <button class="v-destaque" onclick={() => abrir("pronta", licao!.capacidade.id)}>
        <strong>{licao.capacidade.titulo}</strong><span>{licao.passo ? `Você parou no ${licao.passo} de ${licao.total}` : `Ouvir, montar, completar e falar. Cerca de ${licao.minutos ?? 5} min`}</span><b class="ir">{licao.passo ? "Continuar a lição" : "Começar a lição"}</b></button>
    {:else if recomendado}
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
        <details open={gavetas[g.titulo] ?? (largo || n === 0)} ontoggle={(e) => gaveta(g.titulo, e.currentTarget.open)}>
          <summary class="abre"><span>{g.titulo}<em>{g.dica}. {g.itens.length} {g.itens.length === 1 ? "exercício" : "exercícios"}</em></span></summary>
          <ul class="v-linhas">
            {#each g.itens as c (c.ex)}
              <li><button class="ex" onclick={() => abrir(c.ex, c.arg)}><span>{c.titulo}<em>{c.ia && semIa ? "Precisa da chave da IA, em Ajustes" : c.texto}{#if placar(c.ex, resumo?.get(c.ex))}<br />{placar(c.ex, resumo?.get(c.ex))}{/if}</em></span><small>{c.min} min</small></button></li>
            {/each}
          </ul>
        </details>
      {/each}
    </div>
  </div>
{/if}

<style>
  .escondidos { margin: -12px 0 14px; }
</style>
