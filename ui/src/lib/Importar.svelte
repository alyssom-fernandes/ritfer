<!--
  Importar um baralho compartilhado (.apkg) ou uma planilha (CSV) para dentro da coleção, sem
  trocá-la (auditoria r11, 06-4; rodada 3, pacote I). O importador é o do Anki (importar.rs).
  O botão abre o seletor de arquivo; a caixa mostra o envio, as escolhas (na planilha: a coluna de
  cada campo, a linha dos títulos, as colunas que sobram, o baralho, o tipo e o separador, com a
  prévia como cartão) e, no fim, o que entrou, com "Desfazer". Uma planilha começa sempre em frente
  e verso (nunca no último tipo usado) e num baralho com o nome dela; coluna que sobra não vira
  etiqueta sozinha. Antes de importar, o núcleo faz um backup.
-->
<script lang="ts">
  import Folha from "./Folha.svelte";
  import Icone from "./Icone.svelte";
  import { acaoFeita, avisar, desfazer, type AcaoFeita } from "./desfazer.svelte";
  import { importacao, navegador, nucleo, type OpcoesNovoCartao, type Delimitador, type Duplicadas, type EscolhasCsv, type MetadadosCsv, type ResumoImportacao } from "./nucleo";

  import { onMount } from "svelte";
  let { onmudou, desligado = false, classe = "botao", arquivoInicial, onfim }: { onmudou: () => void; desligado?: boolean; classe?: string;
    /** já com o arquivo (quem o abriu foi a tela de criar cartões): sem botão, começa sozinho */
    arquivoInicial?: File; onfim?: () => void } = $props();
  onMount(() => { if (arquivoInicial) void comecar(arquivoInicial); });
  // com o baralho lido, só falta o sim: no teclado, Enter importa
  let botaoImportar = $state<HTMLButtonElement>();
  $effect(() => { if (etapa === "apkg" && !lendo && botaoImportar && matchMedia("(hover: hover)").matches) botaoImportar.focus(); });

  let seletor = $state<HTMLInputElement>();
  let aberta = $state(false);
  type Etapa = "enviando" | "apkg" | "csv" | "importando" | "feito";
  let etapa = $state<Etapa>("enviando");
  let arquivo = $state<{ nome: string; bytes: number; tipo: "apkg" | "csv" } | null>(null);
  /** o nome no núcleo, depois do envio */
  let nome = $state<string | null>(null);
  let enviado = $state(0);
  let erro = $state("");
  let resumo = $state<ResumoImportacao | null>(null);
  // .apkg
  let agendamento = $state(false);
  // CSV
  let meta = $state<MetadadosCsv | null>(null);
  let delimitador = $state<Delimitador>("virgula");
  let html = $state(false);
  /** o id do tipo de nota, ou "coluna" quando o arquivo traz o tipo de cada linha */
  let tipo = $state<number | "coluna">(0);
  let campos = $state<number[]>([]);
  /** o id do baralho, "coluna" (do arquivo) ou "novo" */
  let baralho = $state<number | "coluna" | "novo">(0);
  let baralhoNovo = $state("");
  let colunaEtiquetas = $state(0);
  let etiquetas = $state("");
  let duplicadas = $state<Duplicadas>("atualizar");
  let lendo = $state(false);
  /** avisa quem abriu só ao fechar: a tela de fora pode se refazer e levaria a caixa junto */
  let importou = false;
  /** quantos cartões entraram (o resumo do Anki conta textos, não cartões) */
  let entraram = $state(0);

  // ---- a linha dos títulos e as colunas que sobram
  /** a primeira linha são os títulos das colunas? reconhecido ao abrir; a pessoa desliga */
  let titulo = $state(false);
  /** as colunas a mais que a pessoa mandou para o verso */
  let juntas = $state<number[]>([]);
  /** quantas linhas viram cartão; nulo enquanto não se sabe */
  let linhas = $state<number | null>(null);
  let tiposDaqui = $state<OpcoesNovoCartao["tipos"]>([]);
  async function contarLinhas() {
    linhas = null;
    if (!nome) return;
    const de = nome, com = titulo;
    try {
      const r = await importacao.csvPreparar(de, { pular_primeira: com, delimitador, ...(typeof tipo === "number" ? { tipo_id: tipo } : {}) });
      if (nome === de && titulo === com) linhas = r.linhas;
    } catch { /* sem a conta, o botão diz só "Importar" */ }
  }
  /** as linhas da prévia que viram cartão */
  const previa = $derived(!meta ? [] : titulo ? meta.previa.slice(1) : meta.previa);
  /** o nome de uma coluna, se há */
  const tituloDe = (n: number) => semHtml(meta?.colunas[n - 1] || (titulo ? meta?.previa[0]?.[n - 1] ?? "" : ""));
  const tipoAtual = $derived(meta?.tipos.find((t) => t.id === tipo) ?? null);
  /** o que não vai para lugar nenhum: a tela oferece pôr no verso */
  const sobram = $derived(!meta || !tipoAtual || tipoAtual.campos.length < 2 ? [] : meta.colunas.map((_, i) => i + 1)
    .filter((n) => !campos.includes(n) && n !== colunaEtiquetas && !(meta!.baralho && "coluna" in meta!.baralho && meta!.baralho.coluna === n) && n !== meta!.coluna_guid));
  const noVerso = $derived(sobram.filter((n) => juntas.includes(n)));
  /** o verso com as colunas juntas, cada parte com o nome dela, como o núcleo escreve */
  const comNome = (n: number, valor: string) => (valor ? `${tituloDe(n) || `Coluna ${n}`}: ${valor}` : "");
  const estoque = $derived(tiposDaqui.find((t) => t.id === tipo)?.estoque ?? null);
  /** cartões por linha, nos tipos em que é sempre o mesmo número */
  const porLinha = $derived(estoque === 0 || estoque === 3 ? 1 : estoque === 1 ? 2 : null);
  const nomeTipo = (t: { id: number; nome: string }) => {
    const e = tiposDaqui.find((x) => x.id === t.id)?.estoque ?? null;
    return e === null ? t.nome : NOMES_TIPO[e] ?? t.nome;
  };
  const NOMES_TIPO = ["Frente e verso", "Frente e verso, mais o invertido", "Frente e verso, invertido opcional", "Digitar a resposta", "Lacunas no texto"];

  const SEPARADORES: { id: Delimitador; rotulo: string }[] = [
    { id: "virgula", rotulo: "Vírgula" }, { id: "ponto-e-virgula", rotulo: "Ponto e vírgula" },
    { id: "tab", rotulo: "Tabulação" }, { id: "barra", rotulo: "Barra vertical (|)" },
    { id: "dois-pontos", rotulo: "Dois-pontos" }, { id: "espaco", rotulo: "Espaço" },
  ];
  const mb = (b: number) => (b < 1024 * 1024 ? `${Math.max(1, Math.round(b / 1024))} KB` : `${(b / 2 ** 20).toFixed(1).replace(".", ",")} MB`);
  const semHtml = (t: string) => t.replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/\s+/g, " ").trim();
  const mensagem = (e: unknown) => (e instanceof Error ? e.message : String(e));

  /** "Coluna 2: verso" (o nome que o arquivo dá) ou "Coluna 2: tradução 1" (a primeira linha). */
  const colunas = $derived.by(() => {
    if (!meta) return [];
    return meta.colunas.map((rotulo, i) => {
      const exemplo = semHtml(rotulo || meta!.previa[0]?.[i] || "").slice(0, 30);
      return { n: i + 1, rotulo: !exemplo ? `Coluna ${i + 1}` : rotulo || titulo ? exemplo : `Coluna ${i + 1}: ${exemplo}` };
    });
  });

  function escolher(e: Event & { currentTarget: HTMLInputElement }) {
    const f = e.currentTarget.files?.[0];
    e.currentTarget.value = "";
    if (f) void comecar(f);
  }

  async function comecar(f: File) {
    const ext = f.name.split(".").pop()?.toLowerCase() ?? "";
    if (ext === "colpkg") {
      // o .colpkg troca a coleção inteira: é o "Importar backup do Anki", logo abaixo
      erro = "Este arquivo é um backup da coleção inteira (.colpkg). Use Importar backup do Anki.";
    } else if (!["apkg", "csv", "tsv", "txt"].includes(ext)) {
      erro = "Escolha um baralho do Anki (.apkg) ou uma planilha (.csv, .tsv ou .txt).";
    } else erro = "";
    arquivo = { nome: f.name, bytes: f.size, tipo: ext === "apkg" ? "apkg" : "csv" };
    nome = null; resumo = null; meta = null; enviado = 0; agendamento = false;
    linhaPrevia = 0;
    tipo = 0; campos = []; baralho = 0; baralhoNovo = "";
    titulo = false; juntas = []; linhas = null; entraram = 0;
    etapa = "enviando";
    aberta = true;
    if (erro) return;
    try {
      dizBaralho = arquivo.tipo === "csv" && /^#deck:/mi.test(await f.slice(0, 4096).text());
      nome = await importacao.enviar(f, (feito) => (enviado = feito));
      if (arquivo.tipo === "apkg") etapa = "apkg";
      else {
        tiposDaqui = await navegador.opcoesNovoCartao().then((o) => o.tipos, () => []);
        await lerCsv({}, true);
        etapa = "csv";
      }
    } catch (x) {
      erro = `O arquivo não foi lido: ${mensagem(x)}`;
    }
  }

  /** o arquivo declara o baralho (`#deck:`)? senão, o que o Anki devolve é o último usado */
  let dizBaralho = false;
  /** Lê a planilha (de novo) e põe nas escolhas o que o Anki sugere. */
  async function lerCsv(opcoes: { delimitador?: Delimitador; tipo_id?: number; html?: boolean }, primeira = false) {
    if (!nome) return;
    lendo = true;
    erro = "";
    try {
      // o baralho escolhido fica: ele não muda a leitura
      const m = await importacao.csvMetadados(nome, opcoes);
      meta = m;
      delimitador = m.delimitador;
      html = m.html;
      if (m.tipo && "coluna" in m.tipo) { tipo = "coluna"; campos = []; }
      else if (m.tipo) { tipo = m.tipo.id; campos = [...m.tipo.campos]; }
      if (primeira) titulo = !!m.cabecalho_provavel;
      juntas = [];
      if (!baralho || (baralho === "coluna" && !(m.baralho && "coluna" in m.baralho))) {
        // o que o arquivo manda; sem isso, um baralho com o nome da planilha, e não o último usado
        const doArquivo = (arquivo?.nome ?? "").replace(/\.[^.]+$/, "").replace(/[_\s]+/g, " ").replace(/::/g, " ").trim() || "Planilha";
        const igual = m.baralhos.find((b) => b.nome.toLowerCase() === doArquivo.toLowerCase());
        if (m.baralho && "coluna" in m.baralho) baralho = "coluna";
        else if (m.baralho && "nome" in m.baralho) { baralho = "novo"; baralhoNovo = m.baralho.nome; }
        else if (m.baralho && "id" in m.baralho && dizBaralho) baralho = m.baralho.id;
        else if (igual) baralho = igual.id;
        else { baralho = "novo"; baralhoNovo = doArquivo; }
      }
      void contarLinhas();
      colunaEtiquetas = m.coluna_etiquetas;
      etiquetas = m.etiquetas.join(" ");
      duplicadas = m.duplicadas;
    } catch (x) {
      erro = `A planilha não foi lida: ${mensagem(x)}`;
    } finally {
      lendo = false;
    }
  }

  const mudarSeparador = () => lerCsv({ delimitador, html, ...(typeof tipo === "number" ? { tipo_id: tipo } : {}) });
  // o Anki refaz o mapeamento das colunas pelo nome dos campos do tipo novo
  const mudarTipo = () => { if (typeof tipo === "number") void lerCsv({ delimitador, html, tipo_id: tipo }); };

  async function importar() {
    if (!nome || !arquivo) return;
    erro = "";
    if (arquivo.tipo === "csv") {
      if (typeof tipo === "number" && !campos.some((c) => c > 0)) { erro = "Escolha a coluna de pelo menos um campo."; return; }
      if (baralho === "novo" && !baralhoNovo.trim()) { erro = "Escreva o nome do baralho novo."; return; }
    }
    etapa = "importando";
    try {
      const antes = await nucleo.resumo().then((r) => r.cartoes);
      if (arquivo.tipo === "apkg") resumo = await importacao.apkg(nome, agendamento);
      else {
        let de = nome, lugares = $state.snapshot(campos), etiquetasEm = colunaEtiquetas;
        // sem a linha dos títulos, ou com colunas juntas no verso: o núcleo escreve outra planilha, e
        // as colunas dela mudam de lugar (a junta fica onde estava a primeira que entrou nela)
        if (titulo || noVerso.length) {
          const verso = noVerso.length ? [...(campos[1] ? [campos[1]] : []), ...noVerso] : [];
          const p = await importacao.csvPreparar(nome, { pular_primeira: titulo, delimitador, ...(typeof tipo === "number" ? { tipo_id: tipo } : {}),
            ...(verso.length ? { juntar: [{ campo: "Verso", colunas: verso, rotular: true }] } : {}) });
          de = p.nome;
          if (verso.length) {
            const novas: number[] = [], lugar = Math.min(...verso);
            meta!.colunas.forEach((_, i) => { if (i + 1 === lugar) novas.push(-1); if (!verso.includes(i + 1)) novas.push(i + 1); });
            const em = (n: number) => (n ? novas.indexOf(n) + 1 : 0);
            lugares = lugares.map((n, i) => (i === 1 ? novas.indexOf(-1) + 1 : em(n)));
            etiquetasEm = em(etiquetasEm);
          }
        }
        const escolhas: EscolhasCsv = {
          delimitador, html, coluna_etiquetas: etiquetasEm, duplicadas,
          etiquetas: etiquetas.split(/\s+/).filter(Boolean),
          ...(tipo === "coluna" ? { coluna_tipo: (meta?.tipo as { coluna: number }).coluna } : { tipo_id: tipo, campos: lugares }),
          ...(baralho === "coluna" ? { coluna_baralho: (meta?.baralho as { coluna: number }).coluna }
            : baralho === "novo" ? { baralho_nome: baralhoNovo.trim() } : { baralho_id: baralho }),
        };
        resumo = await importacao.csv(de, escolhas);
        if (de !== nome) void importacao.descartar(nome).catch(() => {});
      }
      entraram = Math.max(0, (await nucleo.resumo()).cartoes - antes);
      nome = null;
      etapa = "feito";
      importou = true; feita = acaoFeita();
    } catch (x) {
      erro = `Nada foi importado: ${mensagem(x)}`;
      etapa = arquivo.tipo;
    }
  }

  // ---- a prévia: cada linha da planilha como o cartão que ela vira
  let linhaPrevia = $state(0);
  /** os dois primeiros campos com coluna escolhida são a frente e o verso */
  const faces = $derived.by(() => {
    if (!meta || !tipoAtual || !previa.length) return [];
    const l = previa[Math.min(linhaPrevia, previa.length - 1)] ?? [];
    const valor = (n: number) => (n ? semHtml(l[n - 1] ?? "") : "");
    return tipoAtual.campos.slice(0, 2).map((nome, i) => ({ nome: nomeCampo(nome),
      texto: i === 1 && noVerso.length ? [campos[1], ...noVerso].filter(Boolean).map((n) => comNome(n, valor(n))).filter(Boolean).join("\n") : valor(campos[i]) }));
  });
  const NOMES: Record<string, string> = { Front: "Frente", Back: "Verso", Text: "Texto", "Back Extra": "Verso extra", Extra: "Extra" };
  const nomeCampo = (n: string) => NOMES[n] ?? n;
  function trocarLados() { [campos[0], campos[1]] = [campos[1], campos[0]]; }

  function fechar() {
    aberta = false;
    aoFechar();
  }
  function aoFechar() {
    // desistiu antes de importar: o arquivo enviado sai do aparelho
    if (nome && etapa !== "importando") void importacao.descartar(nome).catch(() => {});
    nome = null;
    arquivo = null;
    if (importou) {
      importou = false;
      if (!desfez) avisar(entraram ? `${plural(entraram, "cartão importado", "cartões importados")}.` : "Importado.");
      desfez = false;
      onmudou();
    }
    onfim?.();
  }
  let desfez = false, feita: AcaoFeita | undefined;
  async function voltarAtras() {
    if (!(await desfazer(feita))) return;
    desfez = true;
    fechar();
  }

  const plural = (n: number, um: string, varios: string) => `${n.toLocaleString("pt-BR")} ${n === 1 ? um : varios}`;
  const motivos = $derived.by(() => {
    if (!resumo) return "";
    const m = resumo.motivos, l: string[] = [];
    if (m.iguais) l.push(plural(m.iguais, "já existia igual ou mais nova", "já existiam iguais ou mais novas"));
    if (m.conflito) l.push(plural(m.conflito, "em conflito com um cartão seu", "em conflito com cartões seus"));
    if (m.mesmo_primeiro_campo) l.push(plural(m.mesmo_primeiro_campo, "com a frente igual à de um cartão seu", "com a frente igual à de cartões seus"));
    if (m.sem_tipo) l.push(plural(m.sem_tipo, "sem tipo", "sem tipo"));
    if (m.sem_baralho) l.push(plural(m.sem_baralho, "sem baralho", "sem baralho"));
    if (m.primeiro_campo_vazio) l.push(plural(m.primeiro_campo_vazio, "com a frente vazia", "com a frente vazia"));
    return l.join("; ");
  });
