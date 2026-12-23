<!--
  Escrever: um texto livre (com uma sugestão de tema), revisado por regras locais com os erros
  típicos de brasileiros. Cada marca mostra o trecho, a sugestão e o porquê; você aplica ou
  ignora. Ao concluir, os erros que ficaram entram no banco de erros, que traz exercícios do
  mesmo ponto. Com a chave da IA, dá para pedir uma versão corrigida e ver a diferença.
  Copyright (C) 2026 Alyssom Fernandes
  Licença: GNU AGPL-3.0-or-later
-->
<script lang="ts">
  import Icone from "../Icone.svelte";
  import { onMount } from "svelte";
  import { levarAVista } from "./vista";
  import Exercicio from "./Exercicio.svelte";
  import { QUANTOS_ERROS, revisar, ROTULOS_PADRAO, type Achado } from "./regras";
  import { gravarKv, lerKv, registrar, registrarErro, acertoNoPadrao } from "./armazem";
  import QuisDizer from "./QuisDizer.svelte";
  import { comparar, type Resultado } from "./comparar";
  import { respostaIa, temChaveIa } from "../idioma/ia";
  import { embaralhar } from "./conteudo";

  let { onvoltar }: { onvoltar: () => void } = $props();

  const TEMAS = [
    "Descreva o seu dia de ontem, do café da manhã até a hora de dormir.",
    "Conte sobre o seu trabalho ou os seus estudos: o que você faz e há quanto tempo.",
    "Escreva um e-mail curto pedindo para mudar o horário de uma reunião.",
    "Descreva a cidade onde você mora para alguém que nunca foi lá.",
    "Conte uma viagem que você fez: para onde, com quem e o que deu errado.",
    "O que você vai fazer no próximo fim de semana?",
    "Escreva sobre uma pessoa da sua família.",
    "Dê três conselhos para alguém que começa a aprender inglês.",
    "Reclame de um produto que chegou com defeito.",
    "Qual é a sua comida favorita e como se faz?",
  ];
  let tema = $state(embaralhar(TEMAS)[0]);
  let texto = $state("");
  let ignoradas = $state<string[]>([]);
  let concluido = $state<{ erros: number } | null>(null);
  let resultado = $state<HTMLElement>();
  let corrigido = $state("");
  let diff = $state<Resultado | null>(null);
  let pensando = $state(false);
  let erroIa = $state("");
  // o diário com versões: cada texto concluído guarda as reescritas (a primeira e as seguintes)
  interface Versao { em: number; texto: string; erros: number }
  interface Entrada { id?: number; em: number; tema: string; texto: string; erros: number; versoes?: Versao[] }
  let historico = $state<Entrada[]>([]);
  /** o texto do histórico que está sendo reescrito (concluir de novo vira uma versão nova dele) */
  let atualId = $state<number | null>(null);
  let semOlhar = $state<string | null>(null);
  const DIARIO = "Diário: conte o seu dia em 3 a 5 frases (o que fez, com quem, o que achou).";

  onMount(async () => {
    ignoradas = await lerKv<string[]>("escrita-ignoradas", []);
    historico = await lerKv("escrita-historico", []);
    texto = await lerKv("escrita-rascunho", "");
  });
  let salvar: ReturnType<typeof setTimeout> | undefined;
  $effect(() => { const t = texto; clearTimeout(salvar); salvar = setTimeout(() => void gravarKv("escrita-rascunho", t), 600); });

  const chaveIgnorar = (a: Achado) => `${a.padrao}:${a.trecho.toLowerCase()}`;
  const achados = $derived(revisar(texto).filter((a) => !ignoradas.includes(chaveIgnorar(a))));
  const pedacos = $derived.by(() => {
    const out: { t: string; a?: Achado }[] = [];
    let pos = 0;
    for (const a of achados) { if (a.inicio > pos) out.push({ t: texto.slice(pos, a.inicio) }); out.push({ t: texto.slice(a.inicio, a.fim), a }); pos = a.fim; }
    if (pos < texto.length) out.push({ t: texto.slice(pos) });
    return out;
  });
  const palavrasN = $derived(texto.trim() ? texto.trim().split(/\s+/).length : 0);

  function aplicar(a: Achado) {
    if (/^\(/.test(a.sugestao)) return;
    texto = texto.slice(0, a.inicio) + a.sugestao + texto.slice(a.fim);
    void acertoNoPadrao(a.padrao);
  }
  async function ignorar(a: Achado) {
    ignoradas = [...ignoradas, chaveIgnorar(a)];
    await gravarKv("escrita-ignoradas", $state.snapshot(ignoradas));
  }
  async function concluir() {
    const erros = achados.filter((a) => a.grau === "erro");
    for (const a of erros) await registrarErro(a.padrao, ROTULOS_PADRAO[a.padrao] ?? a.rotulo, { errado: a.trecho, certo: a.sugestao });
    await registrar({ tipo: "escrita", item: tema, ok: erros.length === 0, detalhe: { palavras: palavrasN, erros: erros.length } });
    const v: Versao = { em: Date.now(), texto, erros: erros.length };
    const i = atualId === null ? -1 : historico.findIndex((h) => (h.id ?? h.em) === atualId);
    if (i >= 0) {
      const h = historico[i];
      const versoes = [...(h.versoes ?? [{ em: h.em, texto: h.texto, erros: h.erros }]), v];
      historico[i] = { ...h, texto, erros: erros.length, versoes };
    } else {
      const id = Date.now();
      historico = [{ id, em: id, tema, texto, erros: erros.length, versoes: [v] }, ...historico].slice(0, 30);
      atualId = id;
    }
    await gravarKv("escrita-historico", $state.snapshot(historico));
    concluido = { erros: erros.length };
    semOlhar = null;
    // o resultado nasce embaixo do texto: sem isto, "Concluir" parecia não fazer nada
    await levarAVista(() => resultado);
  }
  async function corrigirIa() {
    pensando = true; erroIa = "";
    try {
      corrigido = await respostaIa(
        "You correct English written by a Brazilian learner. Return ONLY the corrected text, keeping the learner's meaning, paragraphs and level. Change only what is wrong or very unnatural.",
        texto, false, 0.2,
      );
      diff = await comparar(corrigido, texto);
    } catch (e) { erroIa = (e as Error).message; }
    pensando = false;
  }
  async function novo() {
    texto = ""; concluido = null; corrigido = ""; diff = null; atualId = null; semOlhar = null; tema = embaralhar(TEMAS.filter((t) => t !== tema))[0];
    await gravarKv("escrita-rascunho", "");
  }
  const data = (ms: number) => new Date(ms).toLocaleDateString("pt-BR", { day: "numeric", month: "short" }).replace(/\.$/, "");
  /** reescrever do zero, sem olhar o texto anterior nem a correção: é a reescrita que fixa */
  function reescreverSemOlhar() { semOlhar = texto; texto = ""; diff = null; corrigido = ""; concluido = null; }
  function abrirDoHistorico(h: Entrada) { texto = h.texto; tema = h.tema; concluido = null; diff = null; atualId = h.id ?? h.em; semOlhar = null; }
  async function diarioDeHoje() { await novo(); tema = DIARIO; }
</script>

<Exercicio titulo="Escrever" {onvoltar}
  dica="As marcas vêm de regras sobre os erros mais comuns de brasileiros. Elas não conferem a frase inteira: sem marcas não quer dizer sem erros. E às vezes marcam o que está certo: por isso dá para ignorar. Os erros que ficarem ao concluir vão para o banco de erros.">
  {#snippet lado()}
    <section class="v-secao">
      <h2>{achados.length ? `${achados.length} ${achados.length === 1 ? "ponto para olhar" : "pontos para olhar"}` : "Pontos para olhar"}</h2>
      {#if !achados.length}<p class="v-traducao">{texto.trim() ? `O app confere ${QUANTOS_ERROS} erros comuns de brasileiros. Até aqui, não achou nenhum deles; outros podem ter passado.` : `O app confere ${QUANTOS_ERROS} erros comuns de brasileiros enquanto você escreve. Não confere o resto da frase.`}</p>{/if}
      <ul class="marcas">
        {#each achados as a (a.inicio)}
          <li class={a.grau}>
            <p class="troca" lang="en"><s>{a.trecho}</s> <b>{a.sugestao}</b></p>
            <p class="v-traducao">{a.explica}</p>
            <div class="par">
              {#if !/^\(/.test(a.sugestao) && a.grau === "erro"}<button class="botao pequeno" onclick={() => aplicar(a)}>Aplicar</button>{/if}
              <button class="botao pequeno" onclick={() => ignorar(a)}>Ignorar</button>
            </div>
          </li>
        {/each}
      </ul>
    </section>
    {#if historico.length}
      <section class="v-secao">
        <h2>Textos anteriores</h2>
        <ul class="v-linhas">{#each historico.slice(0, 8) as h (h.id ?? h.em)}
          {@const vs = h.versoes ?? [{ em: h.em, texto: h.texto, erros: h.erros }]}
          <li><button aria-current={(h.id ?? h.em) === atualId ? "true" : undefined} onclick={() => abrirDoHistorico(h)}><span>{data(h.em)}<em>{vs.length > 1 ? `${vs.length} versões: de ${vs[0].erros} para ${vs.at(-1)!.erros} marcas` : `${h.erros} ${h.erros === 1 ? "marca" : "marcas"}`}</em></span><Icone nome="seta" tamanho={18} /></button></li>
        {/each}</ul>
      </section>
    {/if}
    <QuisDizer fonte="escrita" />
  {/snippet}

  <div>
    <h2 class="v-pergunta">{tema}</h2>
    <div class="temas">
      <button class="v-elo" onclick={() => (tema = embaralhar(TEMAS.filter((t) => t !== tema))[0])}>Outro tema</button>
      <button class="v-elo" onclick={diarioDeHoje}>Diário de hoje</button>
    </div>
  </div>
  {#if semOlhar !== null}<p class="v-traducao">Reescreva o mesmo texto de memória. Ao concluir, ele vira a versão seguinte, e o histórico mostra se as marcas caíram. <button class="v-elo" onclick={() => { texto = semOlhar ?? ""; semOlhar = null; }}>Ver o anterior</button></p>{/if}
  <label class="v-campo"><span>Seu texto, em inglês</span>
    <textarea class="folha" bind:value={texto} lang="en" rows="9" spellcheck="false"></textarea>
    <small class="v-apoio">{palavrasN} {palavrasN === 1 ? "palavra" : "palavras"}</small></label>
  {#if achados.length}
    <p class="texto-marcas" lang="en" aria-label="O texto com as marcas">
      {#each pedacos as pd, k (k)}{#if pd.a}<mark class={pd.a.grau} title={pd.a.explica}>{pd.t}</mark>{:else}{pd.t}{/if}{/each}
    </p>
  {/if}
  <div class="fazer">
    <button class="v-grande" onclick={concluir} disabled={palavrasN < 5}>Concluir</button>
    {#if temChaveIa()}<button class="v-contorno" onclick={corrigirIa} disabled={palavrasN < 3 || pensando} aria-busy={pensando}>{pensando ? "Corrigindo…" : "Corrigir com IA"}</button>{/if}
    {#if texto.trim()}<button class="v-quieto" onclick={novo}>Começar outro texto</button>{/if}
  </div>
  {#if concluido}
    <div class="v-ia" role="status" tabindex="-1" bind:this={resultado}>
      <p><b>{concluido.erros ? `Texto guardado. ${concluido.erros} ${concluido.erros === 1 ? "ponto foi" : "pontos foram"} para o banco de erros.` : "Texto guardado."}</b></p>
      <p>{concluido.erros ? "O app só confere os erros comuns: outros podem ter passado." : `Nenhum dos ${QUANTOS_ERROS} erros comuns que o app confere apareceu. Isso não quer dizer que está tudo certo: ${temChaveIa() ? "para a frase inteira, use Corrigir com IA." : "peça a alguém que leia, ou ligue a IA em Ajustes."}`}</p>
      {#if concluido.erros || corrigido}<button class="botao pequeno" onclick={reescreverSemOlhar}>Reescrever sem olhar</button>{/if}
    </div>
  {/if}
  {#if erroIa}<p class="v-erro" role="alert">{erroIa}</p>{/if}
  {#if diff}
    <div class="v-ia">
      <p class="v-rot">Versão da IA, que pode errar</p>
      <p lang="en" class="diff">
        {#each diff.ops as op, k (k)}
          {#if op.tipo === "ok"}{op.esperado}{:else if op.tipo === "troca"}<s>{op.digitado}</s> <ins>{op.esperado}</ins>{:else if op.tipo === "falta"}<ins>{op.esperado}</ins>{:else}<s>{op.digitado}</s>{/if}{" "}
        {/each}
      </p>
      <button class="botao pequeno" onclick={() => { texto = corrigido; diff = null; }}>Usar esta versão</button>
    </div>
  {/if}
</Exercicio>

<style>
  .temas { display: flex; flex-wrap: wrap; gap: 4px 22px; margin-top: 8px; }
  .v-campo .folha { min-height: 220px; }
  .texto-marcas { margin: 0; white-space: pre-wrap; font-size: 1.125rem; line-height: 1.75; }
  mark { background: none; color: inherit; text-decoration: underline wavy; text-decoration-color: var(--quase); text-decoration-thickness: 2px; text-underline-offset: 5px; }
  mark.dica { text-decoration-style: dotted; }
  .fazer { display: grid; gap: 8px; }
  .marcas { list-style: none; margin: 0; padding: 0; }
  .marcas li { display: grid; gap: 6px; padding: 14px 0; border-top: 1px solid var(--linha); }
  .marcas li:first-child { padding-top: 0; border: 0; }
  .troca { margin: 0; font-size: 1.125rem; font-weight: 640; overflow-wrap: anywhere; }
  s { color: var(--grafite); font-weight: 500; }
  .par { display: flex; gap: 8px; margin-top: 4px; }
  .diff { line-height: 1.7; }
  ins { text-decoration: underline; text-decoration-color: var(--certo); text-decoration-thickness: 2px; text-underline-offset: 4px; font-weight: 700; }
  .v-ia > .botao { justify-self: start; }
  [aria-current] span { font-weight: 760; }
  @media (min-width: 68.75em) { .v-secao:first-child { padding-top: 0; border: 0; } }
</style>
