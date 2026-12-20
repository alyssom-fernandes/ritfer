<!--
  Importar um baralho compartilhado (.apkg) ou uma planilha (CSV) para dentro da coleção, sem
  trocá-la (auditoria r11, 06-4; rodada 3, pacote I). O importador é o do Anki (importar.rs).
  O botão abre o seletor de arquivo; a caixa mostra o envio, as escolhas (no CSV: separador, tipo
  de nota, baralho, a coluna de cada campo e a prévia das primeiras linhas) e, no fim, o resumo
  do que entrou. Antes de importar, o núcleo faz um backup.
-->
<script lang="ts">
  import { importacao, type Delimitador, type Duplicadas, type EscolhasCsv, type MetadadosCsv, type ResumoImportacao } from "./nucleo";

  let { onmudou, desligado = false }: { onmudou: () => void; desligado?: boolean } = $props();

  let seletor = $state<HTMLInputElement>();
  let caixa = $state<HTMLDialogElement>();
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
      const exemplo = rotulo || meta!.previa[0]?.[i] || "";
      return { n: i + 1, rotulo: exemplo ? `Coluna ${i + 1}: ${semHtml(exemplo).slice(0, 30)}` : `Coluna ${i + 1}` };
    });
  });
  const tipoAtual = $derived(meta?.tipos.find((t) => t.id === tipo) ?? null);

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
    tipo = 0; campos = []; baralho = 0; baralhoNovo = "";
    etapa = "enviando";
    caixa?.showModal();
    if (erro) return;
    try {
      nome = await importacao.enviar(f, (feito) => (enviado = feito));
      if (arquivo.tipo === "apkg") etapa = "apkg";
      else { await lerCsv({}); etapa = "csv"; }
    } catch (x) {
      erro = `O arquivo não foi lido: ${mensagem(x)}`;
    }
  }

  /** Lê a planilha (de novo) e põe nas escolhas o que o Anki sugere. */
  async function lerCsv(opcoes: { delimitador?: Delimitador; tipo_id?: number; html?: boolean }) {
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
      if (!baralho || (baralho === "coluna" && !(m.baralho && "coluna" in m.baralho))) {
        baralho = m.baralho && "coluna" in m.baralho ? "coluna" : m.baralho && "id" in m.baralho ? m.baralho.id : (m.baralhos[0]?.id ?? 1);
      }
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
      if (arquivo.tipo === "apkg") resumo = await importacao.apkg(nome, agendamento);
      else {
        const escolhas: EscolhasCsv = {
          delimitador, html, coluna_etiquetas: colunaEtiquetas, duplicadas,
          etiquetas: etiquetas.split(/\s+/).filter(Boolean),
          ...(tipo === "coluna" ? { coluna_tipo: (meta?.tipo as { coluna: number }).coluna } : { tipo_id: tipo, campos: $state.snapshot(campos) }),
          ...(baralho === "coluna" ? { coluna_baralho: (meta?.baralho as { coluna: number }).coluna }
            : baralho === "novo" ? { baralho_nome: baralhoNovo.trim() } : { baralho_id: baralho }),
        };
        resumo = await importacao.csv(nome, escolhas);
      }
      nome = null;
      etapa = "feito";
      importou = true;
    } catch (x) {
      erro = `Nada foi importado: ${mensagem(x)}`;
      etapa = arquivo.tipo;
    }
  }

  function fechar() {
    caixa?.close();
  }
  function aoFechar() {
    // desistiu antes de importar: o arquivo enviado sai do aparelho
    if (nome && etapa !== "importando") void importacao.descartar(nome).catch(() => {});
    nome = null;
    arquivo = null;
    if (importou) { importou = false; onmudou(); }
  }

  const plural = (n: number, um: string, varios: string) => `${n.toLocaleString("pt-BR")} ${n === 1 ? um : varios}`;
  const motivos = $derived.by(() => {
    if (!resumo) return "";
    const m = resumo.motivos, l: string[] = [];
    if (m.iguais) l.push(plural(m.iguais, "já existia igual ou mais nova", "já existiam iguais ou mais novas"));
    if (m.conflito) l.push(plural(m.conflito, "em conflito com uma nota sua", "em conflito com notas suas"));
    if (m.mesmo_primeiro_campo) l.push(plural(m.mesmo_primeiro_campo, "com o primeiro campo igual ao de uma nota sua", "com o primeiro campo igual ao de notas suas"));
    if (m.sem_tipo) l.push(plural(m.sem_tipo, "sem tipo de nota", "sem tipo de nota"));
    if (m.sem_baralho) l.push(plural(m.sem_baralho, "sem baralho", "sem baralho"));
    if (m.primeiro_campo_vazio) l.push(plural(m.primeiro_campo_vazio, "com o primeiro campo vazio", "com o primeiro campo vazio"));
    return l.join("; ");
  });
</script>

<button class="botao" onclick={() => seletor?.click()} disabled={desligado}>Importar baralho ou planilha</button>
<input bind:this={seletor} type="file" accept=".apkg,.csv,.tsv,.txt" hidden onchange={escolher} />