</script>

{#if !arquivoInicial}<button class={classe} onclick={() => seletor?.click()} disabled={desligado}>{#if classe.includes("acao")}<span>Importar<em>Planilha ou baralho do Anki</em></span><Icone nome="seta" tamanho={18} />{:else}Importar planilha ou baralho{/if}</button>{/if}
<input bind:this={seletor} type="file" accept=".apkg,.csv,.tsv,.txt" hidden onchange={escolher} />

{#if aberta}
<Folha titulo={arquivo?.tipo === "csv" ? "Importar planilha" : "Importar baralho"} alta={etapa === "csv"} podeFechar={() => etapa !== "importando"} onfechar={fechar}>
  {#if arquivo}<p class="arquivo">{arquivo.nome}, {mb(arquivo.bytes)}.{#if etapa === "csv" && faces.length}{" "}Veja como cada linha vira cartão.{/if}</p>{/if}

  {#if etapa === "enviando" && !erro}
    <p class="andamento" role="status"><i class="v-vira" aria-hidden="true"></i>Lendo o arquivo, {arquivo?.bytes ? Math.round((enviado / arquivo.bytes) * 100) : 0}%</p>
  {:else if etapa === "apkg"}
    <p class="v-apoio maior">Os cartões entram junto com os seus; nada da sua coleção é trocado. Antes, o Ritfer guarda um backup.</p>
    <button type="button" class="v-op" role="switch" aria-checked={agendamento} onclick={() => (agendamento = !agendamento)}>
      <span>Trazer o histórico de estudo<em>Deixe desligado num baralho baixado da internet</em></span><i class="v-chave"></i></button>
  {:else if etapa === "csv" && meta}
    {#if faces.length}
      <div class="v-escreve previa" aria-live="polite">
        {#each faces as f (f.nome)}<div class="face"><span class="rotulo">{f.nome}</span><b class="fixo">{f.texto || "(vazio)"}</b></div>{/each}
      </div>
      {#if previa.length > 1}
        <div class="anda">
          <button type="button" onclick={() => (linhaPrevia = Math.max(0, linhaPrevia - 1))} disabled={linhaPrevia === 0} aria-label="Linha anterior"><Icone nome="voltar" tamanho={20} /></button>
          <span>Linha {linhaPrevia + 1} da prévia</span>
          <button type="button" onclick={() => (linhaPrevia = Math.min(previa.length - 1, linhaPrevia + 1))} disabled={linhaPrevia >= previa.length - 1} aria-label="Próxima linha"><Icone nome="seta" tamanho={20} /></button>
        </div>
      {/if}
    {/if}

    {#if linhas !== null}<p class="quantas" role="status">{plural(linhas, "linha", "linhas")}{porLinha ? `, ${plural(linhas * porLinha, "cartão", "cartões")}` : ""}.</p>{/if}
    <button type="button" class="v-op" role="switch" aria-checked={titulo} disabled={lendo || meta.previa.length < 2} onclick={() => { titulo = !titulo; linhaPrevia = 0; void contarLinhas(); }}>
      <span>A primeira linha é título<em>{titulo ? `${meta.previa[0]?.map(semHtml).filter(Boolean).slice(0, 4).join(", ")}: não vira cartão` : "Ela também vira cartão"}</em></span><i class="v-chave"></i></button>

    {#if tipoAtual}
      {#each tipoAtual.campos as campo, i (i)}
        <label class="v-campo"><span>{nomeCampo(campo)}</span>
          <select bind:value={campos[i]} disabled={lendo}>
            <option value={0}>Nenhuma coluna</option>
            {#each colunas as c (c.n)}<option value={c.n}>{c.rotulo}</option>{/each}
          </select></label>
      {/each}
      {#if tipoAtual.campos.length === 2}<button type="button" class="v-quieto troca" onclick={trocarLados}>Trocar frente e verso</button>{/if}
      {#if sobram.length}
        <fieldset class="sobram"><legend>{sobram.length === 1 ? "Uma coluna ficou de fora" : `${sobram.length} colunas ficaram de fora`}</legend>
          {#each sobram as n (n)}
            <button type="button" class="v-op" role="switch" aria-checked={juntas.includes(n)} disabled={lendo} onclick={() => (juntas = juntas.includes(n) ? juntas.filter((x) => x !== n) : [...juntas, n].sort((a, b) => a - b))}>
              <span>Pôr no verso: {tituloDe(n) || `coluna ${n}`}<em>{semHtml(previa[0]?.[n - 1] ?? "").slice(0, 40)}</em></span><i class="v-chave"></i></button>
          {/each}
        </fieldset>
      {/if}
    {/if}
    <label class="v-campo"><span>Baralho</span>
      <select bind:value={baralho} disabled={lendo}>
        {#if meta.baralho && "coluna" in meta.baralho}<option value="coluna">Do arquivo (coluna {meta.baralho.coluna})</option>{/if}
        {#each meta.baralhos as b (b.id)}<option value={b.id}>{b.nome}</option>{/each}
        <option value="novo">Novo baralho…</option>
      </select></label>
    {#if baralho === "novo"}<label class="v-campo"><span>Nome do baralho novo</span><input bind:value={baralhoNovo} placeholder="Viagem" autocomplete="off" /></label>{/if}
    <label class="v-campo"><span>Se o cartão já existir</span>
      <select bind:value={duplicadas}>
        <option value="atualizar">Atualizar o que existe</option>
        <option value="manter">Manter o que existe</option>
        <option value="duplicar">Criar outro</option>
      </select></label>

    <details>
      <summary>Separador, tipo, etiquetas e HTML</summary>
      <label class="v-campo"><span>Separador</span>
        <select bind:value={delimitador} disabled={lendo} onchange={(e) => { delimitador = e.currentTarget.value as Delimitador; mudarSeparador(); }}>
          {#each SEPARADORES as s (s.id)}<option value={s.id}>{s.rotulo}</option>{/each}
        </select></label>
      <label class="v-campo"><span>Tipo de cartão</span>
        <select bind:value={tipo} disabled={lendo} onchange={(e) => { const v = e.currentTarget.value; tipo = v === "coluna" ? "coluna" : Number(v); mudarTipo(); }}>
          {#if meta.tipo && "coluna" in meta.tipo}<option value="coluna">Do arquivo (coluna {meta.tipo.coluna})</option>{/if}
          {#each meta.tipos as t (t.id)}<option value={t.id}>{nomeTipo(t)}</option>{/each}
        </select></label>
      <label class="v-campo"><span>Coluna das etiquetas</span>
        <select bind:value={colunaEtiquetas} disabled={lendo}>
          <option value={0}>Nenhuma coluna</option>
          {#each colunas as c (c.n)}<option value={c.n}>{c.rotulo}</option>{/each}
        </select></label>
      <label class="v-campo"><span>Etiquetas em todos</span><input bind:value={etiquetas} placeholder="planilha" autocomplete="off" autocapitalize="off" /></label>
      <button type="button" class="v-op" role="switch" aria-checked={html} disabled={lendo} onclick={() => { html = !html; mudarSeparador(); }}><span>O texto tem HTML</span><i class="v-chave"></i></button>
    </details>
  {:else if etapa === "importando"}
    <p class="andamento" role="status"><i class="v-vira" aria-hidden="true"></i>Guardando um backup e importando…</p>
  {:else if etapa === "feito" && resumo}
    <div role="status">
      <p class="grande-numero">{plural(entraram, "cartão novo", "cartões novos")}</p>
      <p class="v-apoio maior">{[resumo.atualizadas ? `${plural(resumo.atualizadas, "atualizado", "atualizados")}.` : "", resumo.ignoradas ? `${plural(resumo.ignoradas, "ficou de fora", "ficaram de fora")}${motivos ? `: ${motivos}` : ""}.` : "", "O backup de antes está em Ajustes, Dados e backups."].filter(Boolean).join(" ")}</p>
      {#if resumo.exemplos.novas.length}<ul class="exemplos">{#each resumo.exemplos.novas.map(semHtml).filter(Boolean) as e (e)}<li>{e}</li>{/each}</ul>{/if}
    </div>
  {/if}
  {#if erro}<p class="v-erro" role="alert">{erro}</p>{/if}

  {#snippet rodape()}
    {#if etapa === "feito"}<button type="button" class="v-grande" data-foco onclick={fechar}>Pronto</button><button type="button" class="v-quieto" onclick={voltarAtras}>Desfazer</button>
    {:else if etapa === "apkg" || etapa === "csv"}<button type="button" class="v-grande" bind:this={botaoImportar} onclick={importar} disabled={lendo || !nome}>{etapa === "csv" && linhas !== null && porLinha ? `Importar ${plural(linhas * porLinha, "cartão", "cartões")}` : "Importar"}</button>{/if}
  {/snippet}
</Folha>
{/if}

<style>
  .arquivo { margin: 0 0 18px; color: var(--grafite); font-size: 1rem; overflow-wrap: anywhere; }
  .maior { margin-bottom: 14px; font-size: 1rem; }
  .andamento { display: flex; align-items: center; gap: 13px; margin: 20px 0; font-size: 1.0625rem; font-weight: 620; }
  .previa { margin-bottom: 4px; }
  .previa .fixo { white-space: pre-line; }
  .quantas { margin: 0 0 4px; font-weight: 640; }
  .quantas + .v-op { margin-bottom: 18px; }
  .sobram { margin: 0 0 18px; padding: 0; border: 0; }
  .sobram legend { padding: 0; font-size: 0.9375rem; font-weight: 640; }
  .anda { display: flex; align-items: center; justify-content: space-between; margin-bottom: 18px; font-size: 0.9375rem; color: var(--grafite); }
  .anda button { width: 44px; height: 44px; display: grid; place-items: center; border: 0; background: none; color: var(--tinta); cursor: pointer; }
  .anda button:disabled { color: var(--linha-forte); cursor: default; }
  .troca { margin: -8px 0 12px; }
  details { border-top: 1px solid var(--linha); }
  summary { min-height: 52px; display: flex; align-items: center; justify-content: space-between; font-weight: 640; cursor: pointer; list-style: none; }
  summary::-webkit-details-marker { display: none; }
  summary::after { content: ""; width: 9px; height: 9px; margin-right: 6px; border: solid var(--grafite); border-width: 0 2.2px 2.2px 0; transform: rotate(45deg) translate(-3px, -3px); transition: transform 160ms; }
  details[open] summary::after { transform: rotate(-135deg) translate(-2px, -2px); }
  .grande-numero { margin: 6px 0 10px; font-size: min(1.9375rem, 9.69vw); line-height: 1.1; font-weight: 760; font-stretch: 112%; letter-spacing: -0.022em; }
  .exemplos { list-style: none; margin: 0; padding: 0; }
  .exemplos li { padding: 12px 0; border-top: 1px solid var(--linha); font-weight: 620; overflow-wrap: anywhere; }
</style>
