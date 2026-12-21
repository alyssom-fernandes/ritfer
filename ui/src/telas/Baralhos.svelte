<!--
  Baralhos: a árvore de baralhos, cada um dizendo o que tem para hoje ou quando volta, e a busca
  de cartões com a sintaxe do Anki, que é uma tela própria. Tocar num baralho abre as ações dele;
  tocar num resultado abre a nota para editar. Como no navegador do Anki, "Selecionar" marca
  vários resultados para mover, etiquetar, suspender, reativar ou excluir (com confirmação); cada
  ação tem "Desfazer" logo depois. Os resultados vêm em páginas de 50 ("Mostrar mais").
  Teclas: "/" ou Ctrl+K vão para a busca; ↓ e ↑ andam nos resultados; Esc limpa a busca, sai da
  seleção ou volta para os baralhos; Ctrl+Delete exclui os selecionados.
-->
<script lang="ts">
  import Consultar from "../lib/Consultar.svelte";
  import OpcoesBaralho from "../lib/OpcoesBaralho.svelte";
  import Folha from "../lib/Folha.svelte";
  import Dialogo from "../lib/Dialogo.svelte";
  import Importar from "../lib/Importar.svelte";
  import { imersao } from "../lib/imersao.svelte";
  import { onMount, tick } from "svelte";
  import EditarNota from "../lib/EditarNota.svelte";
  import EscolherBaralho from "../lib/EscolherBaralho.svelte";
  import Icone from "../lib/Icone.svelte";
  import { navegador, nucleo, type Alvo, type Baralho, type Busca } from "../lib/nucleo";

  let { onestudar, focarBusca = false, consultaInicial = "", opcoesDe, onoclusao, onnovo }: {
    onestudar: (meta: number, baralho: string, origem: "plano" | "baralho") => void;
    focarBusca?: boolean;
    /** uma busca pronta (um clique nos gráficos de Relatórios) */
    consultaInicial?: string;
    /** abre direto as opções deste baralho (o "Aliviar" dos Relatórios) */
    opcoesDe?: number;
    onoclusao?: () => void;
    onnovo?: () => void;
  } = $props();

  let baralhos = $state<Baralho[]>([]);
  /** daqui a quantos dias volta o próximo cartão de cada baralho sem nada para hoje */
  let voltas = $state<Record<string, number>>({});
  let recolhidos = $state(new Set<number>());
  let erroBaralhos = $state("");
  let carregado = $state(false);

  let consulta = $state("");
  let busca = $state<Busca | null>(null);
  let buscando = $state(false);
  let erroBusca = $state("");
  let campo = $state<HTMLInputElement>();
  let editar = $state<{ card_id?: number; note_id?: number } | null>(null);

  const numero = new Intl.NumberFormat("pt-BR");
  const dia = new Intl.DateTimeFormat("pt-BR", { day: "numeric", month: "long" });
  const diaComAno = new Intl.DateTimeFormat("pt-BR", { day: "numeric", month: "long", year: "numeric" });
  const semana = new Intl.DateTimeFormat("pt-BR", { weekday: "long" });

  async function lerBaralhos() {
    const b = await nucleo.baralhos();
    baralhos = b.baralhos;
    voltas = b.voltas ?? {};
  }
  onMount(async () => {
    try {
      await lerBaralhos();
      const r = new Set<number>();
      const marcar = (l: Baralho[]) => l.forEach((x) => { if (x.recolhido) r.add(x.id); marcar(x.filhos); });
      marcar(baralhos);
      recolhidos = r;
      if (opcoesDe) {
        const achar = (l: Baralho[]): Baralho | undefined => { for (const x of l) { if (x.id === opcoesDe) return x; const y = achar(x.filhos); if (y) return y; } };
        opcoes = achar(baralhos) ?? null;
      }
    } catch (e) {
      erroBaralhos = e instanceof Error ? e.message : String(e);
    } finally {
      carregado = true;
    }
    if (consultaInicial) consulta = consultaInicial;
    if (focarBusca || consultaInicial) void abrirBusca();
  });

  // a busca é uma tela própria; no celular as barras saem e a lista ganha a altura toda
  let naBusca = $state(false);
  $effect(() => (naBusca && !consultando && !opcoes ? imersao.entrar() : undefined));
  async function abrirBusca(q?: string) {
    if (q !== undefined) consulta = q;
    naBusca = true;
    scrollTo(0, 0);
    await tick();
    campo?.focus({ preventScroll: true });
  }
  function sairDaBusca() {
    naBusca = false;
    consulta = "";
    void lerBaralhos().catch(() => {});
  }

  /** A árvore em linhas, com a profundidade; os filhos de um baralho recolhido não aparecem. */
  const linhas = $derived.by(() => {
    const saida: { b: Baralho; nivel: number }[] = [];
    const andar = (l: Baralho[], nivel: number) => {
      for (const b of l) {
        saida.push({ b, nivel });
        if (b.filhos.length && !recolhidos.has(b.id)) andar(b.filhos, nivel + 1);
      }
    };
    andar(baralhos, 0);
    return saida;
  });

  function alternar(id: number) {
    const r = new Set(recolhidos);
    if (r.has(id)) r.delete(id); else r.add(id);
    recolhidos = r;
  }

  // um toque abre o estudo; enquanto o núcleo responde (pode estar numa sincronização), outro
  // toque não enfileira uma segunda sessão
  let abrindo = $state<number | null>(null);
  let erroEstudo = $state("");
  async function estudar(b: Baralho) {
    if (abrindo !== null) return;
    abrindo = b.id;
    erroEstudo = "";
    try {
      await nucleo.escolherBaralho(b.id);
      onestudar(b.novos + b.aprendizado + b.revisao, b.nome, "baralho");
    } catch (e) {
      erroEstudo = `${b.nome} não abriu: ${e instanceof Error ? e.message : e}`;
    } finally {
      abrindo = null;
    }
  }
  /** o baralho e todos os que estão dentro dele (o Consultar busca por did:) */
  const idsDe = (b: Baralho): number[] => [b.id, ...b.filhos.flatMap(idsDe)];
  /** as ações do baralho tocado */
  let aberto = $state<Baralho | null>(null);
  const paraHoje = (b: Baralho) => b.novos + b.aprendizado + b.revisao;
  const nomeCurto = (n: string) => n.split("::").at(-1) ?? n;
  /** a volta mais próxima, contando os baralhos de dentro */
  const proximaVolta = (b: Baralho): number | null => {
    const l = [voltas[b.id], ...b.filhos.map(proximaVolta)].filter((x): x is number => typeof x === "number");
    return l.length ? Math.min(...l) : null;
  };
  /** "amanhã", "na quinta-feira", "em 12 dias", "em 3 de março" */
  function emQuanto(dias: number): string {
    if (dias <= 0) return "hoje";
    if (dias === 1) return "amanhã";
    const d = new Date(); d.setDate(d.getDate() + dias);
    if (dias < 7) { const n = semana.format(d); return `${/^(s[aá]bado|domingo)/.test(n) ? "no" : "na"} ${n}`; }
    if (dias < 60) return `em ${dias} dias`;
    return `em ${(d.getFullYear() === new Date().getFullYear() ? dia : diaComAno).format(d)}`;
  }
  function comoEsta(b: Baralho): string {
    if (paraHoje(b)) return [
      b.novos ? `${numero.format(b.novos)} ${b.novos === 1 ? "novo" : "novos"}` : "",
      b.aprendizado ? `${numero.format(b.aprendizado)} aprendendo` : "",
      b.revisao ? `${numero.format(b.revisao)} para rever` : "",
    ].filter(Boolean).join(", ");
    if (!b.total) return b.filtrado ? "Vazio agora" : "Sem cartões ainda";
    const v = proximaVolta(b);
    return v === null ? "Nada marcado" : `Volta ${emQuanto(v)}`;
  }
  /** a inclinação do macinho: quanto mais perto a volta, mais torto */
  const giro = (b: Baralho) => { if (paraHoje(b)) return 16; const v = proximaVolta(b); return v === null ? 0 : v <= 3 ? 9 : v <= 14 ? 4 : 0; };

  /** o nome inteiro ("Inglês::Verbos"), que é o que a busca do Anki espera */
  function caminho(id: number, l = baralhos, pai = ""): string | null {
    for (const b of l) {
      const n = pai ? `${pai}::${b.nome}` : b.nome;
      if (b.id === id) return n;
      const f = caminho(id, b.filhos, n);
      if (f) return f;
    }
    return null;
  }

  // baralho novo, vazio
  let criando = $state(false);
  let nomeNovo = $state("");
  let erroNovo = $state("");
  async function criarBaralho(e: Event) {
    e.preventDefault();
    const nome = nomeNovo.trim();
    if (!nome) return;
    try {
      const r = await navegador.criarBaralho(nome);
      if (r.existia) { erroNovo = `Já existe um baralho chamado ${nome}.`; return; }
      criando = false; nomeNovo = ""; erroNovo = "";
      await lerBaralhos();
      avisar(`Baralho ${nome} criado.`, false);
    } catch (x) {
      erroNovo = `O baralho não foi criado: ${x instanceof Error ? x.message : x}`;
    }
  }

  /** As mensagens de erro da busca vêm do Anki em Markdown: os trechos entre crases viram código. */
  const partesErro = (t: string) => t.split("`").map((texto, i) => ({ texto, codigo: i % 2 === 1 }));

  // a busca roda sozinha um instante depois de parar de digitar; Enter roda na hora
  let espera: ReturnType<typeof setTimeout> | undefined;
  let pedido = 0;
  $effect(() => {
    const q = consulta.trim();
    clearTimeout(espera);
    // outra busca, outra seleção
    selecionando = false;
    selecionados = new Set();
    if (!q) { busca = null; erroBusca = ""; return; }
    espera = setTimeout(() => buscar(q), 280);
  });

  /** quantas linhas cada página traz */
  const PAGINA = 50;
  /** Roda a busca do começo. Depois de uma ação, `manter` recarrega as linhas que já estavam na
   *  tela (até 500), para a lista não encolher para a primeira página. */
  async function buscar(q = consulta.trim(), manter = false) {
    if (!q) return;
    clearTimeout(espera);
    const meu = ++pedido;
    buscando = true;
    try {
      const quantas = manter && busca ? Math.min(500, Math.max(PAGINA, busca.itens.length)) : PAGINA;
      const r = await navegador.buscarPagina(q, 0, quantas);
      if (meu !== pedido) return;
      busca = r;
      erroBusca = "";
      // o que saiu da busca (excluído, movido para fora) sai da seleção
      if (selecionados.size && !todosMarcados) {
        const ainda = new Set(r.itens.map((i) => i.id));
        selecionados = new Set([...selecionados].filter((id) => ainda.has(id)));
      }
    } catch (e) {
      if (meu !== pedido) return;
      busca = null;
      erroBusca = e instanceof Error ? e.message : String(e);
    } finally {
      if (meu === pedido) buscando = false;
    }
  }

  // paginação: "Mostrar mais" traz a próxima página e junta à lista
  let carregandoMais = $state(false);
  let erroMais = $state("");
  async function mostrarMais() {
    if (!busca || carregandoMais) return;
    const q = consulta.trim(), meu = pedido;
    carregandoMais = true;
    erroMais = "";
    try {
      const r = await navegador.buscarPagina(q, busca.itens.length, PAGINA);
      // um núcleo sem paginação devolveria a primeira página de novo
      if ((r as { inicio?: number }).inicio === undefined) throw new Error("o núcleo em uso é anterior à paginação. Reinicie o núcleo ou atualize o app.");
      if (meu !== pedido || !busca) return;
      const ja = new Set(busca.itens.map((i) => i.id));
      busca = { ...r, itens: [...busca.itens, ...r.itens.filter((i) => !ja.has(i.id))] };
    } catch (e) {
      erroMais = `Não deu para mostrar mais: ${e instanceof Error ? e.message : e}`;
    } finally {
      carregandoMais = false;
    }
  }

  // ---- seleção e ações em lote (o navegador do Anki: 06-9)
  let selecionando = $state(false);
  let selecionados = $state(new Set<number>());
  /** "Todos" marca também os que ainda não apareceram na lista */
  let todosMarcados = $state(false);
  let agindo = $state(false);
  let erroAcao = $state("");
  /** a última ação, com "Desfazer" (o desfazer do Anki) */
  let feito = $state<{ texto: string; desfaz: boolean } | null>(null);
  let esconderFeito: ReturnType<typeof setTimeout> | undefined;
  /** a pergunta antes de excluir, com as contagens que o núcleo calculou */
  let confirmarExcluir = $state<{ alvo: Alvo; notas: number; cartoes: number } | null>(null);
  let escolhendoBaralho = $state(false);
  let etiquetando = $state(false);
  let etiquetaTexto = $state("");
  /** reativar e excluir: o "Mais" da barra */
  let maisAcoes = $state(false);

  const plural = (n: number, um: string, varios: string) => `${numero.format(n)} ${n === 1 ? um : varios}`;
  const alvoDe = (ids: number[]): Alvo => (busca?.por === "nota" ? { note_ids: ids } : { card_ids: ids });

  function entrarSelecao() {
    selecionando = true;
    selecionados = new Set();
    todosMarcados = false;
    erroAcao = "";
  }
  function sairSelecao() {
    selecionando = false;
    selecionados = new Set();
    todosMarcados = false;
  }
  function alternarItem(id: number) {
    const s = new Set(selecionados);
    if (s.has(id)) s.delete(id); else s.add(id);
    selecionados = s;
    todosMarcados = false;
  }
  async function marcarTodos() {
    if (!busca) return;
    if (todosMarcados || selecionados.size === busca.total) { selecionados = new Set(); todosMarcados = false; return; }
    if (busca.total <= busca.itens.length) { selecionados = new Set(busca.itens.map((i) => i.id)); return; }
    try {
      const r = await navegador.buscarIds(consulta.trim());
      if (!Array.isArray(r.ids)) throw new Error("o núcleo em uso é anterior a \"Todos\". Reinicie o núcleo ou atualize o app.");
      selecionados = new Set(r.ids);
      todosMarcados = true;
    } catch (e) {
      erroAcao = `Não deu para marcar todos: ${e instanceof Error ? e.message : e}`;
    }
  }

  /** Roda uma ação nos selecionados, recarrega a busca e oferece "Desfazer". */
  async function agir(acao: (alvo: Alvo) => Promise<string>, ids = [...selecionados]) {
    if (agindo || !ids.length) return;
    agindo = true;
    erroAcao = "";
    try {
      const texto = await acao(alvoDe(ids));
      avisar(texto);
      await buscar(consulta.trim(), true);
      contarAtalhos();
    } catch (e) {
      erroAcao = `Não deu certo: ${e instanceof Error ? e.message : e}`;
    } finally {
      agindo = false;
    }
  }
  function avisar(texto: string, desfaz = true) {
    clearTimeout(esconderFeito);
    feito = { texto, desfaz };
    esconderFeito = setTimeout(() => (feito = null), 8000);
  }
  async function desfazer() {
    clearTimeout(esconderFeito);
    feito = null;
    try {
      const r = await nucleo.desfazer();
      if (!r.ok) throw new Error(r.motivo ?? "nada para desfazer");
      await buscar(consulta.trim(), true);
      contarAtalhos();
    } catch (e) {
      erroAcao = `Não deu para desfazer: ${e instanceof Error ? e.message : e}`;
    }
  }

  const suspender = () => agir(async (a) => `${plural((await navegador.suspender(a)).cartoes, "cartão suspenso", "cartões suspensos")}.`);
  const reativarLote = () => agir(async (a) => `${plural((await navegador.reativar(a)).cartoes, "cartão reativado", "cartões reativados")}.`);
  function mudarBaralho(b: number | string) {
    escolhendoBaralho = false;
    void agir(async (a) => {
      const r = await navegador.mudarBaralho(a, b);
      const nome = typeof b === "string" ? b : (achar(baralhos, b)?.nome ?? "outro baralho");
      // um baralho novo aparece na árvore
      if (typeof b === "string") lerBaralhos().catch(() => {});
      return `${plural(r.cartoes, "cartão foi", "cartões foram")} para ${nome}.`;
    });
  }
  const achar = (l: Baralho[], id: number): Baralho | undefined => { for (const x of l) { if (x.id === id) return x; const y = achar(x.filhos, id); if (y) return y; } };
  function etiquetar(tirar: boolean) {
    const lista = etiquetaTexto.split(/\s+/).filter(Boolean);
    etiquetando = false;
    if (!lista.length) return;
    void agir(async (a) => {
      const r = await navegador.etiquetas(a, tirar ? [] : lista, tirar ? lista : []);
      return `${tirar ? "Tirada de" : "Posta em"} ${plural(r.notas, "nota", "notas")}: ${lista.join(" ")}.`;
    });
  }
  /** Excluir: primeiro a conta (as notas levam todos os cartões delas), depois a pergunta. */
  async function pedirExclusao(alvo: Alvo = alvoDe([...selecionados])) {
    if (agindo || !("card_ids" in alvo ? alvo.card_ids : alvo.note_ids).length) return;
    erroAcao = "";
    try {
      const p = await navegador.excluirPrevia(alvo);
      confirmarExcluir = { alvo, ...p };
    } catch (e) {
      erroAcao = `Não deu para excluir: ${e instanceof Error ? e.message : e}`;
    }
  }
  async function excluir() {
    const c = confirmarExcluir;
    confirmarExcluir = null;
    if (!c) return;
    await agir(async () => {
      const r = await navegador.excluir(c.alvo);
      return `${plural(r.notas, "nota excluída", "notas excluídas")} (${plural(r.cartoes, "cartão", "cartões")}).`;
    }, "card_ids" in c.alvo ? c.alvo.card_ids : c.alvo.note_ids);
    if (!erroAcao) sairSelecao();
  }

  /** O vencimento como o Anki escreve ("2026-07-13", "Novo #396", "(2026-07-13)" se suspenso)
   *  vira "Volta em 5 dias"; o estado vem antes, quando o cartão está fora das revisões. */
  function quandoVolta(i: Busca["itens"][number]): string {
    if (i.estado === "suspenso") return "Suspenso";
    if (i.estado === "adiado") return "Adiado para amanhã";
    const limpo = i.vence.replace(/^\((.*)\)$/, "$1");
    const m = limpo.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!m) return /#\s*\d+/.test(limpo) ? "Novo" : limpo;
    const hoje = new Date(); hoje.setHours(12, 0, 0, 0);
    const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12);
    return `Volta ${emQuanto(Math.round((d.getTime() - hoje.getTime()) / 86_400_000))}`;
  }
  const extras = (i: Busca["itens"][number]) => [
    nomeCurto(i.baralho),
    i.lapsos && i.lapsos !== "0" ? `${i.lapsos} ${i.lapsos === "1" ? "erro" : "erros"}` : "",
    i.revisoes ? `${i.revisoes} ${i.revisoes === "1" ? "revisão" : "revisões"}` : "",
    i.intervalo ? `intervalo ${i.intervalo}` : "",
    i.recuperabilidade ? `chance de lembrar hoje: ${i.recuperabilidade}` : "",
  ].filter(Boolean).join(", ");
  /** as palavras soltas da busca, sublinhadas no resultado (não as chaves como deck: e is:) */
  const termos = $derived(consulta.split(/\s+/).map((t) => t.replace(/["*()]/g, "")).filter((t) => t.length > 1 && !/[:<>=]/.test(t) && !t.startsWith("-")));
  function partes(t: string): { t: string; m: boolean }[] {
    if (!termos.length) return [{ t, m: false }];
    const re = new RegExp(`(${termos.map((x) => x.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})`, "gi");
    return t.split(re).map((p, i) => ({ t: p, m: i % 2 === 1 })).filter((p) => p.t);
  }
  /** "deck:" ou "tag:" sem o nome: falta completar, não é um erro */
  const incompleta = $derived(consulta.trim().match(/(?:^|\s)-?(deck|tag|is|note|prop|flag|added|rated):$/)?.[0].trim() ?? "");
  const EXEMPLOS: [string, string][] = [["casa", "uma palavra"], ["deck:Frases", "um baralho"], ["tag:verbo", "uma etiqueta"], ["added:7", "criados nos últimos 7 dias"], ["\"em casa\"", "a frase exata"]];
  // o primeiro baralho dele de verdade no lugar de um nome inventado
  const exemplos = $derived(EXEMPLOS.map(([q, d]) => (q === "deck:Frases" && baralhos[0] ? [`deck:${/\s/.test(baralhos[0].nome) ? `"${baralhos[0].nome}"` : baralhos[0].nome}`, d] : [q, d]) as [string, string]));

  function teclaBusca(e: KeyboardEvent) {
    if (e.key === "Enter") { e.preventDefault(); buscar(); }
    else if (e.key === "Escape") { e.preventDefault(); if (consulta) consulta = ""; else sairDaBusca(); }
    else if (e.key === "ArrowDown") {
      e.preventDefault();
      document.querySelector<HTMLButtonElement>(".achado")?.focus();
    }
  }
  function teclaResultados(e: KeyboardEvent) {
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    e.preventDefault();
    const todos = [...document.querySelectorAll<HTMLButtonElement>(".achado")];
    const i = todos.indexOf(document.activeElement as HTMLButtonElement);
    if (e.key === "ArrowUp" && i <= 0) { campo?.focus(); return; }
    todos[Math.min(todos.length - 1, i + (e.key === "ArrowDown" ? 1 : -1))]?.focus();
  }

  function tecla(e: KeyboardEvent) {
    if (editar || consultando || opcoes || confirmarExcluir || escolhendoBaralho || etiquetando || aberto || criando || maisAcoes || e.altKey || e.metaKey) return;
    if (selecionando && e.key === "Escape") { e.preventDefault(); sairSelecao(); return; }
    // Ctrl+Delete exclui, como no navegador do Anki
    if (selecionando && selecionados.size && e.key === "Delete" && e.ctrlKey) { e.preventDefault(); void pedirExclusao(); return; }
    const digitando = (e.target as HTMLElement | null)?.closest?.("input, textarea, select, [contenteditable]");
    if ((e.key === "/" && !digitando && !e.ctrlKey) || (e.key.toLowerCase() === "k" && e.ctrlKey)) {
      e.preventDefault();
      void abrirBusca().then(() => campo?.select());
    }
  }

  // Reativar (03-2): tira a suspensão e o adiamento, como o "Toggle Suspend"/"Unbury" do navegador do Anki
  let reativando = $state(false);
  const reativavel = (estado: string) => estado === "suspenso" || estado === "adiado";
  /** o atalho Suspensos (ou a busca dos adiados): aí vale "Reativar todos" */
  const buscaDeTirados = $derived(/^is:(suspended|buried)$/i.test(consulta.trim()));
  async function reativar(ids?: number[]) {
    if (reativando) return;
    reativando = true;
    try {
      // todos: os ids de todos os resultados, não só os que a lista mostra (um núcleo anterior
      // ao so_ids devolve linhas: aí valem as 500 primeiras, como antes)
      let alvo = ids;
      if (!alvo) {
        const r = await navegador.buscarIds(consulta.trim());
        alvo = Array.isArray(r.ids) ? r.ids : (await nucleo.buscar(consulta.trim(), 500)).itens.map((i) => i.id);
      }
      await nucleo.reativar(alvo);
      await buscar(consulta.trim(), true);
      contarAtalhos();
    } catch (e) {
      erroBusca = `Não deu para reativar: ${e instanceof Error ? e.message : e}`;
    } finally {
      reativando = false;
    }
  }

  async function editou(mudou: boolean) {
    if (mudou) await buscar(consulta.trim(), true);
  }
  // colunas extras da busca (preferência deste aparelho)
  let maisColunas = $state((() => { try { return localStorage.getItem("ritfer:busca-colunas") === "sim"; } catch { return false; } })());
  /** "Atalhos da coleção": atalhos de busca com a contagem de cada um, para a tela servir de trabalho */
  const ATENCAO: { q: string; nome: string }[] = [
    { q: "is:due", nome: "Voltam hoje" },
    { q: "prop:lapses>=4 -is:suspended", nome: "Os que mais escapam" },
    { q: "flag:1", nome: "Marcados para revisar" },
    { q: "is:suspended", nome: "Suspensos" },
  ];
  let atencao = $state<Record<string, number>>({});
  function contarAtalhos() {
    for (const a of ATENCAO) nucleo.buscar(a.q, 1).then((r) => (atencao = { ...atencao, [a.q]: r.total })).catch(() => {});
  }
  onMount(contarAtalhos);

  $effect(() => { try { localStorage.setItem("ritfer:busca-colunas", maisColunas ? "sim" : "nao"); } catch { /* sem armazenamento */ } });
  /** o baralho aberto em Consultar (rever sem contar) */
  let consultando = $state<{ nome: string; dids: number[] } | null>(null);
  let opcoes = $state<Baralho | null>(null);
  function abrirOpcoes(b: Baralho) { opcoes = b; aberto = null; scrollTo(0, 0); }
</script>

<svelte:window onkeydown={tecla} />

{#if consultando}
  <Consultar baralho={consultando.nome} dids={consultando.dids} onsair={() => (consultando = null)} />
{:else if opcoes}
  <OpcoesBaralho id={opcoes.id} nome={nomeCurto(opcoes.nome)} onsair={() => { opcoes = null; void lerBaralhos().catch(() => {}); }} />
{:else if naBusca}
  <div class="busca-tela">
    <form class="topo-busca" role="search" onsubmit={(e) => { e.preventDefault(); buscar(); }}>
      <button type="button" class="volta" onclick={sairDaBusca} aria-label="Voltar para Baralhos"><Icone nome="voltar" tamanho={22} /></button>
      <input bind:this={campo} bind:value={consulta} class="v-busca" type="search" aria-label="Buscar nos seus cartões, com a sintaxe do Anki" placeholder="Buscar nos seus cartões"
        autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="search" onkeydown={teclaBusca} />
    </form>

    <section class="achados" class:selecionando aria-label="Resultados da busca" aria-busy={buscando}>
      {#if !consulta.trim()}
        {#if ATENCAO.some((a) => atencao[a.q])}
          <ul class="v-linhas">
            {#each ATENCAO.filter((a) => atencao[a.q]) as a (a.q)}
              <li><button onclick={() => abrirBusca(a.q)}><span>{a.nome}</span><small>{plural(atencao[a.q], "cartão", "cartões")}</small></button></li>
            {/each}
          </ul>
        {/if}
        <h2 class="v-h2">Procurar por</h2>
        <ul class="exemplos">
          {#each exemplos as [q, d] (d)}<li><button onclick={() => abrirBusca(q)}><code>{q}</code> {d}</button></li>{/each}
        </ul>
      {:else if incompleta}
        <div class="vazio">
          <strong>Falta completar <code>{incompleta}</code></strong>
          <p>Depois dos dois pontos vem o nome, sem espaço.</p>
        </div>
      {:else if erroBusca}
        <p class="v-erro" role="alert">
          <strong>A busca não foi entendida</strong> {#each partesErro(erroBusca) as p, i (i)}{#if p.codigo}<code>{p.texto}</code>{:else}{p.texto}{/if}{/each}
        </p>
      {:else if busca}
        {#if busca.total === 0}
          <div class="vazio" role="status">
            <strong>Nenhum cartão com “{consulta.trim()}”</strong>
            <p>Confira a escrita ou crie o cartão agora.</p>
            {#if onnovo}<button class="v-grande" onclick={onnovo}>Criar cartão</button>{/if}
          </div>
        {:else}
          <div class="contagem">
            {#if selecionando}
              <span aria-live="polite">{selecionados.size ? plural(selecionados.size, "selecionado", "selecionados") : "Toque nos cartões"}</span>
              <span class="elos">
                <button class="v-elo" onclick={marcarTodos}>{todosMarcados || selecionados.size === busca.total ? "Nenhum" : `Todos (${numero.format(busca.total)})`}</button>
                <button class="v-elo" onclick={sairSelecao}>Pronto</button>
              </span>
            {:else}
              <span role="status">{plural(busca.total, busca.por === "nota" ? "nota" : "cartão", busca.por === "nota" ? "notas" : "cartões")}</span>
              <span class="elos">
                {#if buscaDeTirados && busca.por === "cartao"}<button class="v-elo" onclick={() => reativar()} disabled={reativando}>Reativar todos</button>{/if}
                {#if busca.por === "cartao"}<button class="v-elo" onclick={() => (maisColunas = !maisColunas)} aria-pressed={maisColunas}>{maisColunas ? "Menos" : "Detalhes"}</button>{/if}
                <button class="v-elo" onclick={entrarSelecao}>Selecionar</button>
              </span>
            {/if}
          </div>
          {#if erroAcao}<p class="v-erro" role="alert">{erroAcao}</p>{/if}
          <ul class="lista">
            {#each busca.itens as i (i.id)}
              {@const escolhido = selecionados.has(i.id)}
              <li>
                <button class="achado" onkeydown={teclaResultados} aria-pressed={selecionando ? escolhido : undefined}
                  onclick={() => (selecionando ? alternarItem(i.id) : (editar = busca?.por === "nota" ? { note_id: i.id } : { card_id: i.id }))}>
                  {#if selecionando}<span class="v-marca" aria-hidden="true"><svg width="12" height="12" viewBox="0 0 12 12"><path d="m2 6.300 2.700 2.700L10 3.400" fill="none" stroke="currentColor" stroke-width="2.200" stroke-linecap="round" stroke-linejoin="round" /></svg></span>{/if}
                  <span class="dentro">
                    <b>{#each partes(i.pergunta || "(sem texto)") as p, k (k)}{#if p.m}<mark>{p.t}</mark>{:else}{p.t}{/if}{/each}</b>
                    <span class="baixo"><em>{#each partes(i.resposta) as p, k (k)}{#if p.m}<mark>{p.t}</mark>{:else}{p.t}{/if}{/each}</em>
                      <small>{quandoVolta(i)}{#if i.estado === "marcado"}, marcado{:else if i.estado === "bandeira"}, com bandeira{/if}</small></span>
                    {#if maisColunas && busca?.por === "cartao"}<small>{extras(i)}</small>{/if}
                  </span>
                </button>
                {#if !selecionando && busca?.por === "cartao" && reativavel(i.estado)}
                  <button class="v-elo" onclick={() => reativar([i.id])} disabled={reativando} aria-label="Reativar: {i.pergunta || 'cartão'}">Reativar</button>
                {/if}
              </li>
            {/each}
          </ul>
          {#if busca.itens.length < busca.total}
            <button class="v-quieto" onclick={mostrarMais} disabled={carregandoMais} aria-busy={carregandoMais}>{carregandoMais ? "Carregando…" : `Mostrar mais (faltam ${numero.format(busca.total - busca.itens.length)})`}</button>
          {/if}
          {#if erroMais}<p class="v-erro" role="alert">{erroMais}</p>{/if}
        {/if}
      {:else}
        <p class="contagem">Buscando…</p>
      {/if}
    </section>

    {#if selecionando}
      <div class="lote" role="toolbar" aria-label="Ações nos selecionados">
        <button onclick={() => (escolhendoBaralho = true)} disabled={!selecionados.size || agindo}><Icone nome="baralhos" tamanho={22} />Mover</button>
        <button onclick={() => { etiquetaTexto = ""; etiquetando = true; }} disabled={!selecionados.size || agindo}><Icone nome="etiqueta" tamanho={22} />Etiquetar</button>
        <button onclick={suspender} disabled={!selecionados.size || agindo}><Icone nome="pausar" tamanho={22} />Suspender</button>
        <button onclick={() => (maisAcoes = true)} disabled={!selecionados.size || agindo}><Icone nome="pontos" tamanho={22} />Mais</button>
      </div>
    {/if}
  </div>
{:else}
  <div class="v-pagina baralhos">
    <h1 tabindex="-1">Baralhos</h1>
    <button class="v-busca falsa" onclick={() => abrirBusca()}>Buscar nos seus cartões <kbd>/</kbd></button>
    {#if erroBaralhos}
      <p class="v-erro" role="alert"><strong>Os baralhos não abriram</strong> {erroBaralhos}</p>
    {:else if carregado}
      {#if erroEstudo}<p class="v-erro" role="alert">{erroEstudo}</p>{/if}
      <ul class="arvore">
        {#each linhas as { b, nivel } (b.id)}
          <li style:--nivel={nivel}>
            <button class="baralho" onclick={() => (aberto = b)} aria-haspopup="dialog">
              <!-- o baralho é um cartão com o que ele tem para hoje; quanto mais torto, mais atraso -->
              <span class="macinho" class:vazio-hoje={!paraHoje(b)} aria-hidden="true"><i></i><i style:transform="rotate({giro(b)}deg)">{paraHoje(b) || ""}</i></span>
              <span class="nome">{nomeCurto(b.nome)}<em>{comoEsta(b)}</em></span>
            </button>
            {#if b.filhos.length}
              <button class="abrir" onclick={() => alternar(b.id)} aria-expanded={!recolhidos.has(b.id)}
                aria-label="{recolhidos.has(b.id) ? 'Mostrar' : 'Esconder'} os baralhos dentro de {b.nome}"><Icone nome="seta" tamanho={18} /></button>
            {/if}
          </li>
        {/each}
      </ul>
      <div class="pe">
        <button class="v-contorno" onclick={() => { criando = true; erroNovo = ""; }}>Novo baralho</button>
        <Importar classe="v-linha acao" onmudou={() => { void lerBaralhos(); contarAtalhos(); }} />
        {#if onoclusao}<button class="v-linha acao" onclick={onoclusao}><span>Cartão com imagem<em>Esconda partes de um mapa, um esquema, uma foto</em></span><Icone nome="seta" tamanho={18} /></button>{/if}
      </div>
    {:else}
      <div class="carregando" aria-busy="true"><span class="so-leitor">Abrindo os baralhos</span></div>
    {/if}
  </div>
{/if}

{#if aberto}
  {@const b = aberto}
  <Folha titulo={nomeCurto(b.nome)} onfechar={() => (aberto = null)}>
    <p class="intro-folha">{comoEsta(b)}{paraHoje(b) ? "" : "."}{#if b.filtrado}{" "}Montado para a sessão de hoje; ao estudar, cada cartão volta ao baralho dele.{/if}</p>
    {#if paraHoje(b)}<button class="v-grande" onclick={() => estudar(b)} disabled={abrindo !== null} aria-busy={abrindo === b.id}>{abrindo === b.id ? "Abrindo…" : "Estudar agora"}</button>{/if}
    <ul class="acoes-lista">
      {#if b.total && !b.filtrado}
        <li><button onclick={() => { consultando = { nome: nomeCurto(b.nome), dids: idsDe(b) }; aberto = null; scrollTo(0, 0); }}><Icone nome="olho" tamanho={22} /><span>Consultar os cartões<em>Só olhar. Não conta como revisão</em></span></button></li>
        <li><button onclick={() => { const q = `deck:"${caminho(b.id) ?? b.nome}"`; aberto = null; void abrirBusca(q); }}><Icone nome="buscar" tamanho={22} /><span>Ver a lista<em>Para editar, mover ou excluir</em></span></button></li>
      {/if}
      {#if !b.filtrado}<li><button onclick={() => abrirOpcoes(b)}><Icone nome="ajustes" tamanho={22} /><span>Opções<em>Novos por dia, quanto você quer lembrar</em></span></button></li>{/if}
    </ul>
  </Folha>
{/if}

{#if criando}
  <Folha titulo="Novo baralho" onfechar={() => (criando = false)}>
    <form id="form-baralho" onsubmit={criarBaralho}>
      <label class="v-campo"><span>Nome</span>
        <!-- svelte-ignore a11y_autofocus -->
        <input bind:value={nomeNovo} placeholder="Viagem" autocomplete="off" autofocus oninput={() => (erroNovo = "")} />
        <small class="v-apoio">Para pôr dentro de outro, use dois pontos duas vezes: Inglês::Verbos.</small>
      </label>
      {#if erroNovo}<p class="v-erro" role="alert">{erroNovo}</p>{/if}
    </form>
    {#snippet rodape()}<button class="v-grande" type="submit" form="form-baralho" disabled={!nomeNovo.trim()}>Criar baralho</button>{/snippet}
  </Folha>
{/if}

{#if maisAcoes}
  <Folha titulo={plural(selecionados.size, "selecionado", "selecionados")} onfechar={() => (maisAcoes = false)}>
    <ul class="acoes-lista">
      <li><button onclick={() => { maisAcoes = false; reativarLote(); }}><Icone nome="certo" tamanho={22} /><span>Reativar<em>Voltam para as revisões</em></span></button></li>
      <li><button class="perigo" onclick={() => { maisAcoes = false; void pedirExclusao(); }}><Icone nome="lixo" tamanho={22} /><span>Excluir</span></button></li>
    </ul>
  </Folha>
{/if}

{#if editar}
  <EditarNota alvo={editar} onfechar={() => (editar = null)} onsalvou={editou}
    onexcluir={(note_id) => pedirExclusao({ note_ids: [note_id] })} />
{/if}

{#if feito}
  <div class="v-aviso" role="status">
    <span>{feito.texto}</span>
    {#if feito.desfaz}<button onclick={desfazer}>Desfazer</button>{/if}
  </div>
{/if}

{#if confirmarExcluir}
  {@const c = confirmarExcluir}
  <Dialogo titulo={c.cartoes === 1 ? "Excluir este cartão?" : `Excluir ${numero.format(c.cartoes)} cartões?`} onfechar={() => (confirmarExcluir = null)}>
    <p>{c.cartoes === 1 ? "Ele sai" : "Eles saem"} com o histórico de revisões{c.notas !== c.cartoes ? `, porque ${c.notas === 1 ? "a nota some inteira" : `as ${numero.format(c.notas)} notas somem inteiras`}` : ""}. Dá para desfazer logo depois.</p>
    <button class="v-grande v-perigo" onclick={excluir}>{c.cartoes === 1 ? "Excluir cartão" : `Excluir ${numero.format(c.cartoes)} cartões`}</button>
    <button class="v-quieto" onclick={() => (confirmarExcluir = null)}>Cancelar</button>
  </Dialogo>
{/if}

{#if etiquetando}
  <Folha titulo="Etiquetar" onfechar={() => (etiquetando = false)}>
    <form id="form-etiqueta" onsubmit={(e) => { e.preventDefault(); etiquetar(false); }}>
      <label class="v-campo"><span>Etiqueta</span>
        <!-- svelte-ignore a11y_autofocus -->
        <input bind:value={etiquetaTexto} placeholder="verbo" autocomplete="off" autocapitalize="off" spellcheck="false" autofocus />
        <small class="v-apoio">Separe por espaço para pôr mais de uma.</small>
      </label>
    </form>
    {#snippet rodape()}
      <div class="par">
        <button class="v-contorno" onclick={() => etiquetar(true)} disabled={!etiquetaTexto.trim()}>Tirar</button>
        <button class="v-grande" type="submit" form="form-etiqueta" disabled={!etiquetaTexto.trim()}>Pôr</button>
      </div>
    {/snippet}
  </Folha>
{/if}

{#if escolhendoBaralho}
  <EscolherBaralho titulo="Mover para" onescolher={mudarBaralho} onfechar={() => (escolhendoBaralho = false)} />
{/if}

<style>
  .falsa { display: flex; align-items: center; justify-content: space-between; min-height: 48px; margin-bottom: 14px; padding-block: 0; color: var(--grafite); text-align: left; cursor: pointer; }
  @media (pointer: coarse), (max-width: 45em) { .falsa kbd { display: none; } }

  .arvore { list-style: none; margin: 0 0 26px; padding: 0; }
  .arvore li { display: flex; align-items: center; padding-left: calc(var(--nivel) * 26px); border-bottom: 1px solid var(--linha); }
  .baralho { flex: 1; min-width: 0; min-height: 92px; padding: 12px 0; display: flex; align-items: center; gap: 20px; border: 0; background: none; color: var(--tinta); font-size: 16px; text-align: left; cursor: pointer; }
  .nome { flex: 1; min-width: 0; font-size: 19px; line-height: 1.25; font-weight: 680; font-stretch: 104%; letter-spacing: -0.008em; overflow-wrap: anywhere; }
  .nome em { display: block; margin-top: 4px; font-style: normal; font-size: 14.5px; font-weight: 500; font-stretch: 100%; letter-spacing: 0; color: var(--grafite); }
  .macinho { position: relative; flex: none; width: 50px; height: 66px; }
  .macinho i { position: absolute; inset: 2px; display: grid; place-items: center; padding-right: 7px; border: 2px solid var(--papel); border-radius: 9px; background: linear-gradient(var(--dobra), var(--dobra)) 100% 0 / 7px 100% no-repeat, var(--frente); color: var(--frente-texto); font-size: 17px; font-style: normal; font-weight: 740; font-stretch: 100%; letter-spacing: -0.03em; }
  .macinho i:first-child { background: var(--lombada); }
  /* nada para hoje: a peça vazada */
  .vazio-hoje i { border-color: var(--campo); background: var(--papel); }
  .vazio-hoje i:first-child { display: none; }
  .abrir { width: 44px; height: 52px; flex: none; display: grid; place-items: center; border: 0; background: none; color: var(--grafite); cursor: pointer; }
  /* para baixo: abre a lista aqui mesmo (para o lado é ir a outra tela) */
  .abrir :global(.icone) { transform: rotate(90deg); transition: transform var(--d-rapida) var(--mola); }
  .abrir[aria-expanded="true"] :global(.icone) { transform: rotate(-90deg); }
  @media (hover: hover) { .baralho:hover, .abrir:hover { background: var(--ritmo-suave); } }
  .pe { display: grid; }
  .pe :global(.acao) { justify-content: space-between; font-weight: 640; }
  .pe .v-contorno { margin-bottom: 8px; }
  .pe :global(.acao em) { display: block; margin-top: 2px; font-style: normal; font-size: 14px; font-weight: 500; line-height: 1.4; color: var(--grafite); }
  .pe :global(.acao .icone) { flex: none; color: var(--grafite); }
  .carregando { height: 40vh; }
  .intro-folha + .v-grande { margin-bottom: 8px; }
  .intro-folha { margin: 0 0 16px; color: var(--grafite); font-size: 16px; }

  /* a busca: o campo preso no alto, a barra de ações embaixo */
  .busca-tela { max-width: 480px; min-height: 100dvh; margin: 0 auto; display: flex; flex-direction: column; }
  .topo-busca { position: sticky; top: 0; z-index: 4; display: flex; align-items: center; gap: 4px; padding: calc(10px + env(safe-area-inset-top)) 22px 8px 12px; background: var(--papel); }
  .volta { flex: none; width: 44px; height: 48px; display: grid; place-items: center; border: 0; background: none; color: var(--grafite); cursor: pointer; }
  .topo-busca .v-busca { flex: 1; min-width: 0; min-height: 48px; }
  .topo-busca .v-busca::-webkit-search-cancel-button { display: none; }
  .achados { flex: 1; padding: 6px 22px 32px; }
  .contagem { display: flex; justify-content: space-between; align-items: center; gap: 12px; min-height: 44px; margin: 0 0 2px; font-size: 15px; color: var(--grafite); }
  .elos { display: flex; gap: 18px; }
  .lista { list-style: none; margin: 0 0 12px; padding: 0; }
  .lista li { display: flex; align-items: center; gap: 10px; border-bottom: 1px solid var(--linha); }
  .achado { flex: 1; min-width: 0; min-height: 72px; padding: 11px 0; display: flex; align-items: center; gap: 16px; border: 0; background: none; color: var(--tinta); font-size: 16px; text-align: left; cursor: pointer; }
  .dentro { flex: 1; min-width: 0; }
  .achado b, .achado em { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .achado b { font-weight: 640; }
  .achado em { flex: 1; min-width: 0; font-style: normal; font-size: 15px; }
  .baixo { display: flex; align-items: baseline; gap: 14px; margin-top: 2px; }
  .achado .baixo small { flex: none; margin: 0; }
  .achado small { display: block; margin-top: 3px; font-size: 14px; line-height: 1.4; color: var(--grafite); }
  mark { background: none; color: inherit; text-decoration: underline; text-decoration-color: var(--ritmo); text-decoration-thickness: 2.5px; text-underline-offset: 4px; }
  @media (hover: hover) { .achado:hover { background: var(--ritmo-suave); } }
  .lote { position: sticky; bottom: 0; z-index: 4; display: grid; grid-template-columns: repeat(4, 1fr); gap: 4px; padding: 10px 14px calc(12px + env(safe-area-inset-bottom)); border-top: 1px solid var(--linha); background: var(--papel); }
  .lote button { min-width: 0; letter-spacing: -0.01em; min-height: 56px; padding: 0; display: grid; justify-items: center; align-content: center; gap: 4px; border: 0; background: none; color: var(--tinta); font-size: 14px; font-weight: 620; cursor: pointer; }
  .lote button:disabled { color: var(--nevoa); cursor: default; }
  .lote :global(.icone) { color: var(--ritmo); }
  .lote button:disabled :global(.icone) { color: inherit; }
  @media (max-width: 21.9em) { .lote { padding-inline: 6px; gap: 0; } .lote button { font-size: 13px; } }
  .vazio { padding: 26px 0; }
  .vazio strong { display: block; margin-bottom: 8px; font-size: 22px; line-height: 1.2; font-weight: 740; font-stretch: 108%; overflow-wrap: anywhere; }
  .vazio p { margin: 0 0 20px; color: var(--grafite); }
  code { padding: 2px 6px; border-radius: 6px; background: var(--superficie-2); color: var(--tinta); font: inherit; font-size: 0.94em; font-weight: 600; }
  .exemplos { list-style: none; margin: 4px 0 0; padding: 0; }
  .exemplos button { width: 100%; min-height: 52px; display: flex; align-items: center; gap: 14px; border: 0; border-bottom: 1px solid var(--linha); background: none; color: var(--grafite); font-size: 15px; text-align: left; cursor: pointer; }
  .par { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
  .par .v-contorno { min-height: 62px; }

  @media (min-width: 68.75em) {
    /* a lista à esquerda, o que cria e traz cartões à direita */
    .baralhos { display: grid; grid-template-columns: minmax(0, 700px) 280px; gap: 0 60px; align-items: start; }
    .baralhos > :global(*) { grid-column: 1; max-width: none; }
    .baralhos > .pe { grid-column: 2; grid-row: 2 / span 2; }
    .falsa { max-width: none; }
    .busca-tela { max-width: none; margin: 0; }
    .topo-busca { padding: 40px clamp(40px, 5vw, 80px) 8px calc(clamp(40px, 5vw, 80px) - 10px); max-width: 920px; }
    .achados { width: 100%; max-width: 920px; padding: 14px clamp(40px, 5vw, 80px) 60px; }
    .lote { grid-template-columns: repeat(4, 130px); padding-left: clamp(40px, 5vw, 80px); }
  }
</style>