<dialog bind:this={caixa} class="importar" aria-labelledby="t-importar" onclose={aoFechar}>
  <div class="corpo">
    <header>
      <h2 id="t-importar">{arquivo?.tipo === "csv" ? "Importar planilha" : "Importar baralho"}</h2>
      {#if arquivo}<p class="arquivo">{arquivo.nome} · {mb(arquivo.bytes)}</p>{/if}
    </header>

    {#if etapa === "enviando" && !erro}
      <p role="status">Lendo o arquivo… {arquivo?.bytes ? Math.round((enviado / arquivo.bytes) * 100) : 0}%</p>
      <progress max={arquivo?.bytes || 1} value={enviado}></progress>
    {:else if etapa === "apkg"}
      <p class="linha-estado">Os cartões entram junto com os seus; nada da sua coleção é trocado. Antes, o Ritfer faz um backup.</p>
      <label class="marcar">
        <input type="checkbox" bind:checked={agendamento} />
        <span>Trazer o histórico de estudo do baralho <small>(deixe desligado num baralho baixado da internet)</small></span>
      </label>
    {:else if etapa === "csv" && meta}
      <div class="grade">
        <label>
          <span class="nome">Separador</span>
          <select bind:value={delimitador} disabled={lendo}
            onchange={(e) => { delimitador = e.currentTarget.value as Delimitador; mudarSeparador(); }}>
            {#each SEPARADORES as s (s.id)}<option value={s.id}>{s.rotulo}</option>{/each}
          </select>
        </label>
        <label>
          <span class="nome">Tipo de nota</span>
          <select bind:value={tipo} disabled={lendo}
            onchange={(e) => { const v = e.currentTarget.value; tipo = v === "coluna" ? "coluna" : Number(v); mudarTipo(); }}>
            {#if meta.tipo && "coluna" in meta.tipo}<option value="coluna">Do arquivo (coluna {meta.tipo.coluna})</option>{/if}
            {#each meta.tipos as t (t.id)}<option value={t.id}>{t.nome}</option>{/each}
          </select>
        </label>
        <label>
          <span class="nome">Baralho</span>
          <select bind:value={baralho} disabled={lendo}>
            {#if meta.baralho && "coluna" in meta.baralho}<option value="coluna">Do arquivo (coluna {meta.baralho.coluna})</option>{/if}
            {#each meta.baralhos as b (b.id)}<option value={b.id}>{b.nome}</option>{/each}
            <option value="novo">Novo baralho…</option>
          </select>
        </label>
        {#if baralho === "novo"}
          <label>
            <span class="nome">Nome do baralho novo</span>
            <input bind:value={baralhoNovo} placeholder="Ex.: Inglês::Planilha" />
          </label>
        {/if}
      </div>

      {#if tipoAtual}
        <fieldset>
          <legend class="nome">Coluna de cada campo</legend>
          {#each tipoAtual.campos as campo, i (i)}
            <label class="mapa">
              <span>{campo}</span>
              <select bind:value={campos[i]} disabled={lendo}>
                <option value={0}>Nenhuma</option>
                {#each colunas as c (c.n)}<option value={c.n}>{c.rotulo}</option>{/each}
              </select>
            </label>
          {/each}
          <label class="mapa">
            <span>Etiquetas</span>
            <select bind:value={colunaEtiquetas} disabled={lendo}>
              <option value={0}>Nenhuma</option>
              {#each colunas as c (c.n)}<option value={c.n}>{c.rotulo}</option>{/each}
            </select>
          </label>
        </fieldset>
      {/if}

      <div class="grade">
        <label>
          <span class="nome">Se a nota já existir</span>
          <select bind:value={duplicadas}>
            <option value="atualizar">Atualizar a que existe</option>
            <option value="manter">Manter a que existe</option>
            <option value="duplicar">Criar outra</option>
          </select>
        </label>
        <label>
          <span class="nome">Etiquetas em todas</span>
          <input bind:value={etiquetas} placeholder="Ex.: planilha" autocomplete="off" />
        </label>
      </div>
      <label class="marcar">
        <input type="checkbox" bind:checked={html} disabled={lendo}
          onchange={(e) => { html = e.currentTarget.checked; mudarSeparador(); }} />
        <span>O texto tem HTML</span>
      </label>

      <!-- a tabela larga rola de lado: com foco, rola pelo teclado -->
      <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
      <div class="previa" role="region" aria-label="Prévia das primeiras linhas" tabindex="0">
        <table>
          <caption>Primeiras linhas</caption>
          <thead><tr>{#each colunas as c (c.n)}<th scope="col">{meta.colunas[c.n - 1] || `Coluna ${c.n}`}</th>{/each}</tr></thead>
          <tbody>
            {#each meta.previa as linha, i (i)}
              <tr>{#each colunas as c (c.n)}<td>{semHtml(linha[c.n - 1] ?? "")}</td>{/each}</tr>
            {/each}
          </tbody>
        </table>
      </div>
    {:else if etapa === "importando"}
      <p role="status">Guardando um backup e importando…</p>
      <progress></progress>
    {:else if etapa === "feito" && resumo}
      <ul class="resumo" role="status">
        <li><strong>{plural(resumo.novas, "nota nova", "notas novas")}</strong></li>
        {#if resumo.atualizadas}<li>{plural(resumo.atualizadas, "nota atualizada", "notas atualizadas")}</li>{/if}
        <li>{plural(resumo.ignoradas, "ignorada", "ignoradas")}{motivos ? `: ${motivos}` : ""}</li>
      </ul>
      {#if resumo.exemplos.novas.length}
        <p class="exemplos">Entre as novas: {resumo.exemplos.novas.map(semHtml).filter(Boolean).join(" · ")}</p>
      {/if}
      <p class="nota">O backup de antes está em Seus dados e backups.</p>
    {/if}

    {#if erro}<p class="erro" role="alert">{erro}</p>{/if}

    <footer>
      {#if etapa === "feito"}
        <button type="button" class="botao principal" onclick={fechar}>Pronto</button>
      {:else}
        <button type="button" class="botao" onclick={fechar} disabled={etapa === "importando"}>Cancelar</button>
        {#if etapa === "apkg" || etapa === "csv"}
          <button type="button" class="botao principal" onclick={importar} disabled={lendo || !nome}>Importar</button>
        {/if}
      {/if}
    </footer>
  </div>
</dialog>

<style>
  .importar {
    width: min(680px, calc(100vw - 24px));
    max-height: calc(100dvh - 24px);
    padding: 0;
    border: 0;
    border-radius: var(--r-palco);
    background: var(--superficie);
    color: var(--tinta);
    box-shadow: var(--sombra-palco), 0 0 0 1px var(--linha);
    overflow-y: auto;
    overscroll-behavior: contain;
  }
  .importar::backdrop { background: rgb(12 11 30 / 0.5); backdrop-filter: blur(3px); }
  .corpo { display: grid; gap: var(--e4); padding: var(--e5); }
  h2 { margin: 0; font-size: var(--t2); letter-spacing: -0.015em; }
  .arquivo { margin: 4px 0 0; color: var(--grafite); font-size: var(--t-1); overflow-wrap: anywhere; }
  .linha-estado, .nota, .exemplos { margin: 0; }
  .nota, .exemplos { color: var(--grafite); font-size: var(--t-1); }
  .grade { display: grid; grid-template-columns: repeat(auto-fit, minmax(190px, 1fr)); gap: var(--e3); }
  label { display: grid; gap: 6px; }
  .nome { font-size: var(--t-1); font-weight: 650; color: var(--grafite); }
  select, input:not([type="checkbox"]) {
    font: inherit;
    font-size: max(1rem, var(--t0));
    color: var(--tinta);
    background: var(--papel);
    border: 1px solid var(--linha-forte);
    border-radius: var(--r-controle);
    padding: 9px 10px;
    width: 100%;
    min-height: 44px;
  }
  select:focus-visible, input:focus-visible { outline: 2px solid var(--foco); outline-offset: 0; border-color: transparent; }
  fieldset { border: 0; margin: 0; padding: 0; display: grid; gap: var(--e2); }
  legend { padding: 0; margin-bottom: var(--e2); }
  .mapa { grid-template-columns: minmax(90px, 0.6fr) 1fr; align-items: center; }
  .mapa span { overflow-wrap: anywhere; }
  .marcar { display: flex; gap: var(--e2); align-items: flex-start; cursor: pointer; }
  .marcar input { width: 18px; height: 18px; margin: 2px 0 0; accent-color: var(--marca); flex: none; }
  .marcar small { display: block; color: var(--grafite); font-size: var(--t-1); }
  .previa { overflow-x: auto; border: 1px solid var(--linha); border-radius: var(--r-controle); }
  table { border-collapse: collapse; width: 100%; font-size: var(--t-1); }
  caption { text-align: left; padding: 8px 10px 4px; font-weight: 650; color: var(--grafite); }
  th, td { text-align: left; padding: 6px 10px; border-top: 1px solid var(--linha); max-width: 16em; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  th { font-weight: 650; }
  progress { width: 100%; accent-color: var(--marca); }
  .resumo { margin: 0; padding-left: 1.1em; display: grid; gap: 4px; }
  .erro { margin: 0; padding: 10px 14px; border-radius: var(--r-controle); box-shadow: inset 3px 0 0 var(--nota-1), inset 0 0 0 1px var(--linha); }
  footer { display: flex; justify-content: flex-end; gap: var(--e2); flex-wrap: wrap; }
  footer .botao { padding: 11px 18px; }
  @media (pointer: coarse) { .marcar { min-height: 44px; align-items: center; } .marcar input { margin: 0; } }
  @media (max-width: 35em) { .corpo { padding: var(--e4); } .mapa { grid-template-columns: 1fr; } }
</style>
