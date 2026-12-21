<!--
  Importar um baralho compartilhado (.apkg) ou uma planilha (CSV) para dentro da coleção, sem
  trocá-la (auditoria r11, 06-4; rodada 3, pacote I). O importador é o do Anki (importar.rs).
  O botão abre o seletor de arquivo; a caixa mostra o envio, as escolhas (no CSV: separador, tipo
  de nota, baralho, a coluna de cada campo e a prévia das primeiras linhas) e, no fim, o resumo
  do que entrou. Antes de importar, o núcleo faz um backup.
-->
<script lang="ts">
  import Folha from "./Folha.svelte";
  import Icone from "./Icone.svelte";
  import { importacao, type Delimitador, type Duplicadas, type EscolhasCsv, type MetadadosCsv, type ResumoImportacao } from "./nucleo";

  let { onmudou, desligado = false, classe = "botao" }: { onmudou: () => void; desligado?: boolean; classe?: string } = $props();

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
    linhaPrevia = 0;
    tipo = 0; campos = []; baralho = 0; baralhoNovo = "";
    etapa = "enviando";
    aberta = true;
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

  // ---- a prévia: cada linha da planilha como o cartão que ela vira
  let linhaPrevia = $state(0);
  /** os dois primeiros campos com coluna escolhida são a frente e o verso */
  const faces = $derived.by(() => {
    if (!meta || !tipoAtual || !meta.previa.length) return [];
    const l = meta.previa[Math.min(linhaPrevia, meta.previa.length - 1)] ?? [];
    return tipoAtual.campos.slice(0, 2).map((nome, i) => ({ nome: nomeCampo(nome), texto: campos[i] ? semHtml(l[campos[i] - 1] ?? "") : "" }));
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

<button class={classe} onclick={() => seletor?.click()} disabled={desligado}>{#if classe.includes("acao")}<span>Importar<em>Planilha ou baralho do Anki</em></span><Icone nome="seta" tamanho={18} />{:else}Importar planilha ou baralho{/if}</button>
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
      {#if meta.previa.length > 1}
        <div class="anda">
          <button type="button" onclick={() => (linhaPrevia = Math.max(0, linhaPrevia - 1))} disabled={linhaPrevia === 0} aria-label="Linha anterior"><Icone nome="voltar" tamanho={20} /></button>
          <span>Linha {linhaPrevia + 1} da prévia</span>
          <button type="button" onclick={() => (linhaPrevia = Math.min(meta!.previa.length - 1, linhaPrevia + 1))} disabled={linhaPrevia >= meta.previa.length - 1} aria-label="Próxima linha"><Icone nome="seta" tamanho={20} /></button>
        </div>
      {/if}
    {/if}

    {#if tipoAtual}
      {#each tipoAtual.campos as campo, i (i)}
        <label class="v-campo"><span>{nomeCampo(campo)}</span>
          <select bind:value={campos[i]} disabled={lendo}>
            <option value={0}>Nenhuma coluna</option>
            {#each colunas as c (c.n)}<option value={c.n}>{c.rotulo}</option>{/each}
          </select></label>
      {/each}
      {#if tipoAtual.campos.length === 2}<button type="button" class="v-quieto troca" onclick={trocarLados}>Trocar frente e verso</button>{/if}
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
          {#each meta.tipos as t (t.id)}<option value={t.id}>{t.nome}</option>{/each}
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
      <p class="grande-numero">{plural(resumo.novas, "cartão novo", "cartões novos")}</p>
      <p class="v-apoio maior">{#if resumo.atualizadas}{plural(resumo.atualizadas, "atualizado", "atualizados")}. {/if}{#if resumo.ignoradas}{plural(resumo.ignoradas, "ficou de fora", "ficaram de fora")}{motivos ? `: ${motivos}` : ""}. {/if}O backup de antes está em Ajustes, Dados e backups.</p>
      {#if resumo.exemplos.novas.length}<ul class="exemplos">{#each resumo.exemplos.novas.map(semHtml).filter(Boolean) as e (e)}<li>{e}</li>{/each}</ul>{/if}
    </div>
  {/if}
  {#if erro}<p class="v-erro" role="alert">{erro}</p>{/if}

  {#snippet rodape()}
    {#if etapa === "feito"}<button type="button" class="v-grande" onclick={fechar}>Pronto</button>
    {:else if etapa === "apkg" || etapa === "csv"}<button type="button" class="v-grande" onclick={importar} disabled={lendo || !nome}>Importar</button>{/if}
  {/snippet}
</Folha>
{/if}

<style>
  .arquivo { margin: 0 0 18px; color: var(--grafite); font-size: 16px; overflow-wrap: anywhere; }
  .maior { margin-bottom: 14px; font-size: 16px; }
  .andamento { display: flex; align-items: center; gap: 13px; margin: 20px 0; font-size: 17px; font-weight: 620; }
  .previa { margin-bottom: 4px; }
  .anda { display: flex; align-items: center; justify-content: space-between; margin-bottom: 18px; font-size: 15px; color: var(--grafite); }
  .anda button { width: 44px; height: 44px; display: grid; place-items: center; border: 0; background: none; color: var(--tinta); cursor: pointer; }
  .anda button:disabled { color: var(--linha-forte); cursor: default; }
  .troca { margin: -8px 0 12px; }
  details { border-top: 1px solid var(--linha); }
  summary { min-height: 52px; display: flex; align-items: center; justify-content: space-between; font-weight: 640; cursor: pointer; list-style: none; }
  summary::-webkit-details-marker { display: none; }
  summary::after { content: ""; width: 9px; height: 9px; margin-right: 6px; border: solid var(--grafite); border-width: 0 2.2px 2.2px 0; transform: rotate(45deg) translate(-3px, -3px); transition: transform 160ms; }
  details[open] summary::after { transform: rotate(-135deg) translate(-2px, -2px); }
  .grande-numero { margin: 6px 0 10px; font-size: 31px; line-height: 1.1; font-weight: 760; font-stretch: 112%; letter-spacing: -0.022em; }
  .exemplos { list-style: none; margin: 0; padding: 0; }
  .exemplos li { padding: 12px 0; border-top: 1px solid var(--linha); font-weight: 620; overflow-wrap: anywhere; }
</style>
