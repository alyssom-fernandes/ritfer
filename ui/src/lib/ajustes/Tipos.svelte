<!-- Os tipos de cartão, para quem quer mexer por dentro: quantos cartões usam cada um e, ao abrir, os campos e o desenho.
     Campo muda na hora, com Desfazer. Frente, verso e estilo se salvam juntos, com um cartão de verdade ao lado; o que
     ficou por salvar espera a pessoa voltar.
     Copyright (C) 2026 Alyssom Fernandes. Licença: GNU AGPL-3.0-or-later -->
<script lang="ts" module>
  interface Modelo { ord?: number; nome: string; frente: string; verso: string }
  /** o que foi escrito e ainda não foi salvo, por tipo: sair da tela não apaga */
  const rascunhos = new Map<number, { modelos: Modelo[]; css: string }>();
</script>
<script lang="ts">
  import { onDestroy, onMount, tick, untrack } from "svelte";
  import { flip } from "svelte/animate";
  import { visualDeFabrica } from "../cartao";
  import Previa from "../criar/Previa.svelte";
  import { tipoPadrao, type CartaoPrevia } from "../criar/previa";
  import { avisar, aviso } from "../desfazer.svelte";
  import Dialogo from "../Dialogo.svelte";
  import Icone from "../Icone.svelte";
  import { nucleo, type MudancaTipo, type TipoCompleto, type TipoResumo } from "../nucleo";
  import { camada } from "../voltar";

  let { servidor = false, abrirJa = null, nivel = $bindable(null), onver }: {
    /** há sincronização ligada: mudar a estrutura obriga a próxima a ser completa, e a tela pergunta antes */
    servidor?: boolean;
    /** o tipo a abrir de saída (o editor do cartão leva até aqui) */
    abrirJa?: number | null;
    /** com um tipo aberto, o título e o voltar dos Ajustes são os dele */
    nivel?: { titulo: string; voltar: () => void } | null;
    /** abre a busca de Matérias com esta consulta */
    onver?: (consulta: string) => void;
  } = $props();

  type Aba = "campos" | "frente" | "verso" | "estilo";
  const ABAS: [Aba, string][] = [["campos", "Campos"], ["frente", "Frente"], ["verso", "Verso"], ["estilo", "Estilo"]];
  const n = new Intl.NumberFormat("pt-BR");
  const conta = (q: number, um: string, varios: string) => `${n.format(q)} ${q === 1 ? um : varios}`;
  const falha = (e: unknown) => (e instanceof Error ? e.message : String(e));

  let lista = $state.raw<TipoResumo[] | null>(null);
  let t = $state.raw<TipoCompleto | null>(null);
  let aba = $state<Aba>("campos"), qual = $state(0);
  let modelos = $state<Modelo[]>([]), css = $state("");
  let agindo = $state(false), erro = $state("");
  let caixa = $state<HTMLElement>();

  /** os que têm cartões vêm antes; dentro de cada grupo, por nome */
  const emOrdem = $derived([...(lista ?? [])].sort((a, b) => +!!b.cartoes - +!!a.cartoes));
  const ler = async () => { try { lista = await nucleo.tiposLer(); erro = ""; } catch (e) { erro = `A lista não abriu: ${falha(e)}`; } };
  onMount(() => { void ler(); if (abrirJa) void abrir(abrirJa); });

  // ---- entrar num tipo e sair dele
  const copia = (x: TipoCompleto) => x.modelos.map((m) => ({ ...m }));
  const mudou = $derived(!!t && (css !== t.css || JSON.stringify(modelos) !== JSON.stringify(copia(t))));
  function receber(x: TipoCompleto) {
    const r = rascunhos.get(x.id);
    t = x; modelos = r ? r.modelos.map((m) => ({ ...m })) : copia(x); css = r?.css ?? x.css;
    qual = Math.min(qual, modelos.length - 1);
  }
  async function abrir(id: number, em: Aba = "campos") {
    erro = "";
    try { qual = 0; aba = em; exemplo = 0; receber(await nucleo.tipoLer(id)); } catch (e) { erro = `O tipo não abriu: ${falha(e)}`; return; }
    await tick(); scrollTo(0, 0);
    document.querySelector<HTMLElement>(".titulo-secao")?.focus({ preventScroll: true });
  }
  async function fechar() {
    const id = t?.id;
    guardarRascunho(); t = null; erro = "";
    await ler(); await tick();
    const linha = caixa?.querySelector<HTMLElement>(`[data-tipo="${id}"]`);
    linha?.focus({ preventScroll: true }); linha?.scrollIntoView({ block: "center" });
  }
  function guardarRascunho() {
    if (!t) return;
    if (mudou) rascunhos.set(t.id, { modelos: $state.snapshot(modelos), css }); else rascunhos.delete(t.id);
  }
  onDestroy(() => { guardarRascunho(); nivel = null; });
  $effect(() => { const nome = t?.nome; nivel = nome === undefined ? null : { titulo: nome, voltar: () => void fechar() }; });
  const aberto = $derived(t !== null);
  $effect(() => (aberto ? camada(() => void fechar()) : undefined));
  // desfeita uma mudança, o que está na tela volta junto
  $effect(() => { if (aviso.mudou) untrack(() => { if (t) { const id = t.id; void nucleo.tipoLer(id).then((x) => { if (t?.id === id) { if (!mudou) rascunhos.delete(id); else guardarRascunho(); receber(x); } }, () => void fechar()); } else void ler(); }); });

  // ---- gravar: mudar a estrutura com a sincronização ligada passa por uma pergunta, uma vez por visita
  interface Pergunta { titulo: string; texto: string; botao: string; perigo?: boolean; fazer: () => void }
  let pergunta = $state.raw<Pergunta | null>(null), aceitou = false;
  const COMPLETA = "Na próxima sincronização, você escolhe qual lado vale: este aparelho ou o AnkiWeb. Estudou em outro lugar? Sincronize antes.";
  async function gravar(m: MudancaTipo, feito: string, depois?: () => void) {
    if (!t || agindo) return;
    agindo = true; erro = "";
    try {
      const r = await nucleo.tipoGravar(t.id, m, { aceitaCompleta: !servidor || aceitou });
      if (r.ok) { const limpo = !mudou; if (limpo) rascunhos.delete(t.id); else if (!depois) guardarRascunho(); depois?.(); receber(r.tipo!); avisar(feito); }
      else pergunta = { titulo: "Mudar e sincronizar tudo depois?", texto: COMPLETA, botao: "Mudar", fazer: () => { aceitou = true; void gravar(m, feito, depois); } };
    } catch (e) { erro = falha(e); } finally { agindo = false; }
  }

  // ---- campos: cada mudança vale na hora
  const comoEstao = () => t!.campos.map((c) => ({ ord: c.ord, nome: c.nome }));
  /** O nome novo entra também no que ainda não foi salvo: {{Campo}}, {{#Campo}} e {{type:Campo}}. */
  const comNome = (html: string, de: string, para: string) =>
    html.replace(/\{\{([#^/]?)((?:[^{}:]+:)*)([^{}]+)\}\}/g, (tudo, s: string, f: string, nome: string) => (nome.trim() === de ? `{{${s}${f}${para}}}` : tudo));
  function renomearCampo(i: number, caixaDoNome: HTMLInputElement) {
    const nome = caixaDoNome.value.trim(), de = t!.campos[i].nome;
    if (!nome || nome === de) { caixaDoNome.value = de; return; }
    if (mudou) modelos = modelos.map((m) => ({ ...m, frente: comNome(m.frente, de, nome), verso: comNome(m.verso, de, nome) }));
    void gravar({ campos: comoEstao().map((c, k) => (k === i ? { ...c, nome } : c)) }, `Agora o campo se chama ${nome}.`).then(() => { if (t && t.campos[i]?.nome !== nome) caixaDoNome.value = t.campos[i]?.nome ?? ""; });
  }
  let novoCampo = $state("");
  function criarCampo() {
    const nome = novoCampo.trim();
    if (nome) void gravar({ campos: [...comoEstao(), { nome }] }, `Campo ${nome} criado.`, () => { novoCampo = ""; });
  }
  async function mover(de: number, para: number, foco = "") {
    if (de === para || para < 0 || para >= t!.campos.length) return;
    const l = comoEstao(), nome = l[de].nome;
    l.splice(para, 0, ...l.splice(de, 1));
    await gravar({ campos: l }, `${nome} mudou de lugar.`);
    await tick();
    // o foco segue o campo; na ponta, vai para o botão que ainda anda
    const li = [...(caixa?.querySelectorAll<HTMLElement>(".campos li") ?? [])].find((x) => x.dataset.campo === nome);
    if (foco) (li?.querySelector<HTMLElement>(`[data-anda="${foco}"]:not(:disabled)`) ?? li?.querySelector<HTMLElement>("[data-anda]:not(:disabled)"))?.focus();
  }
  function tirarCampo(i: number) {
    const c = t!.campos[i], fazer = () => { if (servidor) aceitou = true; void gravar({ campos: comoEstao().filter((_, k) => k !== i) }, `Campo ${c.nome} excluído.`); };
    if (!t!.notas) { fazer(); return; }
    pergunta = { titulo: `Excluir o campo ${c.nome}?`, texto: `O que está nele sai de ${conta(t!.cartoes, "cartão", "cartões")}.${servidor ? ` ${COMPLETA}` : ""}`, botao: "Excluir o campo", perigo: true, fazer };
  }
  let arrasta = $state(-1), sobre = $state(-1);
  function pegar(e: DragEvent, i: number) {
    arrasta = i;
    e.dataTransfer?.setData("text/plain", t!.campos[i].nome);
    const li = (e.currentTarget as HTMLElement).closest("li");
    if (li) e.dataTransfer?.setDragImage(li, 16, 24);
  }
  function soltarEm(e: DragEvent) { e.preventDefault(); const [de, para] = [arrasta, sobre]; arrasta = sobre = -1; if (de >= 0 && para >= 0) void mover(de, para); }

  // ---- frente, verso e estilo
  const m = $derived(modelos[qual]);
  let texto = $state<HTMLTextAreaElement>();
  function por(trecho: string) {
    if (!texto || !m || (aba !== "frente" && aba !== "verso")) return;
    const { selectionStart: a, selectionEnd: b, value } = texto;
    m[aba] = value.slice(0, a) + trecho + value.slice(b);
    void tick().then(() => { texto?.focus(); texto?.setSelectionRange(a + trecho.length, a + trecho.length); });
  }
  const salvar = () => {
    const limpos = $state.snapshot(modelos);
    void gravar({ modelos: limpos, ...(css !== t!.css ? { css } : {}) }, "Tipo salvo.", () => { rascunhos.delete(t!.id); });
  };
  const descartar = () => { rascunhos.delete(t!.id); receber(t!); };
  /** Mais um cartão a cada texto: nasce ao contrário do primeiro, que é o que quase sempre se quer. */
  function novoModelo() {
    const [a, b] = t!.campos.map((c) => c.nome);
    let k = modelos.length + 1;
    while (modelos.some((x) => x.nome === `Cartão ${k}`)) k++;
    modelos = [...modelos, { nome: `Cartão ${k}`, frente: `{{${b ?? a}}}`, verso: `{{FrontSide}}\n\n<hr id=answer>\n\n{{${a}}}` }];
    qual = modelos.length - 1; aba = "frente";
  }
  function tirarModelo() {
    const fora = qual, fazer = () => { modelos = modelos.filter((_, k) => k !== fora); qual = Math.max(0, fora - 1); };
    if (m.ord === undefined || !t!.notas) { fazer(); return; }
    pergunta = { titulo: `Tirar ${m.nome}?`, texto: "Ao salvar, os cartões feitos por ele são excluídos, com o histórico.", botao: "Tirar", perigo: true, fazer };
  }
  const deFabrica = $derived(visualDeFabrica(css));
  const semEstilo = () => { css = tipoPadrao(t!.cloze ? 4 : 0, ["", ""]).css; };

  // ---- a prévia: o que o núcleo desenha com estes modelos, num cartão que já existe
  let previa = $state.raw<CartaoPrevia[]>([]), ruim = $state(""), exemplo = $state(0), revelado = $state(false);
  let vez = 0, relogio: ReturnType<typeof setTimeout> | undefined;
  const semDigitar = (html: string) => html.replace(/\[\[type:[^\]]*\]\]/g, "");
  $effect(() => {
    if (!t || !m) return;
    const pedido = { ord: qual, frente: m.frente, verso: m.verso, css, ...(t.exemplos.length ? { note_id: t.exemplos[exemplo % t.exemplos.length] } : {}) };
    const id = t.id, nome = m.nome, v = ++vez;
    clearTimeout(relogio);
    relogio = setTimeout(() => void nucleo.tipoPrevia(id, pedido).then((r) => {
      if (v !== vez) return;
      previa = [{ ord: pedido.ord, nome, frente: semDigitar(r.frente), verso: semDigitar(r.verso), digitar: r.frente.includes("[[type:") }];
      ruim = "";
    }, (e) => { if (v === vez) ruim = falha(e); }), untrack(() => previa.length) ? 220 : 0);
  });
  onDestroy(() => clearTimeout(relogio));
  $effect(() => { revelado = aba === "verso"; });

  // ---- nome, cópia e fim
  let nomeando = $state<"" | "nome" | "copia" | "novo">(""), nome = $state(""), igualA = $state(0);
  function pedirNome(para: "nome" | "copia" | "novo") {
    nomeando = para; nome = para === "nome" ? t!.nome : para === "copia" ? `${t!.nome} (cópia)` : ""; igualA = t?.id ?? lista?.[0]?.id ?? 0;
  }
  async function nomear() {
    const x = nome.trim(), para = nomeando;
    if (!x) return;
    nomeando = "";
    if (para === "nome") { if (x !== t!.nome) void gravar({ nome: x }, `Agora o tipo se chama ${x}.`); return; }
    try { const novo = await nucleo.tipoCopiar(igualA, x); guardarRascunho(); await abrir(novo.id); avisar(`Tipo ${novo.nome} criado.`); } catch (e) { erro = falha(e); }
  }
  function excluir() {
    const { id, nome: x } = t!;
    const fazer = async () => {
      try { await nucleo.tipoExcluir(id, { aceitaCompleta: true }); rascunhos.delete(id); t = null; avisar(`Tipo ${x} excluído.`); await ler(); } catch (e) { erro = falha(e); }
    };
    pergunta = { titulo: `Excluir o tipo ${x}?`, texto: servidor ? COMPLETA : "Nenhum cartão usa este tipo.", botao: "Excluir o tipo", perigo: true, fazer: () => void fazer() };
  }
</script>

{#snippet outroCartao()}<button class="discreto" onclick={() => exemplo++}>Outro cartão</button>{/snippet}
<section class="bloco tipos" aria-labelledby="t-tipos" bind:this={caixa}>
  <h2 id="t-tipos" class="repete">Tipos de cartão</h2>
  {#if erro}<div class="quadro ruim" role="alert"><p>{erro}</p></div>{/if}
  {#if !t}
    <p class="linha-estado">Cada tipo diz que campos o cartão tem e como ele aparece.</p>
    <ul class="v-linhas">
      {#each emOrdem as x (x.id)}
        <li><button data-tipo={x.id} onclick={() => abrir(x.id)}>
          <span>{x.nome}<em>{x.cartoes ? conta(x.cartoes, "cartão", "cartões") : "Nenhum cartão"}{rascunhos.has(x.id) ? ", com mudança por salvar" : ""}</em></span><Icone nome="seta" tamanho={18} />
        </button></li>
      {/each}
    </ul>
    {#if lista?.length}<div class="acoes"><button onclick={() => pedirNome("novo")}>Novo tipo</button></div>{/if}
  {:else}
    <div class="acoes sobre">
      {#if t.cartoes}<button class="discreto" onclick={() => onver?.(`mid:${t!.id}`)}>Ver {t.cartoes === 1 ? "o cartão" : `os ${n.format(t.cartoes)} cartões`}</button>{:else}<p class="linha-estado">Nenhum cartão</p>{/if}
      <button class="discreto" onclick={() => pedirNome("nome")} disabled={agindo}>Renomear</button>
      <button class="discreto" onclick={() => pedirNome("copia")} disabled={agindo}>Copiar</button>
      {#if !t.notas && (lista?.length ?? 0) > 1}<button class="discreto" onclick={excluir} disabled={agindo}>Excluir</button>{/if}
    </div>
    <div class="editor">
      <div class="lado-a">
        <div class="v-seg" role="radiogroup" aria-label="O que mudar">
          {#each ABAS as [id, rotulo] (id)}<button role="radio" aria-checked={aba === id} onclick={() => (aba = id)}>{rotulo}</button>{/each}
        </div>
        {#if aba === "campos"}
          <!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
          <ul class="campos" ondragover={(e) => { if (arrasta >= 0) e.preventDefault(); }} ondrop={soltarEm}>
            {#each t.campos as c, i (c.nome)}
              <!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
              <li data-campo={c.nome} class:sobre={sobre === i && arrasta !== i} class:acima={arrasta > i} ondragover={() => { if (arrasta >= 0) sobre = i; }} animate:flip={{ duration: 200 }}>
                <!-- svelte-ignore a11y_no_static_element_interactions -->
                <span class="pega" draggable="true" title="Arraste para mudar a ordem" ondragstart={(e) => pegar(e, i)} ondragend={() => (arrasta = sobre = -1)}></span>
                <input value={c.nome} aria-label="Nome do campo {i + 1}" autocomplete="off" autocapitalize="sentences" spellcheck="false" disabled={agindo}
                  onchange={(e) => renomearCampo(i, e.currentTarget)} onkeydown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }} />
                <button data-anda="sobe" class="so-icone sobe" aria-label="Subir {c.nome}" title="Subir" disabled={i === 0 || agindo} onclick={() => mover(i, i - 1, "sobe")}><Icone nome="seta" tamanho={18} /></button>
                <button data-anda="desce" class="so-icone desce" aria-label="Descer {c.nome}" title="Descer" disabled={i === t.campos.length - 1 || agindo} onclick={() => mover(i, i + 1, "desce")}><Icone nome="seta" tamanho={18} /></button>
                <button class="so-icone" aria-label="Excluir o campo {c.nome}" title="Excluir" disabled={t.campos.length === 1 || agindo} onclick={() => tirarCampo(i)}><Icone nome="lixo" tamanho={18} /></button>
              </li>
            {/each}
          </ul>
          <form class="novo" onsubmit={(e) => { e.preventDefault(); criarCampo(); }}>
            <input bind:value={novoCampo} aria-label="Nome do campo novo" placeholder="Novo campo" autocomplete="off" spellcheck="false" />
            <button class="criar" disabled={!novoCampo.trim() || agindo}>Criar</button>
          </form>
          <label class="campo">Campo que ordena a lista
            <select value={t.campo_ordem} disabled={agindo} onchange={(e) => { const i = +e.currentTarget.value; void gravar({ campo_ordem: i }, `A lista segue o campo ${t!.campos[i].nome}.`); e.currentTarget.value = String(t!.campo_ordem); }}>
              {#each t.campos as c, i (c.nome)}<option value={i}>{c.nome}</option>{/each}
            </select></label>
        {:else if aba === "estilo"}
          <label class="codigo"><span>CSS</span><textarea bind:value={css} rows="12" spellcheck="false" autocapitalize="off" autocomplete="off"></textarea></label>
          {#if deFabrica}<p class="nota">Hoje vale o visual do Ritfer. Com um estilo seu, ele sai deste tipo.</p>
          {:else}<p class="nota">Este tipo usa um estilo próprio. <button class="discreto" onclick={semEstilo}>Voltar ao visual do Ritfer</button></p>{/if}
        {:else if m}
          {#if !t.cloze}
            <div class="quais">
              {#if modelos.length > 1}<div class="v-fichas" role="group" aria-label="Qual cartão">{#each modelos as x, k (k)}<button aria-pressed={qual === k} onclick={() => (qual = k)}>{x.nome}</button>{/each}</div>{/if}
              <div class="acoes">
                <button class="discreto" onclick={novoModelo}>Mais um cartão por texto</button>
                {#if modelos.length > 1}<button class="discreto" onclick={tirarModelo}>Tirar {m.nome}</button>{/if}
              </div>
            </div>
          {/if}
          <label class="codigo"><span>{aba === "frente" ? "O que a frente mostra" : "O que o verso mostra"}</span>
            <textarea bind:this={texto} bind:value={m[aba]} rows="9" spellcheck="false" autocapitalize="off" autocomplete="off" aria-invalid={!!ruim} aria-describedby={ruim ? "tipo-ruim" : undefined}></textarea></label>
          {#if ruim}<p class="erro" id="tipo-ruim" role="alert">{ruim}</p>{/if}
          <div class="v-fichas por" role="group" aria-label="Pôr um campo no texto">
            {#if aba === "verso"}<button onclick={() => por("{{FrontSide}}")}>A frente inteira</button>{/if}
            {#each t.campos as c (c.nome)}<button onclick={() => por(t!.cloze ? `{{cloze:${c.nome}}}` : `{{${c.nome}}}`)}>{c.nome}</button>{/each}
          </div>
        {/if}
      </div>
      <div class="lado-b">
        {#if previa.length}<Previa cartoes={previa} {css} bind:revelado vazio={{ frente: "Frente vazia", verso: "Verso vazio" }} acao={t.exemplos.length > 1 ? outroCartao : undefined} />{/if}
      </div>
    </div>
    {#if mudou}
      <div class="salvar">
        <button class="primario" onclick={salvar} disabled={agindo || !!ruim}>Salvar</button>
        <button class="discreto" onclick={descartar} disabled={agindo}>Descartar</button>
      </div>
    {/if}
  {/if}
</section>

{#if pergunta}
  {@const q = pergunta}
  <Dialogo titulo={q.titulo} onfechar={() => (pergunta = null)}>
    <p>{q.texto}</p>
    <button class="v-grande" class:perigoso={q.perigo} onclick={() => { const { fazer } = q; pergunta = null; fazer(); }}>{q.botao}</button>
    <button class="v-quieto" data-foco={q.perigo ? "" : undefined} onclick={() => (pergunta = null)}>Cancelar</button>
  </Dialogo>
{/if}
{#if nomeando}
  <Dialogo titulo={nomeando === "nome" ? "Nome do tipo" : nomeando === "copia" ? "Fazer uma cópia" : "Novo tipo"} onfechar={() => (nomeando = "")}>
    <form onsubmit={(e) => { e.preventDefault(); void nomear(); }}>
      <label class="v-campo"><span>Nome</span><input bind:value={nome} data-foco autocomplete="off" spellcheck="false" /></label>
      {#if nomeando === "novo"}
        <label class="v-campo"><span>Começa igual a</span><select bind:value={igualA}>{#each lista ?? [] as x (x.id)}<option value={x.id}>{x.nome}</option>{/each}</select></label>
      {/if}
      <button class="v-grande" disabled={!nome.trim()}>{nomeando === "nome" ? "Renomear" : "Criar"}</button>
    </form>
  </Dialogo>
{/if}

<style>
  .tipos { container-type: inline-size; }
  .v-linhas { margin: 0; }
  .tipos .sobre { gap: 0 16px; margin-top: -8px; }
  .sobre p { min-height: 44px; display: flex; align-items: center; }
  .editor { display: grid; gap: 22px; }
  .lado-a { min-width: 0; display: grid; gap: 14px; align-content: start; }
  .lado-a .v-seg { margin: 0; }
  .tipos .lado-a.lado-a :is(input, select) { max-width: none; }
  .lado-b { min-width: 0; display: flex; flex-direction: column; align-items: flex-start; gap: 2px; }
  .lado-b > :global(.previa-cartao) { width: 100%; }
  .lado-b > :global(.previa-cartao .mesa) { min-height: 280px; }
  .campos { list-style: none; margin: 0; padding: 0; display: grid; gap: 8px; }
  .campos li { position: relative; display: flex; align-items: center; gap: 2px; }
  .campos li.sobre::after { content: ""; position: absolute; left: 0; right: 0; bottom: -6px; height: 3px; border-radius: 2px; background: var(--marca); }
  .campos li.sobre.acima::after { bottom: auto; top: -6px; }
  .pega { display: none; flex: none; width: 24px; height: 44px; cursor: grab; background: radial-gradient(circle, var(--grafite) 1.3px, transparent 1.7px) center / 6px 6px space; clip-path: inset(13px 6px); }
  .tipos .campos li input { flex: 1; width: 0; margin-right: 4px; font-weight: 620; }
  .so-icone { flex: none; width: 44px; height: 44px; display: grid; place-items: center; padding: 0; border: 0; border-radius: 10px; background: none; color: var(--grafite); cursor: pointer; }
  .so-icone:hover:not(:disabled) { background: var(--superficie-2); color: var(--tinta); }
  .so-icone:disabled { color: var(--linha-forte); cursor: default; }
  .sobe :global(.icone) { transform: rotate(-90deg); }
  .desce :global(.icone) { transform: rotate(90deg); }
  .novo { display: flex; gap: 8px; }
  .tipos .novo input[aria-label] { flex: 1; width: 0; }
  .tipos .novo .criar { flex: none; width: auto; min-height: 52px; }
  .codigo { display: grid; gap: 7px; font-size: 0.9375rem; font-weight: 640; }
  .tipos .codigo textarea { max-width: none; resize: vertical; font-family: ui-monospace, SFMono-Regular, Consolas, "Liberation Mono", monospace; font-size: 1rem; font-weight: 450; line-height: 1.5; tab-size: 2; overflow-wrap: anywhere; }
  .quais { display: grid; gap: 4px; }
  .v-fichas { margin: 0; }
  .por button { min-height: 44px; }
  .salvar { position: sticky; bottom: 0; z-index: 3; display: flex; align-items: center; gap: 8px 20px; padding: 12px 0 max(12px, env(safe-area-inset-bottom)); background: var(--papel); border-top: 1px solid var(--linha); }
  .salvar .primario { min-width: 200px; }
  .perigoso { background: var(--erro); color: var(--papel); }
  @media (hover: hover) and (pointer: fine) { .pega { display: block; } }
  @container (min-width: 47.5rem) {
    .editor { grid-template-columns: minmax(0, 1fr) minmax(320px, 0.82fr); gap: 0 clamp(32px, 4cqi, 64px); align-items: start; }
    .lado-b { position: sticky; top: 28px; }
    .lado-b > :global(.previa-cartao .mesa) { min-height: 340px; }
  }
</style>
