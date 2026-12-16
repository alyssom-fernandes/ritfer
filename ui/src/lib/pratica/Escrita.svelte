<!--
  Escrever: um texto livre (com uma sugestão de tema), revisado por regras locais com os erros
  típicos de brasileiros. Cada marca mostra o trecho, a sugestão e o porquê; você aplica ou
  ignora. Ao concluir, os erros que ficaram entram no banco de erros, que traz exercícios do
  mesmo ponto. Com a chave da IA, dá para pedir uma versão corrigida e ver a diferença.
  Copyright (C) 2026 Alyssom Fernandes
  Licença: GNU AGPL-3.0-or-later
-->
<script lang="ts">
  import { onMount } from "svelte";
  import Exercicio from "./Exercicio.svelte";
  import { revisar, ROTULOS_PADRAO, type Achado } from "./regras";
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
  dica="As marcas vêm de regras sobre os erros mais comuns de brasileiros. Elas não pegam tudo e às vezes marcam o que está certo: por isso dá para ignorar. Os erros que ficarem ao concluir vão para o banco de erros.">
  {#snippet lado()}
    <section class="bloco">
      <h2>Marcas ({achados.length})</h2>
      {#if !achados.length}<p>{texto.trim() ? "Nenhum erro comum encontrado." : "Escreva para ver as marcas."}</p>{/if}
      <ul class="marcas">
        {#each achados as a (a.inicio)}
          <li class={a.grau}>
            <p><strong lang="en">{a.trecho}</strong> → <span lang="en">{a.sugestao}</span></p>
            <p class="explica">{a.explica}</p>
            <div class="acoes">
              {#if !/^\(/.test(a.sugestao) && a.grau === "erro"}<button class="botao pequeno" onclick={() => aplicar(a)}>Aplicar</button>{/if}
              <button class="botao pequeno" onclick={() => ignorar(a)}>Ignorar</button>
            </div>
          </li>
        {/each}
      </ul>
    </section>
    {#if historico.length}
      <section class="bloco">
        <h2>Textos anteriores</h2>
        <ul class="hist">{#each historico.slice(0, 8) as h (h.id ?? h.em)}
          {@const vs = h.versoes ?? [{ em: h.em, texto: h.texto, erros: h.erros }]}
          <li><button class="link" class:aberto={(h.id ?? h.em) === atualId} onclick={() => abrirDoHistorico(h)}>{data(h.em)}: {vs.length > 1 ? `${vs[0].erros} → ${vs.at(-1)!.erros} marcas, ${vs.length} versões` : `${h.erros} ${h.erros === 1 ? "marca" : "marcas"}`}</button></li>
        {/each}</ul>
      </section>
    {/if}
  {/snippet}
  <section class="bloco">
    <div class="tema">
      <p><strong>Tema:</strong> {tema}</p>
      <span class="acoes-tema">
        <button class="botao pequeno" onclick={diarioDeHoje}>Diário de hoje</button>
        <button class="botao pequeno" onclick={() => (tema = embaralhar(TEMAS.filter((t) => t !== tema))[0])}>Outro tema</button>
      </span>
    </div>
    <label class="so-leitor" for="escrita-texto">Seu texto em inglês</label>
    <textarea id="escrita-texto" bind:value={texto} lang="en" rows="9" spellcheck="false" placeholder="Escreva aqui, em inglês"></textarea>
    {#if achados.length}
      <p class="texto-marcas" lang="en" aria-label="O texto com as marcas">
        {#each pedacos as pd, k (k)}{#if pd.a}<mark class={pd.a.grau} title={pd.a.explica}>{pd.t}</mark>{:else}{pd.t}{/if}{/each}
      </p>
    {/if}
    <p class="conta">{palavrasN} {palavrasN === 1 ? "palavra" : "palavras"}</p>
    <div class="acoes">
      <button class="botao principal" onclick={concluir} disabled={palavrasN < 5}>Concluir</button>
      {#if temChaveIa()}<button class="botao" onclick={corrigirIa} disabled={palavrasN < 3 || pensando} aria-busy={pensando}>{pensando ? "Corrigindo…" : "Corrigir com IA"}</button>{/if}
      <button class="botao" onclick={novo}>Começar outro</button>
    </div>
    <QuisDizer fonte="escrita" />
    {#if semOlhar !== null}<p class="nota-reescrita">Reescreva o mesmo texto de memória, sem olhar. Ao concluir, ele vira a versão seguinte, e o histórico mostra se as marcas caíram. <button class="link" onclick={() => { texto = semOlhar ?? ""; semOlhar = null; }}>Desistir e ver o anterior</button></p>{/if}
    {#if concluido}<p class="feito" role="status">{concluido.erros ? `${concluido.erros} ${concluido.erros === 1 ? "erro foi" : "erros foram"} para o banco de erros.` : "Concluído sem marcas."}
      {#if concluido.erros || corrigido}<button class="botao pequeno" onclick={reescreverSemOlhar}>Reescrever sem olhar</button>{/if}</p>{/if}
    {#if erroIa}<p role="alert">{erroIa}</p>{/if}
    {#if diff}
      <div class="ia">
        <p class="rotulo">Versão corrigida pela IA (pode errar), com as mudanças marcadas</p>
        <p lang="en" class="diff">
          {#each diff.ops as op, k (k)}
            {#if op.tipo === "ok"}{op.esperado}{:else if op.tipo === "troca"}<s>{op.digitado}</s> <ins>{op.esperado}</ins>{:else if op.tipo === "falta"}<ins>{op.esperado}</ins>{:else}<s>{op.digitado}</s>{/if}{" "}
          {/each}
        </p>
        <button class="botao pequeno" onclick={() => { texto = corrigido; diff = null; }}>Usar a versão corrigida</button>
      </div>
    {/if}
  </section>
</Exercicio>

<style>
  .acoes-tema { display: flex; gap: var(--e2); flex-wrap: wrap; }
  .nota-reescrita { color: var(--grafite); }
  .hist .aberto { font-weight: 700; }
  .tema { display: flex; gap: var(--e3); align-items: center; flex-wrap: wrap; justify-content: space-between; }
  .tema p { margin: 0; color: var(--tinta) !important; font-size: var(--t0) !important; }
  textarea { font: inherit; font-size: var(--t1); line-height: 1.6; padding: 12px 14px; border-radius: var(--r-controle); border: 1px solid var(--linha-forte); background: var(--papel); color: var(--tinta); width: 100%; box-sizing: border-box; resize: vertical; }
  .texto-marcas { white-space: pre-wrap; font-size: var(--t0) !important; color: var(--tinta) !important; line-height: 1.7; }
  mark { background: none; color: inherit; text-decoration: underline wavy var(--nota-1); text-underline-offset: 3px; }
  mark.dica { text-decoration-color: var(--nota-2); }
  .conta { font-variant-numeric: tabular-nums; }
  .acoes { display: flex; gap: var(--e2); flex-wrap: wrap; }
  .marcas { list-style: none; margin: 0; padding: 0; display: grid; gap: var(--e3); }
  .marcas li { display: grid; gap: 4px; padding-left: var(--e2); border-left: 3px solid var(--nota-1); }
  .marcas li.dica { border-color: var(--nota-2); }
  .marcas p { margin: 0; }
  .explica { color: var(--grafite); font-size: var(--t-1); }
  .botao.pequeno { padding: 5px 10px; font-size: var(--t-1); }
  .feito { color: var(--tinta) !important; font-weight: 600; }
  .ia { border-left: 3px solid var(--marca); padding: var(--e2) var(--e3); background: var(--papel); display: grid; gap: var(--e2); }
  .ia p { margin: 0; }
  .rotulo { color: var(--grafite); font-size: var(--t-1); font-weight: 600; }
  .diff { line-height: 1.7; }
  .diff s { color: var(--nota-1-texto); }
  .diff ins { color: var(--nota-3-texto); text-decoration: none; font-weight: 700; }
  .hist { list-style: none; margin: 0; padding: 0; display: grid; gap: 4px; }
  .link { font: inherit; border: 0; background: none; color: var(--marca); cursor: pointer; padding: 0; text-decoration: underline; text-align: left; }
</style>
