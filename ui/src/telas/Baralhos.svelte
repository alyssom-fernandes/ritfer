<!--
  Baralhos: a árvore de baralhos, cada um dizendo o que tem para hoje ou quando volta, e a busca
  de cartões com a sintaxe do Anki, que é uma tela própria. Tocar num baralho abre as ações dele;
  tocar num resultado abre o cartão para editar. Como no navegador do Anki, "Selecionar" (ou
  Ctrl+clique e Shift+clique) marca vários resultados para mover, etiquetar, suspender, reativar ou
  excluir (com confirmação); cada ação tem "Desfazer" (lib/desfazer.svelte.ts). Os resultados vêm em
  páginas de 50 ("Mostrar mais"), na ordem escolhida.
  Teclas: B ou Ctrl+F vão para a busca; ↓ e ↑ andam nos resultados; Ctrl+A marca todos; Esc limpa a
  busca, sai da seleção ou volta para os baralhos; Ctrl+Delete exclui os selecionados.
-->
<script lang="ts">
  import Consultar from "../lib/Consultar.svelte";
  import { caber } from "../lib/caber";
  import OpcoesBaralho from "../lib/OpcoesBaralho.svelte";
  import Folha from "../lib/Folha.svelte";
  import Dialogo from "../lib/Dialogo.svelte";
  import Importar from "../lib/Importar.svelte";
  import { imersao } from "../lib/imersao.svelte";
  import { onMount, tick, untrack } from "svelte";
  import { MediaQuery } from "svelte/reactivity";
  import ParaComecar from "../lib/prontos/ParaComecar.svelte";
  import type { Pronto } from "../lib/prontos/prontos";
  import EditarNota from "../lib/EditarNota.svelte";
  import EscolherBaralho from "../lib/EscolherBaralho.svelte";
  import Icone from "../lib/Icone.svelte";
  import { avisar } from "../lib/desfazer.svelte";
  import { quantoHoje } from "../lib/hoje";
  import { lerMaterias, materias } from "../lib/materias.svelte";
  import { buscaDaMateria, type Materia } from "../lib/materias";
  import DetalheCartao from "../lib/DetalheCartao.svelte";
  import MaisAcoes, { BANDEIRAS, CORES_BANDEIRA, type EtapaMais } from "../lib/MaisAcoes.svelte";
  import MenuContexto, { type Acao } from "../lib/MenuContexto.svelte";
  import Abas from "../lib/Abas.svelte";
  import Prova from "../lib/prova/Prova.svelte";
  import { provas } from "../lib/prova/provas.svelte";
  import { emDias, momento } from "../lib/prova/conta";
  import { assuntosDe, baralhoUnico, CARTOES, recorte } from "../lib/recorte.svelte";
  import { camada } from "../lib/voltar";
  import { dataDoDia } from "../lib/diaDoAnki";
  import { entregarArquivo, exportarArquivo, navegador, nucleo, type Alvo, type Baralho, type Busca, type Coluna, type Ordem } from "../lib/nucleo";

  let { onestudar, materia = null, embutido = false, prova = null, onprova, onmateria, onnovamateria, mudou = 0, focarBusca = false, consultaInicial = "", opcoesDe, onoclusao, onnovo }: {
    onestudar: (meta: number, baralho: string, origem: "plano" | "baralho", antes?: number, tempo?: undefined, mais?: { materia?: string; parte?: number; volta?: "prova" }) => void;
    /** a matéria aberta: só os baralhos dela, e a busca só nos cartões dela. Sem ela, a lista das matérias */
    materia?: string | null;
    /** dentro da página da língua: o título é o dela */
    embutido?: boolean;
    /** abre já na prova deste baralho */
    prova?: number | null;
    /** rever a parte do dia da revisão final (App.svelte monta a sessão) */
    onprova?: (r: { materia: string; baralho: number; desde: number; cota: number; aquecer?: boolean }) => void;
    onmateria?: (m: Materia) => void;
    onnovamateria?: (pronta?: Pronto) => void;
    /** cresce quando algo muda por fora (cartão criado, sincronização, desfazer): relê no lugar */
    mudou?: number;
    focarBusca?: boolean;
    /** uma busca pronta (um clique nos gráficos de Relatórios) */
    consultaInicial?: string;
    /** abre direto as opções deste baralho (o "Aliviar" dos Relatórios) */
    opcoesDe?: number;
    onoclusao?: () => void;
    /** cria cartões; `varios` abre já na aba de colar um texto ou abrir um arquivo */
    onnovo?: (varios?: boolean) => void;
  } = $props();

  let baralhos = $state<Baralho[]>([]);
  const atual = $derived(materias.achar(materia));
  // ---- no computador, os cartões da matéria (e os da busca) ficam numa tabela, com o escolhido ao lado
  // a mesma medida da moldura do app, em letras: com a letra do aparelho maior, as duas trocam de arranjo juntas
  const TABELA = new MediaQuery("(min-width: 68.75em)"), COM_RESPOSTA = new MediaQuery("(min-width: 106.25em)");
  const larga = $derived(TABELA.current);
  /** o assunto escolhido na lateral */
  const assunto = $derived(atual && recorte.assunto ? assuntosDe(atual).find((x) => x.b.id === recorte.assunto)?.b ?? null : null);
  const escopo = $derived.by(() => (assunto ? `did:${idsDe(assunto).join(",")}` : atual?.partes.length ? buscaDaMateria(atual) : ""));
  const fita = $derived(atual ? assuntosDe(atual) : []);
  const paraEstudar = $derived(assunto ? assunto.novos + assunto.aprendizado + assunto.revisao : atual?.n ?? 0);
  /** o baralho de que se fala: o assunto escolhido ou a matéria que é um baralho só */
  const comOpcoes = $derived(assunto ?? (atual ? baralhoUnico(atual) : null));
  const aqui = $derived(comOpcoes ? comOpcoes.nome.split("::").at(-1)! : atual?.nome ?? "");
  // ---- a prova com data: uma aba da matéria; numa língua, a tela de um baralho dela
  let naProva = $state<number | null>(untrack(() => prova));
  const daProva = $derived(naProva === null ? null : atual?.partes.find((p) => p.id === naProva)?.baralho ?? null);
  const comAbas = $derived(!!materia && !embutido && !!atual?.partes.length);
  const ABAS = [{ id: "cartoes" as const, rotulo: "Cartões" }, { id: "prova" as const, rotulo: "Prova" }];
  function trocarAba(a: "cartoes" | "prova") {
    if (a === "prova") recorte.escolher(null);
    naProva = a === "prova" ? atual!.partes[0].id : null;
    void tick().then(() => document.getElementById(`aba-materia-${a}`)?.focus());
  }
  /** da prova para os cartões de um assunto */
  function verAssunto(id: number) {
    naProva = null; recorte.escolher(id); scrollTo(0, 0);
    void tick().then(() => document.getElementById("aba-materia-cartoes")?.focus({ preventScroll: true }));
  }
  // um assunto escolhido na lateral é uma lista de cartões
  $effect(() => { if (recorte.assunto && !embutido) naProva = null; });
  $effect(() => (naProva !== null && embutido ? camada(() => (naProva = null)) : undefined));
  const quandoDoBaralho = (id: number) => { const m = provas.de(id), d = m ? momento(m, provas.hoje).dias : -1; return d < 0 ? "" : d ? `${emDias(d)[0].toUpperCase()}${emDias(d).slice(1)}` : "É hoje"; };
  /** "prova em 12 dias", na linha da matéria */
  const quandoProva = (m: Materia) => { const p = provas.daMateria(m); return p && p.quando.dias >= 0 ? `prova ${emDias(p.quando.dias)}` : ""; };
  let daMateria = $state(false);
  const abrirMais = () => { if (comOpcoes) aberto = comOpcoes; else daMateria = true; };
  const estudarDaqui = () => { const b = assunto ?? atual?.partes.find((x) => x.n > 0)?.baralho; if (b) void estudar(b); };
  /** daqui a quantos dias volta o próximo cartão de cada baralho sem nada para hoje */
  let voltas = $state<Record<string, number>>({});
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
    await lerMaterias(b.baralhos);
    // com o plano de atrasados, o dia é menor que a soma dos baralhos: a tela diz o mesmo do Hoje
    void quantoHoje().then((h) => (peloPlano = h.conta.plano ? h.total : null)).catch(() => {});
  }
  let peloPlano = $state<number | null>(null);
  /** com o plano, o dia é menor que o que há aqui: o botão diz de onde é o número dele */
  const rotuloEstudar = $derived.by(() => abrindo !== null ? "Abrindo…" : `Estudar ${peloPlano !== null && paraEstudar > 1 ? `os ${numero.format(paraEstudar)} daqui` : numero.format(paraEstudar)}`);
  // a árvore e os resultados se atualizam sem perder a rolagem, a busca nem a seleção
  let visto = untrack(() => mudou);
  $effect(() => {
    if (mudou === visto) return;
    visto = mudou;
    untrack(() => {
      void lerBaralhos().catch(() => {});
      void buscar(consulta.trim(), true);
      contarAtalhos();
    });
  });
  onMount(async () => {
    try {
      await lerBaralhos();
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
  $effect(() => (naBusca && !larga && !consultando && !opcoes ? imersao.entrar() : undefined));
  // o voltar do sistema fecha a vista de cima
  $effect(() => (naBusca && !(larga && atual) ? camada(sairDaBusca) : undefined));
  $effect(() => (consultando ? camada(() => (consultando = null)) : undefined));
  $effect(() => (opcoes ? camada(() => { opcoes = null; void lerBaralhos().catch(() => {}); }) : undefined));
  async function abrirBusca(q?: string, focar = true) {
    if (q !== undefined) consulta = q;
    naProva = null;
    naBusca = true;
    scrollTo(0, 0);
    await tick();
    if (focar) campo?.focus({ preventScroll: true });
  }
  function sairDaBusca() {
    naBusca = false;
    consulta = "";
    void lerBaralhos().catch(() => {});
  }

  // um toque abre o estudo; enquanto o núcleo responde (pode estar numa sincronização), outro
  // toque não enfileira uma segunda sessão
  let abrindo = $state<number | null>(null);
  let erroEstudo = $state("");
  async function estudar(b: Baralho, volta?: "prova") {
    if (abrindo !== null) return;
    abrindo = b.id;
    erroEstudo = "";
    try {
      await nucleo.escolherBaralho(b.id);
      const m = materias.lista.find((x) => x.partes.some((p) => idsDe(p.baralho).includes(b.id)));
      onestudar(b.novos + b.aprendizado + b.revisao, m && m.partes.length > 1 ? `${m.nome}, ${nomeCurto(b.nome)}` : nomeCurto(b.nome), "baralho", 0, undefined, { materia: m?.id, parte: m?.partes.find((p) => idsDe(p.baralho).includes(b.id))?.id, volta });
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
    const d = dataDoDia(dias);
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
  /** o mesmo, para a matéria inteira */
  function comoVai(m: Materia): string {
    // o baralho de uma língua pode ter outro nome ("Frases"): quem o procura acha por ele
    const nomes = m.lingua ? m.partes.map((p) => p.nome).filter((x) => x !== m.nome) : [], de = nomes.length ? `${nomes.slice(0, 2).join(", ")}${nomes.length > 2 ? ` e mais ${nomes.length - 2}` : ""}: ` : "";
    if (m.n) return `${de}${plural(m.n, "cartão", "cartões")} para hoje`;
    if (!m.total) return m.lingua ? "Trilha, textos e exercícios" : "Sem cartões ainda";
    const v = m.partes.map((p) => proximaVolta(p.baralho)).filter((x): x is number => x !== null);
    return v.length ? `Volta ${emQuanto(Math.min(...v))}` : "Nada marcado";
  }
  const giroDa = (m: Materia) => (m.partes.length ? Math.max(...m.partes.map((p) => giro(p.baralho))) : 0);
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

  // ---- arrumar um baralho: renomear, pôr dentro de outro, excluir, exportar
  let renomeando = $state<{ b: Baralho; nome: string; erro: string } | null>(null);
  let movendo = $state<Baralho | null>(null);
  let excluindo = $state<{ b: Baralho; cartoes: number; baralhos: number } | null>(null);
  let exportando = $state<{ b: Baralho; formato: "apkg" | "txt"; revisoes: boolean; ocupado: boolean; erro: string } | null>(null);
  let arquivo = $state.raw<{ nome: string; dados: Uint8Array; cartoes: number } | null>(null);
  const falha = (e: unknown) => (e instanceof Error ? e.message : String(e));
  async function renomear(e: Event) {
    e.preventDefault();
    const r = renomeando, nome = r?.nome.trim();
    if (!r || !nome || nome === nomeCurto(r.b.nome)) return;
    if (nome.includes("::")) { r.erro = "Para pôr dentro de outro baralho, use Mover."; return; }
    try {
      const x = await nucleo.baralhoRenomear(r.b.id, nome);
      renomeando = null;
      await lerBaralhos();
      avisar(`Agora se chama ${nomeCurto(x.nome)}.`);
    } catch (x) { r.erro = `O nome não mudou: ${falha(x)}`; }
  }
  async function moverBaralho(pai: number | null) {
    const b = movendo;
    movendo = null;
    if (!b) return;
    erroEstudo = "";
    try {
      await nucleo.baralhoMover([b.id], pai);
      await lerBaralhos();
      avisar(pai === null ? `${nomeCurto(b.nome)} está na lista principal.` : `${nomeCurto(b.nome)} foi para dentro de ${nomeCurto(achar(baralhos, pai)?.nome ?? "outro baralho")}.`);
    } catch (x) { erroEstudo = `O baralho não foi movido: ${falha(x)}`; }
  }
  async function pedirExcluirBaralho(b: Baralho) {
    aberto = null;
    erroEstudo = "";
    try {
      const p = await nucleo.baralhoExcluir([b.id], true);
      excluindo = { b, cartoes: p.cartoes, baralhos: p.baralhos };
    } catch (x) { erroEstudo = `O baralho não foi excluído: ${falha(x)}`; }
  }
  async function excluirBaralho() {
    const c = excluindo;
    excluindo = null;
    if (!c) return;
    try {
      const r = await nucleo.baralhoExcluir([c.b.id]);
      await lerBaralhos();
      contarAtalhos();
      avisar(`${nomeCurto(c.b.nome)} excluído${r.cartoes ? `, com ${plural(r.cartoes, "cartão", "cartões")}` : ""}.`);
    } catch (x) { erroEstudo = `O baralho não foi excluído: ${falha(x)}`; }
  }
  // dois toques: o iPhone só abre a folha de compartilhar dentro de um toque, e montar demora
  async function exportar() {
    const x = exportando;
    if (!x || x.ocupado) return;
    x.erro = "";
    x.ocupado = true;
    try {
      if (!arquivo) arquivo = await exportarArquivo({ baralho: x.b.id, formato: x.formato, agendamento: x.revisoes, midia: true });
      else if (await entregarArquivo(arquivo.dados, arquivo.nome) === "salvo") {
        avisar(`${nomeCurto(x.b.nome)} exportado: ${plural(arquivo.cartoes, "cartão", "cartões")}.`, false);
        exportando = null;
        arquivo = null;
      }
    } catch (e) { x.erro = `Não deu para exportar: ${falha(e)}`; } finally { x.ocupado = false; }
  }

  // baralho novo, vazio
  let criando = $state(false);
  let dentroDe = $state("");
  /** os nomes inteiros dos baralhos que podem ter outros dentro */
  const caminhos = $derived.by(() => {
    const l: string[] = [];
    const andar = (bs: Baralho[], pai: string) => { for (const b of bs) { const n = pai ? `${pai}::${b.nome}` : b.nome; if (!b.filtrado) l.push(n); andar(b.filhos, n); } };
    andar(baralhos, "");
    return l;
  });
  let nomeNovo = $state("");
  let erroNovo = $state("");
  async function criarBaralho(e: Event) {
    e.preventDefault();
    const nome = nomeNovo.trim();
    if (!nome) return;
    try {
      const r = await navegador.criarBaralho(dentroDe ? `${dentroDe}::${nome}` : nome);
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
    const q = consulta.trim(), onde = escopo;
    void ordem;
    clearTimeout(espera);
    // outra busca, outra seleção
    selecionando = false;
    selecionados = new Set();
    if (!q && !onde) { busca = null; erroBusca = ""; return; }
    if (comLista) espera = setTimeout(() => buscar(q), q ? 280 : 0);
  });

  /** quantas linhas cada página traz */
  const PAGINA = $derived(larga ? 100 : 50);
  const ORDENS: { id: string; nome: string; ordem: Ordem }[] = [
    { id: "novos", nome: "Mais novos", ordem: { coluna: "criado", inversa: true } },
    { id: "antigos", nome: "Mais antigos", ordem: { coluna: "criado" } },
    { id: "mudados", nome: "Mudados por último", ordem: { coluna: "nota_modificada", inversa: true } },
    { id: "frente", nome: "Frente, de A a Z", ordem: { coluna: "frente" } },
    { id: "volta", nome: "Voltam primeiro", ordem: { coluna: "vencimento" } },
    { id: "erros", nome: "Mais erros", ordem: { coluna: "lapsos", inversa: true } },
    { id: "baralho", nome: "Baralho", ordem: { coluna: "baralho" } },
  ];
  let ordenar = $state((() => { try { return localStorage.getItem("ritfer:busca-ordem") ?? "novos"; } catch { return "novos"; } })());
  /** na tabela, quem ordena é o título da coluna */
  let porColuna = $state<{ coluna: Coluna; inversa: boolean } | null>(null);
  const ordem = $derived<Ordem>(larga && porColuna ? porColuna : ORDENS.find((o) => o.id === ordenar)?.ordem ?? {});
  function mudarOrdem(id: string) {
    ordenar = id;
    try { localStorage.setItem("ritfer:busca-ordem", id); } catch { /* vale só agora */ }
  }
  /** o texto da linha sem o nome do arquivo da imagem ou do som, que o Anki põe na tabela dele: ali ele não diz nada */
  const semArquivo = (t: string) => t.replace(/\S+\.(?:webp|png|jpe?g|gif|svg|avif|bmp|mp3|ogg|opus|m4a|wav|mp4|webm)(?=\s|$)/gi, "").replace(/\s+/g, " ").trim();
  /** nos cartões de imagem, qual parte cada um pergunta (a frente de todos é a mesma imagem) e o nome dela */
  let parteDe = $state<Record<number, { n: number; nome: string } | null>>({});
  async function verPartes(b: Busca) {
    const ids = b.itens.map((i) => i.id).filter((id) => !(id in parteDe));
    if (b.por !== "cartao" || !ids.length) return;
    const l = await nucleo.linhas(ids.slice(0, 500));
    parteDe = { ...parteDe, ...Object.fromEntries(l.map((x) => [x.id, x.oclusao ? { n: x.ord + 1, nome: x.parte } : null])) };
  }
  /** a busca com os baralhos da matéria na frente */
  const inteira = (q: string) => (escopo ? (q ? `${escopo} (${q})` : escopo) : q);
  /** Roda a busca do começo. Depois de uma ação, `manter` recarrega as linhas que já estavam na
   *  tela (até 500), para a lista não encolher para a primeira página. */
  async function buscar(q = consulta.trim(), manter = false) {
    if (!q && !escopo) return;
    clearTimeout(espera);
    const meu = ++pedido;
    buscando = true;
    try {
      const quantas = manter && busca ? Math.min(500, Math.max(PAGINA, busca.itens.length)) : PAGINA;
      const r = await navegador.buscarPagina(inteira(q), 0, quantas, ordem);
      if (meu !== pedido) return;
      busca = r;
      void verPartes(r).catch(() => {});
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
      const r = await navegador.buscarPagina(inteira(q), busca.itens.length, PAGINA, ordem);
      // um núcleo sem paginação devolveria a primeira página de novo
      if ((r as { inicio?: number }).inicio === undefined) throw new Error("o núcleo em uso é anterior à paginação. Reinicie o núcleo ou atualize o app.");
      if (meu !== pedido || !busca) return;
      const ja = new Set(busca.itens.map((i) => i.id));
      busca = { ...r, itens: [...busca.itens, ...r.itens.filter((i) => !ja.has(i.id))] };
      void verPartes(busca).catch(() => {});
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

  /** a pergunta antes de excluir, com as contagens que o núcleo calculou */
  let confirmarExcluir = $state<{ alvo: Alvo; notas: number; cartoes: number } | null>(null);
  let escolhendoBaralho = $state(false);
  let etiquetando = $state(false);
  /** a folha de mais ações: fechada (null), na lista ("") ou já numa delas */
  let mais = $state<EtapaMais | null>(null);
  let etiquetaTexto = $state("");
  /** reativar e excluir: o "Mais" da barra */

  const plural = (n: number, um: string, varios: string) => `${numero.format(n)} ${n === 1 ? um : varios}`;
  const alvoDe = (ids: number[]): Alvo => (busca?.por === "nota" ? { note_ids: ids } : { card_ids: ids });

  /** de onde o Shift+clique conta */
  let ancora: number | null = null;
  function clicar(e: MouseEvent, id: number) {
    const soma = e.ctrlKey || e.metaKey;
    if (!selecionando && !soma && !e.shiftKey) { ancora = id; editar = busca?.por === "nota" ? { note_id: id } : { card_id: id }; return; }
    if (!selecionando) entrarSelecao();
    if (e.shiftKey && busca) {
      const ids = busca.itens.map((i) => i.id), a = Math.max(0, ids.indexOf(ancora ?? id)), b = ids.indexOf(id);
      selecionados = new Set([...(soma ? selecionados : []), ...ids.slice(Math.min(a, b), Math.max(a, b) + 1)]);
      todosMarcados = false;
      getSelection()?.removeAllRanges(); // o navegador marcou o texto entre os dois cliques
      return;
    }
    ancora = id;
    alternarItem(id);
  }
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
      const r = await navegador.buscarIds(inteira(consulta.trim()), ordem);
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

  const suspender = () => agir(async (a) => `${plural((await navegador.suspender(a)).cartoes, "cartão suspenso", "cartões suspensos")}.`);
  const reativarLote = () => agir(async (a) => `${plural((await navegador.reativar(a)).cartoes, "cartão reativado", "cartões reativados")}.`);
  /** as ações da folha "Mais" pedem os cartões; no modo de notas, os de cada nota */
  const agirNosCartoes = (acao: (cartoes: number[], alvo: Alvo) => Promise<string>) => agir(async (a) =>
    acao("card_ids" in a ? a.card_ids : (await navegador.buscarIds(`nid:${a.note_ids.join(",")}`)).ids, a));
  /** Ctrl+1 a 7, como no Anki: a bandeira que o cartão já tem sai */
  const porBandeira = (b: number) => agirNosCartoes(async (c) => {
    const nova = cartaoEmFoco?.bandeira === b ? 0 : b, r = await nucleo.lote(c, "bandeira", { bandeira: nova });
    return nova ? `Bandeira ${BANDEIRAS[b].toLowerCase()} em ${plural(r.cartoes, "cartão", "cartões")}.` : `Bandeira tirada de ${plural(r.cartoes, "cartão", "cartões")}.`;
  });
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
      const s = lista.length > 1 ? "s" : "";
      return r.notas ? `Etiqueta${s} ${tirar ? "tirada" : "posta"}${s}: ${lista.join(" ")}.` : "Nada mudou.";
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
      return `${plural(r.cartoes, "cartão excluído", "cartões excluídos")}.`;
    }, "card_ids" in c.alvo ? c.alvo.card_ids : c.alvo.note_ids);
    if (!erroAcao && !mesa) sairSelecao();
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

  /** o que se percorre com as setas: os resultados ou, com a busca vazia, as sugestões */
  const PERCORRE = ".achado, .achados .v-linhas button, .exemplos button";
  function teclaBusca(e: KeyboardEvent) {
    if (e.key === "Enter") { e.preventDefault(); buscar(); }
    else if (e.key === "Escape") { e.preventDefault(); if (consulta) consulta = ""; else if (mesa) irParaLinha(linhaEmFoco); else sairDaBusca(); }
    else if (e.key === "ArrowDown" && !mesa) {
      e.preventDefault();
      const primeiro = document.querySelector<HTMLButtonElement>(PERCORRE);
      if (primeiro) primeiro.focus();
      // a busca ainda está saindo: o foco desce quando ela chegar
      else if (consulta.trim()) void buscar().then(tick).then(() => { if (document.activeElement === campo) document.querySelector<HTMLButtonElement>(".achado")?.focus(); });
    }
  }
  function teclaResultados(e: KeyboardEvent) {
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    e.preventDefault();
    const todos = [...document.querySelectorAll<HTMLButtonElement>(PERCORRE)];
    const i = todos.indexOf(document.activeElement as HTMLButtonElement);
    if (e.key === "ArrowUp" && i <= 0) { campo?.focus(); return; }
    todos[Math.min(todos.length - 1, i + (e.key === "ArrowDown" ? 1 : -1))]?.focus();
  }

  // ---- a tabela do computador
  const comLista = $derived.by(() => naBusca || !!atual?.partes.length);
  const mesa = $derived.by(() => larga && !consultando && !opcoes && comLista);
  let tabela = $state<HTMLElement>();
  /** o cartão em foco: o que aparece ao lado */
  let emFoco = $state<number | null>(null);
  let linhaEmFoco = 0;
  let editandoAqui = $state(false);
  let virado = $state(false);
  let vezDoCartao = $state(0);
  let menu = $state.raw<{ x: number; y: number; itens: Acao[]; rotulo: string } | null>(null);
  const cartaoEmFoco = $derived(busca?.itens.find((i) => i.id === emFoco) ?? null);
  const temAssunto = $derived(!atual || (assunto ? assunto.filhos.length > 0 : fita.length > 0));
  /** a coluna do assunto tem a largura do nome mais comprido à vista: as linhas são grades separadas, e a conta é uma só */
  const larguraDoAssunto = $derived(Math.ceil(Math.max(0, ...(busca?.itens ?? []).map((i) => nomeCurto(i.baralho).length)) * 0.52));
  const comErros = $derived(!!busca?.itens.some((i) => Number(i.lapsos) > 0));
  const COLUNAS = $derived([
    { id: "p", nome: "Pergunta", coluna: "frente" as Coluna, largura: "minmax(0, 1.25fr)" },
    ...(COM_RESPOSTA.current ? [{ id: "r", nome: "Resposta", coluna: "verso" as Coluna, largura: "minmax(0, 1fr)" }] : []),
    ...(temAssunto ? [{ id: "a", nome: "Assunto", coluna: "baralho" as Coluna, largura: `clamp(130px, ${larguraDoAssunto}rem, 30%)` }] : []),
    { id: "v", nome: "Volta", coluna: "vencimento" as Coluna, largura: "104px" },
    // sem nenhum erro na matéria, a coluna seria só espaço em branco
    ...(comErros ? [{ id: "e", nome: "Erros", coluna: "lapsos" as Coluna, largura: "56px" }] : []),
  ]);
  /** um clique ordena, outro inverte, o terceiro volta aos mais novos. Em Erros, primeiro os que têm mais */
  function ordenarPor(c: Coluna) {
    const primeiro = c === "lapsos";
    porColuna = porColuna?.coluna !== c ? { coluna: c, inversa: primeiro } : porColuna.inversa === primeiro ? { coluna: c, inversa: !primeiro } : null;
  }
  // há sempre um cartão ao lado: o primeiro ou, quando ele sai da lista, o vizinho
  $effect(() => {
    const l = busca?.itens;
    if (!mesa || !l) return;
    untrack(() => {
      const k = l.findIndex((i) => i.id === emFoco);
      if (k >= 0) { linhaEmFoco = k; if (!selecionados.size) selecionados = new Set([emFoco!]); return; }
      const id = l[Math.min(linhaEmFoco, l.length - 1)]?.id ?? null;
      emFoco = id; ancora = id; editandoAqui = false;
      selecionados = new Set(id === null ? [] : [id]);
    });
  });
  // outra matéria ou outro assunto: do começo da lista
  $effect(() => { void materia; void assunto; untrack(() => { emFoco = null; linhaEmFoco = 0; editandoAqui = false; tabela?.scrollTo(0, 0); }); });
  $effect(() => { void materia; return () => recorte.escolher(null); });
  function irParaLinha(k: number, estender = false, focar = true) {
    const l = busca?.itens;
    if (!l?.length) return;
    const i = Math.max(0, Math.min(l.length - 1, k)), id = l[i].id;
    if (estender) { const a = Math.max(0, l.findIndex((x) => x.id === (ancora ?? id))); selecionados = new Set(l.slice(Math.min(a, i), Math.max(a, i) + 1).map((x) => x.id)); }
    else { selecionados = new Set([id]); ancora = id; }
    todosMarcados = false; emFoco = id; linhaEmFoco = i; editandoAqui = false;
    if (focar) void tick().then(() => tabela?.querySelector<HTMLElement>(`[data-id="${id}"]`)?.focus());
  }
  function naLinha(e: MouseEvent, id: number) {
    const k = busca!.itens.findIndex((i) => i.id === id);
    if (e.shiftKey) getSelection()?.removeAllRanges();
    if (!(e.ctrlKey || e.metaKey)) { irParaLinha(k, e.shiftKey); return; }
    alternarItem(id);
    if (!selecionados.size) selecionados = new Set([id]);
    ancora = id; emFoco = selecionados.has(id) ? id : [...selecionados][0]; linhaEmFoco = k; editandoAqui = false;
  }
  /** ao lado da tabela; as partes de uma imagem pedem a folha, que é maior */
  const editarEmFoco = () => { if (emFoco !== null && parteDe[emFoco]) editar = { card_id: emFoco }; else editandoAqui = true; };
  /** o que se faz com os cartões escolhidos: a mesma lista no painel e no botão direito */
  const acoes = $derived.by((): Acao[] => {
    const n = selecionados.size, tirado = n === 1 && !!cartaoEmFoco && reativavel(cartaoEmFoco.estado);
    return [
      ...(n === 1 ? [{ nome: "Editar", icone: "lapis", tecla: "E", fazer: editarEmFoco } satisfies Acao] : []),
      { nome: "Mover", icone: "baralhos", tecla: "M", fazer: () => { escolhendoBaralho = true; } },
      { nome: "Etiquetar", icone: "etiqueta", tecla: "T", fazer: () => { etiquetaTexto = ""; etiquetando = true; } },
      ...(tirado ? [] : [{ nome: "Suspender", icone: "pausar", tecla: "S", fazer: suspender } satisfies Acao]),
      ...(tirado || n > 1 ? [{ nome: "Reativar", icone: "certo", tecla: tirado ? "S" : undefined, fazer: reativarLote } satisfies Acao] : []),
      { nome: "Mais ações", icone: "pontos", fazer: () => (mais = "") },
      { nome: n > 1 ? `Excluir ${numero.format(n)}` : "Excluir", icone: "lixo", tecla: "Del", perigo: true, fazer: () => void pedirExclusao() },
    ];
  });
  function menuDaLinha(e: MouseEvent, id: number) {
    e.preventDefault();
    // (o foco é do menu; a linha o recebe de volta quando ele fecha)
    if (!selecionados.has(id)) irParaLinha(busca!.itens.findIndex((i) => i.id === id), false, false);
    // pela tecla de menu não há mouse: abre na própria linha
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect(), peloMouse = e.clientX || e.clientY;
    menu = { x: peloMouse ? e.clientX : r.left + 24, y: peloMouse ? e.clientY : r.bottom, itens: acoes, rotulo: "O que fazer com o cartão" };
  }
  /** o que se faz com um baralho, no botão direito da lateral */
  const acoesDoBaralho = (b: Baralho): Acao[] => [
    ...(paraHoje(b) ? [{ nome: `Estudar ${numero.format(paraHoje(b))}`, icone: "estudar", fazer: () => void estudar(b) } satisfies Acao] : []),
    ...(b.total && !b.filtrado ? [{ nome: "Consultar", icone: "olho", fazer: () => { consultando = { nome: nomeCurto(b.nome), dids: idsDe(b) }; } } satisfies Acao] : []),
    ...(b.filtrado ? [] : [
      { nome: "Novo baralho dentro", icone: "mais", fazer: () => { erroNovo = ""; dentroDe = caminho(b.id) ?? ""; criando = true; } },
      { nome: "Opções", icone: "ajustes", fazer: () => abrirOpcoes(b) },
      { nome: "Renomear", icone: "lapis", fazer: () => { renomeando = { b, nome: nomeCurto(b.nome), erro: "" }; } },
      { nome: "Mover para outro", icone: "baralhos", fazer: () => { movendo = b; } },
      ...(b.total ? [{ nome: "Exportar", icone: "seta", fazer: () => { arquivo = null; exportando = { b, formato: "apkg", revisoes: false, ocupado: false, erro: "" }; } } satisfies Acao] : []),
      ...(b.id !== 1 ? [{ nome: "Excluir", icone: "lixo", perigo: true, fazer: () => void pedirExcluirBaralho(b) } satisfies Acao] : []),
    ] satisfies Acao[]),
  ];
  $effect(() => {
    const m = recorte.menu;
    if (!m || !baralhos.length) return;
    untrack(() => { recorte.pedirMenu(null); const b = achar(baralhos, m.id); if (b) menu = { x: m.x, y: m.y, itens: acoesDoBaralho(b), rotulo: nomeCurto(b.nome) }; });
  });
  /** arrastar uma linha leva os cartões escolhidos; quem recebe é um assunto da lateral */
  function arrastar(e: DragEvent, id: number) {
    if (!selecionados.has(id)) { selecionados = new Set([id]); emFoco = id; ancora = id; }
    const ids = [...selecionados], f = document.createElement("div");
    e.dataTransfer!.setData(CARTOES, JSON.stringify(alvoDe(ids)));
    e.dataTransfer!.effectAllowed = "move";
    f.className = "arrastado"; f.textContent = plural(ids.length, "cartão", "cartões");
    document.body.append(f);
    e.dataTransfer!.setDragImage(f, 16, 16);
    setTimeout(() => f.remove());
  }
  /** a tecla só vale com o foco na tabela ou no painel: fora deles, T e S são do app inteiro */
  function teclaDaMesa(e: KeyboardEvent) {
    const alvo = e.target as HTMLElement, ctrl = e.ctrlKey || e.metaKey;
    if (editandoAqui || menu || alvo.closest("input, textarea, select, [contenteditable]") || !busca?.itens.length) return;
    const naTabela = !!tabela?.contains(alvo), k = e.key;
    // as teclas do navegador do Anki: a data, voltar a novo, localizar e substituir
    const folha = !ctrl ? undefined : e.altKey ? ({ KeyN: "novo", KeyF: "trocar" } as const)[e.code as "KeyN"] : e.shiftKey && e.code === "KeyD" ? "data" : undefined;
    if (folha) { mais = folha; e.preventDefault(); e.stopPropagation(); return; }
    if (e.altKey) return;
    let fez = true;
    if (naTabela && k === "ArrowDown") irParaLinha(linhaEmFoco + 1, e.shiftKey);
    else if (naTabela && k === "ArrowUp") { if (linhaEmFoco === 0 && !e.shiftKey) campo?.focus(); else irParaLinha(linhaEmFoco - 1, e.shiftKey); }
    else if (naTabela && k === "PageDown") irParaLinha(linhaEmFoco + 12, e.shiftKey);
    else if (naTabela && k === "PageUp") irParaLinha(linhaEmFoco - 12, e.shiftKey);
    else if (naTabela && k === "Home") irParaLinha(0, e.shiftKey);
    else if (naTabela && k === "End") irParaLinha(busca.itens.length - 1, e.shiftKey);
    else if (k === " " && alvo.matches(".fila")) { if (ctrl) { alternarItem(emFoco!); if (!selecionados.size) selecionados = new Set([emFoco!]); } else virado = !virado; }
    else if (k === "Enter" && alvo.matches(".fila")) editarEmFoco();
    else if (k.toLowerCase() === "a" && ctrl) void marcarTodos();
    else if (ctrl && !e.shiftKey && /^[1-7]$/.test(k)) void porBandeira(Number(k));
    else if (k === "Escape" && selecionados.size > 1) irParaLinha(linhaEmFoco);
    else if (k === "Escape" && consulta) { consulta = ""; campo?.focus(); }
    else if (k === "Escape" && naBusca && !atual) sairDaBusca();
    else if (k === "Delete") void pedirExclusao();
    else if (!ctrl && !e.shiftKey && k.length === 1) { const a = acoes.find((x) => x.tecla?.toLowerCase() === k.toLowerCase()); if (a) a.fazer(); else fez = false; }
    else fez = false;
    if (fez) { e.preventDefault(); e.stopPropagation(); }
  }
  /** a tabela vai até o pé da janela: quem rola é ela, e não a página */
  function ateOFim(el: HTMLElement) {
    const medir = () => { el.style.height = `${Math.max(400, innerHeight - el.getBoundingClientRect().top - scrollY)}px`; };
    medir();
    addEventListener("resize", medir);
    void document.fonts?.ready.then(medir);
    return { destroy: () => removeEventListener("resize", medir) };
  }
  /** perto do fim, a próxima página vem sozinha */
  function pertoDoFim(e: Event) {
    const t = e.currentTarget as HTMLElement;
    if (busca && busca.itens.length < busca.total && t.scrollTop + t.clientHeight > t.scrollHeight - 900) void mostrarMais();
  }
  const voltaCurta = (i: Busca["itens"][number]) => { const t = quandoVolta(i).replace(/^Volta /, "").replace(/^n[ao] /, ""); return t === "Adiado para amanhã" ? "adiado" : t.toLowerCase(); };

  function tecla(e: KeyboardEvent) {
    if (consultando || opcoes || menu || editandoAqui || document.querySelector("dialog[open]") || e.altKey) return;
    if (selecionando && e.key === "Escape") { e.preventDefault(); sairSelecao(); return; }
    // Ctrl+Delete exclui, como no navegador do Anki
    if (selecionando && selecionados.size && e.key === "Delete" && e.ctrlKey) { e.preventDefault(); void pedirExclusao(); return; }
    const digitando = (e.target as HTMLElement | null)?.closest?.("input, textarea, select, [contenteditable]");
    const k = e.key.toLowerCase(), ctrl = e.ctrlKey || e.metaKey;
    // o campo já está aqui: vai para ele, sem recomeçar a tela
    if ((k === "b" && !digitando && !ctrl && !e.shiftKey) || (k === "f" && ctrl && !e.shiftKey)) {
      e.preventDefault();
      if (mesa) { campo?.focus(); campo?.select(); } else void abrirBusca().then(() => campo?.select());
    } else if (mesa) {
      if (e.key === "ArrowDown" && (!digitando || e.target === campo) && !tabela?.contains(e.target as Node)) { e.preventDefault(); irParaLinha(e.target === campo ? 0 : linhaEmFoco); }
    } else if (naBusca && !digitando) {
      if (k === "a" && ctrl && busca?.total) { e.preventDefault(); if (!selecionando) entrarSelecao(); if (!todosMarcados && selecionados.size !== busca.total) void marcarTodos(); }
      else if (e.key === "Escape") { e.preventDefault(); if (consulta) { consulta = ""; campo?.focus(); } else sairDaBusca(); }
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
        const r = await navegador.buscarIds(inteira(consulta.trim()));
        alvo = Array.isArray(r.ids) ? r.ids : (await nucleo.buscar(inteira(consulta.trim()), 500)).itens.map((i) => i.id);
      }
      const n = ((await nucleo.reativar(alvo)) as { cartoes?: number }).cartoes ?? alvo.length;
      avisar(`${plural(n, "cartão reativado", "cartões reativados")}.`);
      await buscar(consulta.trim(), true);
      contarAtalhos();
    } catch (e) {
      erroBusca = `Não deu para reativar: ${e instanceof Error ? e.message : e}`;
    } finally {
      reativando = false;
    }
  }

  async function editou(mudou: boolean) {
    if (mudou) { await buscar(consulta.trim(), true); vezDoCartao++; }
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
  <OpcoesBaralho id={opcoes.id} nome={nomeCurto(opcoes.nome)} de={embutido ? "Cartões" : atual?.nome} onsair={() => { opcoes = null; void lerBaralhos().catch(() => {}); }} />
{:else if daProva && atual}
  {@const b = daProva}
  <div class="v-pagina da-prova" class:embutido>
    {#if embutido}<button class="v-voltar" onclick={() => (naProva = null)}><Icone nome="voltar" tamanho={20} />Cartões</button><h2 class="v-titulo">{nomeCurto(b.nome)}</h2>
    {:else}<h1 tabindex="-1" use:caber>{atual.nome}</h1>{@render abas()}{/if}
    <div id="painel-materia" role={embutido ? undefined : "tabpanel"} aria-labelledby={embutido ? undefined : "aba-materia-prova"}>
      <Prova baralho={b.id} paraHoje={b.novos + b.aprendizado + b.revisao} assuntos={b.filhos.map((x) => ({ id: x.id, nome: nomeCurto(x.nome) }))} onassunto={verAssunto} abrindo={abrindo !== null} {mudou} onestudar={() => void estudar(b, "prova")} onrever={(r) => onprova?.({ materia: atual!.id, baralho: b.id, ...r })} />
    </div>
  </div>
{:else if mesa}
  <!-- svelte-ignore a11y_no_static_element_interactions -->
  <div class="mesa" class:dentro={embutido} use:ateOFim onkeydown={teclaDaMesa}>
    {#if !embutido}<h1 tabindex="-1" use:caber>{assunto ? nomeCurto(assunto.nome) : atual?.nome ?? "Buscar"}</h1>{/if}
    {#if comAbas}{@render abas()}{/if}
    <!-- sem nenhum cartão não há o que buscar: a barra fica só com as opções -->
    <div class="barra" class:nada={!!atual && !assunto && !atual.total && !consulta.trim()} role="search">
      <input bind:this={campo} bind:value={consulta} class="v-busca" type="search" aria-label="Buscar nos cartões, com a sintaxe do Anki"
        placeholder="Buscar em {assunto ? nomeCurto(assunto.nome) : atual?.nome ?? "todos os cartões"}" autocomplete="off" autocapitalize="off" spellcheck="false" onkeydown={teclaBusca} />
      <span class="quantos" role="status">{!busca ? "" : selecionados.size > 1 ? `${numero.format(selecionados.size)} de ${numero.format(busca.total)}` : plural(busca.total, busca.por === "nota" ? "nota" : "cartão", busca.por === "nota" ? "notas" : "cartões")}</span>
      {#if paraEstudar}<button class="v-grande" disabled={abrindo !== null} onclick={estudarDaqui}>{rotuloEstudar}</button>{/if}
      {#if atual}<button class="mais-materia" onclick={abrirMais} aria-haspopup="dialog" aria-label="Opções de {aqui}"><Icone nome="pontos" tamanho={22} /></button>{/if}
    </div>
    {#if peloPlano !== null}<p class="v-apoio">O plano de hoje pede {plural(peloPlano, "cartão", "cartões")}, somando as matérias.</p>{/if}
    {#if erroEstudo || erroAcao || erroMais}<p class="v-erro" role="alert">{erroEstudo || erroAcao || erroMais}</p>{/if}
    {#if incompleta}
      <div class="vazio"><strong>Falta completar <code>{incompleta}</code></strong><p>Depois dos dois pontos vem o nome, sem espaço.</p></div>
    {:else if erroBusca}
      <p class="v-erro" role="alert"><strong>A busca não foi entendida</strong> {#each partesErro(erroBusca) as p, i (i)}{#if p.codigo}<code>{p.texto}</code>{:else}{p.texto}{/if}{/each}</p>
    {:else if !consulta.trim() && !escopo}
      <div class="sugestoes">
        {#if ATENCAO.some((a) => atencao[a.q])}
          <ul class="v-linhas">{#each ATENCAO.filter((a) => atencao[a.q]) as a (a.q)}<li><button onclick={() => (consulta = a.q)}><span>{a.nome}</span><small>{plural(atencao[a.q], "cartão", "cartões")}</small></button></li>{/each}</ul>
        {/if}
        <div><h2 class="v-h2">Procurar por</h2>
          <ul class="exemplos">{#each exemplos as [q, d] (d)}<li><button onclick={() => { consulta = q; campo?.focus(); }}><code>{q}</code> {d}</button></li>{/each}</ul></div>
      </div>
    {:else if busca?.total === 0}
      <div class="vazio" role="status">
        {#if consulta.trim() || !onnovo}
          <strong>{consulta.trim() ? `Nenhum cartão com “${consulta.trim()}”` : "Nenhum cartão ainda"}</strong>
          <p>Confira a escrita ou crie o cartão agora.</p>
          {#if onnovo}<button class="v-grande" onclick={() => onnovo()}>Criar cartão</button>{/if}
        {:else}{@render primeiro()}{/if}
      </div>
    {:else if busca}
      <div class="duas">
        <!-- svelte-ignore a11y_interactive_supports_focus -->
        <div class="tabela" role="grid" aria-label="Cartões" aria-multiselectable="true" aria-rowcount={busca.total + 1} aria-busy={buscando} bind:this={tabela} onscroll={pertoDoFim} style:--colunas={COLUNAS.map((c) => c.largura).join(" ")}>
          <div class="titulos" role="row">
            {#each COLUNAS as c (c.id)}
              <div role="columnheader" aria-sort={porColuna?.coluna === c.coluna ? (porColuna.inversa ? "descending" : "ascending") : "none"}>
                <button onclick={() => ordenarPor(c.coluna)} title="Ordenar por {c.nome.toLowerCase()}">{c.nome}{#if porColuna?.coluna === c.coluna}<span class="sentido" class:desce={porColuna.inversa}><Icone nome="seta" tamanho={14} /></span>{/if}</button></div>
            {/each}
          </div>
          {#each busca.itens as i (i.id)}
            <!-- svelte-ignore a11y_click_events_have_key_events -->
            <div class="fila" role="row" data-id={i.id} tabindex={emFoco === i.id ? 0 : -1} aria-selected={selecionados.has(i.id)} class:foco={emFoco === i.id} class:fora={i.estado === "suspenso"} draggable="true"
              onclick={(e) => naLinha(e, i.id)} ondblclick={editarEmFoco} oncontextmenu={(e) => menuDaLinha(e, i.id)} ondragstart={(e) => arrastar(e, i.id)}>
              {#each COLUNAS as c (c.id)}
                {#if c.id === "p"}<b role="gridcell">{#each partes(semArquivo(i.pergunta) || (i.pergunta || parteDe[i.id] ? "Imagem" : "(sem texto)")) as p, k (k)}{#if p.m}<mark>{p.t}</mark>{:else}{p.t}{/if}{/each}{#if parteDe[i.id]}, parte {parteDe[i.id]?.n}{/if}</b>
                {:else if c.id === "r"}<span role="gridcell">{#each partes(parteDe[i.id] ? parteDe[i.id]!.nome : semArquivo(i.resposta)) as p, k (k)}{#if p.m}<mark>{p.t}</mark>{:else}{p.t}{/if}{/each}</span>
                {:else if c.id === "a"}<span role="gridcell">{nomeCurto(i.baralho)}</span>
                {:else if c.id === "v"}<span role="gridcell">{#if i.bandeira}{@render bandeira(i.bandeira)}{/if}{voltaCurta(i)}</span>
                {:else}<span role="gridcell" class="numero">{i.lapsos && i.lapsos !== "0" ? i.lapsos : ""}</span>{/if}
              {/each}
            </div>
          {/each}
          {#if carregandoMais}<p class="v-apoio">Carregando…</p>{/if}
        </div>
        {#if emFoco !== null && cartaoEmFoco}
          <DetalheCartao id={emFoco} porNota={busca.por === "nota"} varios={selecionados.size} quando={quandoVolta(cartaoEmFoco)} {acoes} editando={editandoAqui} bind:revelado={virado} vez={vezDoCartao}
            onpronto={() => { editandoAqui = false; void tick().then(() => tabela?.querySelector<HTMLElement>(".fila.foco")?.focus()); }} onsalvou={editou} onexcluir={(note_id) => void pedirExclusao({ note_ids: [note_id] })} />
        {/if}
      </div>
    {/if}
  </div>
{:else if naBusca}
  <div class="busca-tela">
    <form class="topo-busca" role="search" onsubmit={(e) => { e.preventDefault(); buscar(); }}>
      <button type="button" class="volta" onclick={sairDaBusca} aria-label="Voltar para {atual?.nome ?? "Matérias"}"><Icone nome="voltar" tamanho={22} /></button>
      <input bind:this={campo} bind:value={consulta} class="v-busca" type="search" aria-label="Buscar nos seus cartões, com a sintaxe do Anki" placeholder={atual ? `Buscar em ${atual.nome}` : "Buscar nos seus cartões"}
        autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="search" onkeydown={teclaBusca} />
    </form>

    <section class="achados" class:selecionando aria-label="Resultados da busca" aria-busy={buscando}>
      {#if !consulta.trim() && !escopo}
        {#if ATENCAO.some((a) => atencao[a.q])}
          <!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
          <ul class="v-linhas" onkeydown={teclaResultados}>
            {#each ATENCAO.filter((a) => atencao[a.q]) as a (a.q)}
              <li><button onclick={() => abrirBusca(a.q)}><span>{a.nome}</span><small>{plural(atencao[a.q], "cartão", "cartões")}</small></button></li>
            {/each}
          </ul>
        {/if}
        <h2 class="v-h2">Procurar por</h2>
        <!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
        <ul class="exemplos" onkeydown={teclaResultados}>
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
            {#if consulta.trim() || !onnovo}
              <strong>{consulta.trim() ? `Nenhum cartão com “${consulta.trim()}”` : "Nenhum cartão ainda"}</strong>
              <p>Confira a escrita ou crie o cartão agora.</p>
              {#if onnovo}<button class="v-grande" onclick={() => onnovo()}>Criar cartão</button>{/if}
            {:else}{@render primeiro()}{/if}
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
          {#if !selecionando && busca.total > 1}
            <label class="ordem"><span>Ordem</span>
              <select value={ordenar} onchange={(e) => mudarOrdem(e.currentTarget.value)}>{#each ORDENS as o (o.id)}<option value={o.id}>{o.nome}</option>{/each}</select></label>
          {/if}
          {#if erroAcao}<p class="v-erro" role="alert">{erroAcao}</p>{/if}
          {@render listaDeCartoes()}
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
        <button onclick={() => (mais = "")} disabled={!selecionados.size || agindo}><Icone nome="pontos" tamanho={22} />Mais</button>
      </div>
    {/if}
  </div>
{:else}
  <div class="v-pagina baralhos" class:embutido class:raiz={!materia}>
    {#if !embutido}<h1 tabindex="-1" use:caber>{materia ? atual?.nome ?? "" : "Matérias"}</h1>{/if}
    {#if comAbas}{@render abas()}{/if}
    {#if atual?.partes.length}
      <div class="comeco">
        {#if paraEstudar}<button class="v-grande estudar" disabled={abrindo !== null} onclick={estudarDaqui}>{rotuloEstudar}</button>
        {:else}<p class="v-apoio">{assunto ? comoEsta(assunto) : comoVai(atual)}</p>{/if}
        <button class="mais-materia" onclick={abrirMais} aria-haspopup="dialog" aria-label="Opções de {aqui}"><Icone nome="pontos" tamanho={22} /></button>
      </div>
      {#if fita.length}
        <div class="fita" role="group" aria-label="Assuntos">
          <button aria-pressed={!assunto} onclick={() => recorte.escolher(null)}>Todos</button>
          {#each fita as { b } (b.id)}<button aria-pressed={assunto?.id === b.id} onclick={() => recorte.escolher(b.id)}>{nomeCurto(b.nome)}{#if paraHoje(b)}<em>{numero.format(paraHoje(b))}<i class="so-leitor"> para hoje</i></em>{/if}</button>{/each}
        </div>
      {/if}
    {/if}
    {#if !materia || (atual?.partes.length && atual.total)}<button class="v-busca falsa" onclick={() => abrirBusca()}>{aqui ? `Buscar em ${aqui}` : "Buscar nos seus cartões"} <kbd>B</kbd></button>{/if}
    {#if peloPlano !== null}<p class="v-apoio">O plano de hoje pede {plural(peloPlano, "cartão", "cartões")}, somando as matérias.</p>{/if}
    {#if erroBaralhos}
      <p class="v-erro" role="alert"><strong>Os baralhos não abriram</strong> {erroBaralhos}</p>
    {:else if carregado}
      {#if erroEstudo || erroBusca}<p class="v-erro" role="alert">{erroEstudo || erroBusca}</p>{/if}
      {#if !materia}
        <ul class="arvore">
          {#each materias.lista as m (m.id)}
            <li><button class="baralho" class:quieta={!m.n} data-materia={m.id} data-tela={m.lingua ? "ler" : undefined} onclick={() => onmateria?.(m)}>
              <!-- a matéria é um cartão com o que ela tem para hoje; quanto mais torto, mais atraso -->
              <span class="macinho" class:vazio-hoje={!m.n} aria-hidden="true"><i></i><i style:transform="rotate({giroDa(m)}deg)">{m.n || ""}</i></span>
              <span class="nome" use:caber={17}>{m.nome}<em>{comoVai(m)}{#if quandoProva(m)}<i>{quandoProva(m)}</i>{/if}</em></span><Icone nome="seta" tamanho={18} />
            </button></li>
          {/each}
        </ul>
        {#if TABELA.current && onnovamateria && materias.lista.length <= 6}<ParaComecar onver={(p) => onnovamateria(p)} />{/if}
      {:else if busca?.total}
        <div class="contagem"><span role="status">{plural(busca.total, busca.por === "nota" ? "nota" : "cartão", busca.por === "nota" ? "notas" : "cartões")}</span>
          <button class="v-elo" onclick={() => void abrirBusca(undefined, false).then(entrarSelecao)}>Selecionar</button></div>
        {@render listaDeCartoes()}
      {:else if busca || !atual?.partes.length}
        <div class="vazio" role="status">{@render primeiro()}</div>
      {/if}
      {#if !materia || !atual?.partes.length}
        <div class="pe">
          {#if !materia && onnovamateria}<button class="v-contorno" onclick={() => onnovamateria()}>Nova matéria</button>{/if}
          {@render trazer()}
        </div>
      {/if}
    {:else}
      <div class="carregando" aria-busy="true"><span class="so-leitor">Abrindo os baralhos</span></div>
    {/if}
  </div>
{/if}

{#snippet abas()}
  <div class="abas-materia"><Abas abas={ABAS} aba={naProva === null ? "cartoes" : "prova"} rotulo={atual?.nome ?? ""} prefixo="aba-materia" painel="painel-materia" onescolher={trocarAba} /></div>
{/snippet}

<!-- sem nenhum cartão: o lugar do primeiro, em contorno, como as peças que ainda não foram feitas no Hoje e na Trilha -->
{#snippet primeiro()}
  <div class="primeiro">
    <strong>O primeiro cartão sai daqui</strong>
    <p>Cole um texto, uma lista ou uma tabela.</p>
    {#if onnovo}<button class="v-grande" onclick={() => onnovo(true)}>Colar ou abrir um arquivo</button>
      <button class="v-quieto" onclick={() => onnovo()}>Escrever um cartão</button>{/if}
  </div>
{/snippet}

{#snippet trazer()}
  <Importar classe="v-linha acao" onmudou={() => { void lerBaralhos(); void buscar(consulta.trim(), true); contarAtalhos(); }} />
  {#if onoclusao}<button class="v-linha acao" onclick={onoclusao}><span>Cartão com imagem<em>Esconda partes de um mapa, um esquema, uma foto</em></span><Icone nome="seta" tamanho={18} /></button>{/if}
{/snippet}

{#snippet listaDeCartoes()}
  <ul class="lista">
    {#each busca!.itens as i (i.id)}
      {@const escolhido = selecionados.has(i.id)}
      <li>
        <button class="achado" onkeydown={teclaResultados} aria-pressed={selecionando ? escolhido : undefined}
          onclick={(e) => clicar(e, i.id)}>
          {#if selecionando}<span class="v-marca" aria-hidden="true"><svg width="12" height="12" viewBox="0 0 12 12"><path d="m2 6.300 2.700 2.700L10 3.400" fill="none" stroke="currentColor" stroke-width="2.200" stroke-linecap="round" stroke-linejoin="round" /></svg></span>{/if}
          <span class="dentro">
            <b>{#each partes(semArquivo(i.pergunta) || (i.pergunta || parteDe[i.id] ? "Imagem" : "(sem texto)")) as p, k (k)}{#if p.m}<mark>{p.t}</mark>{:else}{p.t}{/if}{/each}{#if parteDe[i.id]}, parte {parteDe[i.id]?.n}{/if}</b>
            <span class="baixo"><em>{#each partes(parteDe[i.id] ? parteDe[i.id]!.nome : semArquivo(i.resposta)) as p, k (k)}{#if p.m}<mark>{p.t}</mark>{:else}{p.t}{/if}{/each}</em>
              <small>{quandoVolta(i)}{#if i.estado === "marcado"}, marcado{/if}{#if i.bandeira}{@render bandeira(i.bandeira)}{/if}</small></span>
            {#if maisColunas && busca?.por === "cartao"}<small>{extras(i)}</small>{/if}
          </span>
        </button>
        {#if !selecionando && busca?.por === "cartao" && reativavel(i.estado)}
          <button class="v-elo" onclick={() => reativar([i.id])} disabled={reativando} aria-label="Reativar: {i.pergunta || 'cartão'}">Reativar</button>
        {/if}
      </li>
    {/each}
  </ul>
  {#if busca!.itens.length < busca!.total}
    <button class="v-quieto" onclick={mostrarMais} disabled={carregandoMais} aria-busy={carregandoMais}>{carregandoMais ? "Carregando…" : `Mostrar mais (faltam ${numero.format(busca!.total - busca!.itens.length)})`}</button>
  {/if}
  {#if erroMais}<p class="v-erro" role="alert">{erroMais}</p>{/if}
{/snippet}

{#if daMateria && atual}
  <Folha titulo={atual.nome} onfechar={() => (daMateria = false)}>
    <button class="v-contorno" onclick={() => { daMateria = false; erroNovo = ""; dentroDe = atual?.partes[0]?.caminho ?? ""; criando = true; }}>Novo baralho</button>
    {@render trazer()}
  </Folha>
{/if}

{#if aberto}
  {@const b = aberto}
  <Folha titulo={nomeCurto(b.nome)} onfechar={() => (aberto = null)}>
    <p class="intro-folha">{comoEsta(b)}{paraHoje(b) ? "" : "."}{#if b.filtrado}{" "}Montado para a sessão de hoje; ao estudar, cada cartão volta ao baralho dele.{/if}</p>
    {#if paraHoje(b)}<button class="v-grande" data-foco onclick={() => estudar(b)} disabled={abrindo !== null} aria-busy={abrindo === b.id}>{abrindo === b.id ? "Abrindo…" : "Estudar agora"}</button>{/if}
    <ul class="acoes-lista">
      {#if b.total && !b.filtrado}
        <!-- (com a lista ao lado, "Ver a lista" não leva a lugar nenhum) -->
        <li><button onclick={() => { consultando = { nome: nomeCurto(b.nome), dids: idsDe(b) }; aberto = null; scrollTo(0, 0); }}><Icone nome="olho" tamanho={22} /><span>Consultar os cartões<em>Só olhar. Não conta como revisão</em></span></button></li>
      {/if}
      {#if !b.filtrado}<li><button onclick={() => { dentroDe = caminho(b.id) ?? ""; aberto = null; erroNovo = ""; criando = true; }}><Icone nome="mais" tamanho={22} /><span>Novo baralho<em>Dentro deste</em></span></button></li>
        {#if embutido && atual?.partes.some((p) => p.id === b.id)}<li><button onclick={() => { naProva = b.id; aberto = null; scrollTo(0, 0); }}><Icone nome="hoje" tamanho={22} /><span>Prova com data<em>{quandoDoBaralho(b.id) || "Rever tudo antes do dia"}</em></span></button></li>{/if}
        <li><button onclick={() => abrirOpcoes(b)}><Icone nome="ajustes" tamanho={22} /><span>Opções<em>Novos e revisões por dia</em></span></button></li>
        <li><button onclick={() => { renomeando = { b, nome: nomeCurto(b.nome), erro: "" }; aberto = null; }}><Icone nome="lapis" tamanho={22} /><span>Renomear</span></button></li>
        <li><button onclick={() => { movendo = b; aberto = null; }}><Icone nome="baralhos" tamanho={22} /><span>Mover<em>Para dentro de outro baralho</em></span></button></li>
        {#if b.total}<li><button onclick={() => { arquivo = null; exportando = { b, formato: "apkg", revisoes: false, ocupado: false, erro: "" }; aberto = null; }}><Icone nome="seta" tamanho={22} /><span>Exportar<em>Um arquivo, para o Anki ou outra pessoa</em></span></button></li>{/if}
        {#if b.id !== 1}<li><button class="perigo" onclick={() => pedirExcluirBaralho(b)}><Icone nome="lixo" tamanho={22} /><span>Excluir</span></button></li>{/if}{/if}
    </ul>
  </Folha>
{/if}

{#if criando}
  <Folha titulo="Novo baralho" onfechar={() => (criando = false)}>
    <form id="form-baralho" onsubmit={criarBaralho}>
      <label class="v-campo"><span>Nome</span>
        <!-- svelte-ignore a11y_autofocus -->
        <input bind:value={nomeNovo} placeholder="Viagem" autocomplete="off" autofocus oninput={() => (erroNovo = "")} />
      </label>
      {#if caminhos.length}
        <label class="v-campo"><span>Dentro de</span>
          <select bind:value={dentroDe}><option value="">Nenhum</option>{#each caminhos as c (c)}<option value={c}>{c.split("::").join(", ")}</option>{/each}</select></label>
      {/if}
      {#if erroNovo}<p class="v-erro" role="alert">{erroNovo}</p>{/if}
    </form>
    {#snippet rodape()}<button class="v-grande" type="submit" form="form-baralho" disabled={!nomeNovo.trim()}>Criar baralho</button>{/snippet}
  </Folha>
{/if}

{#snippet bandeira(b: number)}<i class="bandeira" style:background={CORES_BANDEIRA[b]}><span class="so-leitor">bandeira {BANDEIRAS[b].toLowerCase()}, </span></i>{/snippet}

{#if mais !== null && selecionados.size}
  <MaisAcoes quantos={selecionados.size} exemplo={busca?.por === "nota" ? { note_id: [...selecionados][0] } : { card_id: [...selecionados][0] }} etapa={mais} onagir={(f) => void agirNosCartoes(f)} onfechar={() => (mais = null)}>
    {#snippet antes()}{#if !mesa}<li><button onclick={() => { mais = null; reativarLote(); }}><Icone nome="certo" tamanho={22} /><span>Reativar<em>Voltam para as revisões</em></span></button></li>{/if}{/snippet}
    {#snippet depois()}{#if !mesa}<li><button class="v-perigo" onclick={() => { mais = null; void pedirExclusao(); }}><Icone nome="lixo" tamanho={22} /><span>Excluir</span></button></li>{/if}{/snippet}
  </MaisAcoes>
{/if}

{#if menu}<MenuContexto {...menu} onfechar={() => (menu = null)} />{/if}

{#if editar}
  <EditarNota alvo={editar} onfechar={() => (editar = null)} onsalvou={editou}
    onexcluir={(note_id) => pedirExclusao({ note_ids: [note_id] })} />
{/if}

{#if renomeando}
  {@const r = renomeando}
  <Folha titulo="Renomear" onfechar={() => (renomeando = null)}>
    <form id="form-renomear" onsubmit={renomear}>
      <label class="v-campo"><span>Nome</span>
        <input data-foco bind:value={r.nome} autocomplete="off" onfocus={(e) => e.currentTarget.select()} oninput={() => (r.erro = "")} /></label>
      {#if r.erro}<p class="v-erro" role="alert">{r.erro}</p>{/if}
    </form>
    {#snippet rodape()}<button class="v-grande" type="submit" form="form-renomear" disabled={!r.nome.trim() || r.nome.trim() === nomeCurto(r.b.nome)}>Salvar</button>{/snippet}
  </Folha>
{/if}

{#if movendo}
  <EscolherBaralho titulo="Mover {nomeCurto(movendo.nome)}" fora={idsDe(movendo)} onescolher={(b) => moverBaralho(Number(b))}
    ontopo={() => moverBaralho(null)} onfechar={() => (movendo = null)} />
{/if}

{#if excluindo}
  {@const c = excluindo}
  <Dialogo titulo="Excluir {nomeCurto(c.b.nome)}?" onfechar={() => (excluindo = null)}>
    <p>{c.cartoes ? `${plural(c.cartoes, "cartão vai", "cartões vão")} junto, com o histórico.` : "Ele não tem cartões."}{c.baralhos > 1 ? ` ${plural(c.baralhos - 1, "baralho de dentro também sai", "baralhos de dentro também saem")}.` : ""} Dá para desfazer.</p>
    <button class="v-grande v-perigo" onclick={excluirBaralho}>{c.cartoes ? `Excluir com ${plural(c.cartoes, "cartão", "cartões")}` : "Excluir baralho"}</button>
    <button class="v-quieto" data-foco onclick={() => (excluindo = null)}>Cancelar</button>
  </Dialogo>
{/if}

{#if exportando}
  {@const x = exportando}
  <Folha titulo="Exportar {nomeCurto(x.b.nome)}" onfechar={() => { exportando = null; arquivo = null; }}>
    <label class="v-campo"><span>Formato</span>
      <select bind:value={x.formato} disabled={x.ocupado} onchange={() => (arquivo = null)}><option value="apkg">Baralho do Anki, com imagens e áudios</option><option value="txt">Texto, para uma planilha</option></select></label>
    {#if x.formato === "apkg"}
      <button type="button" class="v-op" role="checkbox" aria-checked={x.revisoes} disabled={x.ocupado} onclick={() => { x.revisoes = !x.revisoes; arquivo = null; }}>
        <span>Levar as suas revisões<em>Desligado, vai como baralho novo</em></span><i class="v-chave"></i></button>
    {/if}
    {#if x.erro}<p class="v-erro" role="alert">{x.erro}</p>{/if}
    {#snippet rodape()}<button class="v-grande" onclick={exportar} disabled={x.ocupado} aria-busy={x.ocupado}>{arquivo ? `Salvar o arquivo (${plural(arquivo.cartoes, "cartão", "cartões")})` : x.ocupado ? "Preparando…" : "Preparar o arquivo"}</button>{/snippet}
  </Folha>
{/if}

{#if confirmarExcluir}
  {@const c = confirmarExcluir}
  <Dialogo titulo={c.cartoes === 1 ? "Excluir este cartão?" : `Excluir ${numero.format(c.cartoes)} cartões?`} onfechar={() => (confirmarExcluir = null)}>
    <p>{c.cartoes === 1 ? "Ele sai" : "Eles saem"} com o histórico de revisões{c.notas !== c.cartoes ? `, porque os cartões feitos do mesmo texto saem juntos` : ""}. Dá para desfazer.</p>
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

  .abas-materia { margin: -8px 0 18px; }
  .nome em i { display: block; margin-top: 2px; font-style: normal; font-weight: 640; color: var(--tinta); }
  .arvore { list-style: none; margin: 0 0 26px; padding: 0; }
  .arvore li { display: flex; align-items: center; border-bottom: 1px solid var(--linha); }
  /* os assuntos, em fita: passam da borda da tela e rolam. (relative: o texto só para leitor de tela é absoluto e,
     sem isto, escaparia do recorte e alargaria a página) */
  .fita { position: relative; display: flex; gap: 8px; margin: 0 calc(-1 * var(--beira)) 14px; padding: 2px var(--beira); overflow-x: auto; scrollbar-width: none; scroll-padding: 22px;
    mask-image: linear-gradient(to right, #000 calc(100% - 1.5 * var(--beira)), transparent); }
  .fita::-webkit-scrollbar { display: none; }
  .fita button { flex: none; min-height: 44px; padding: 0 15px; display: flex; align-items: center; gap: 8px; border: 1.5px solid var(--campo); border-radius: 12px; background: none; color: var(--tinta); font: inherit; font-size: 0.9375rem; font-weight: 620; cursor: pointer; }
  .fita em { font-style: normal; font-weight: 560; color: var(--grafite); }
  .fita [aria-pressed="true"] { border-color: var(--marca); background: var(--marca); color: var(--marca-tinta); }
  .fita [aria-pressed="true"] em { color: inherit; }
  .baralho > :global(.icone) { flex: none; color: var(--grafite); }
  .comeco { display: flex; align-items: center; gap: 10px; margin-bottom: 14px; }
  .comeco .v-apoio { flex: 1; margin: 0; }
  .estudar { flex: 1; margin: 0; }
  .mais-materia { flex: none; width: 52px; height: 52px; display: grid; place-items: center; border: 0; border-radius: 13px; background: var(--superficie-2); color: var(--tinta); cursor: pointer; }
  .mais-materia:active { transform: scale(0.97); }
  .embutido { padding-top: 22px; }
  .baralho { flex: 1; min-width: 0; min-height: 92px; padding: 12px 0; display: flex; align-items: center; gap: 20px; border: 0; background: none; color: var(--tinta); font-size: 1rem; text-align: left; cursor: pointer; }
  .nome { flex: 1; min-width: 0; font-size: 1.1875rem; line-height: 1.25; font-weight: 680; font-stretch: 104%; letter-spacing: -0.008em; overflow-wrap: anywhere; }
  .nome em { display: block; margin-top: 4px; font-style: normal; font-size: 0.90625rem; font-weight: 500; font-stretch: 100%; letter-spacing: 0; color: var(--grafite); }
  .macinho { position: relative; flex: none; width: 50px; height: 66px; }
  .macinho i { position: absolute; inset: 2px; display: grid; place-items: center; padding-right: 7px; border: 2px solid var(--papel); border-radius: 9px; background: linear-gradient(var(--dobra), var(--dobra)) 100% 0 / 7px 100% no-repeat, var(--frente); color: var(--frente-texto); font-size: 1.0625rem; font-style: normal; font-weight: 740; font-stretch: 100%; letter-spacing: -0.03em; }
  .macinho i:first-child { background: var(--lombada); }
  /* nada para hoje: a peça vazada */
  .vazio-hoje i { border-color: var(--campo); background: var(--papel); }
  .vazio-hoje i:first-child { display: none; }
  @media (hover: hover) { .baralho:hover { background: var(--ritmo-suave); } }
  .pe { display: grid; }
  .pe .v-contorno { margin-bottom: 8px; }
  .carregando { height: 40vh; }
  .intro-folha + .v-grande { margin-bottom: 8px; }
  .intro-folha { margin: 0 0 16px; color: var(--grafite); font-size: 1rem; }

  /* a busca: o campo preso no alto, a barra de ações embaixo */
  .busca-tela { max-width: var(--coluna); min-height: 100dvh; margin: 0 auto; display: flex; flex-direction: column; }
  .topo-busca { position: sticky; top: 0; z-index: 4; display: flex; align-items: center; gap: 4px; padding: calc(10px + env(safe-area-inset-top)) 22px 8px 12px; background: var(--papel); }
  .volta { flex: none; width: 44px; height: 48px; display: grid; place-items: center; border: 0; background: none; color: var(--grafite); cursor: pointer; }
  .topo-busca .v-busca { flex: 1; min-width: 0; min-height: 48px; }
  .topo-busca .v-busca::-webkit-search-cancel-button { display: none; }
  .achados { flex: 1; padding: 6px 22px 32px; }
  .contagem { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 0 12px; min-height: 44px; margin: 0 0 2px; font-size: 0.9375rem; color: var(--grafite); }
  .elos { display: flex; gap: 18px; }
  .ordem { display: flex; flex-wrap: wrap; align-items: center; gap: 0 10px; margin: 0 0 6px; font-size: 0.9375rem; color: var(--grafite); }
  .ordem select { min-width: 0; min-height: 44px; padding: 0 8px; border: 1.5px solid var(--campo); border-radius: 11px; background: var(--superficie); color: var(--tinta); font: inherit; font-weight: 620; }
  .lista { list-style: none; margin: 0 0 12px; padding: 0; }
  .lista li { display: flex; align-items: center; gap: 10px; border-bottom: 1px solid var(--linha); }
  .achado { flex: 1; min-width: 0; min-height: 72px; padding: 11px 0; display: flex; align-items: center; gap: 16px; border: 0; background: none; color: var(--tinta); font-size: 1rem; text-align: left; cursor: pointer; }
  .dentro { flex: 1; min-width: 0; }
  .achado b, .achado em { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .achado b { font-weight: 640; }
  .achado em { flex: 1; min-width: 0; font-style: normal; font-size: 0.9375rem; }
  .baixo { display: flex; align-items: baseline; gap: 14px; margin-top: 2px; }
  .achado .baixo small { flex: none; margin: 0; }
  .achado small { display: block; margin-top: 3px; font-size: 0.875rem; line-height: 1.4; color: var(--grafite); }
  mark { background: none; color: inherit; text-decoration: underline; text-decoration-color: var(--ritmo); text-decoration-thickness: 2.5px; text-underline-offset: 4px; }
  @media (hover: hover) { .achado:hover { background: var(--ritmo-suave); } }
  .bandeira { display: inline-block; width: 9px; height: 12px; margin-right: 7px; border-radius: 2.5px; vertical-align: -1px; }
  small .bandeira { margin: 0 0 0 7px; }
  .lote { position: sticky; bottom: 0; z-index: 4; display: grid; grid-template-columns: repeat(4, 1fr); gap: 4px; padding: 10px 14px calc(12px + env(safe-area-inset-bottom)); border-top: 1px solid var(--linha); background: var(--papel); }
  .lote button { min-width: 0; letter-spacing: -0.01em; min-height: 56px; padding: 0; display: grid; justify-items: center; align-content: center; gap: 4px; border: 0; background: none; color: var(--tinta); font-size: min(0.875rem, 4.375vw); font-weight: 620; cursor: pointer; }
  .lote button:disabled { color: var(--nevoa); cursor: default; }
  .lote :global(.icone) { color: var(--ritmo); }
  .lote button:disabled :global(.icone) { color: inherit; }
  @media (max-width: 21.9em) { .lote { padding-inline: 6px; gap: 0; } .lote button { font-size: min(0.8125rem, 4.06vw); } }
  .vazio { padding: 26px 0; }
  .vazio strong { display: block; margin-bottom: 8px; font-size: 1.375rem; line-height: 1.2; font-weight: 740; font-stretch: 108%; overflow-wrap: anywhere; }
  .vazio p { margin: 0 0 20px; color: var(--grafite); }
  .primeiro { position: relative; overflow: hidden; max-width: 45rem; padding: 34px 48px 26px 24px; border: 1.75px solid var(--campo); border-radius: 22px; }
  .primeiro::after { content: ""; position: absolute; top: -4px; bottom: -4px; right: 17px; width: 1.75px; background: var(--campo); transform: rotate(-2deg); }
  .primeiro strong { font-size: min(1.875rem, 9.4vw); line-height: 1.08; font-weight: 740; font-stretch: 112%; letter-spacing: -0.02em; text-wrap: balance; }
  .primeiro p { margin-bottom: 28px; font-size: 1.0625rem; }
  .primeiro .v-grande { width: 100%; }
  .primeiro .v-quieto { width: 100%; margin-top: 6px; }
  code { padding: 2px 6px; border-radius: 6px; background: var(--superficie-2); color: var(--tinta); font: inherit; font-size: 0.94em; font-weight: 600; }
  .exemplos { list-style: none; margin: 4px 0 0; padding: 0; }
  .exemplos button { width: 100%; min-height: 52px; display: flex; align-items: center; gap: 14px; border: 0; border-bottom: 1px solid var(--linha); background: none; color: var(--grafite); font-size: 0.9375rem; text-align: left; cursor: pointer; }
  .par { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
  .par .v-contorno { min-height: 62px; }

  /* a mesa do computador: a tabela rola por dentro; ao lado, o cartão escolhido */
  .mesa { display: flex; flex-direction: column; max-width: 2200px; padding: 40px var(--margem) 0; }
  .mesa.dentro { padding-top: 20px; }
  .mesa .abas-materia { flex: none; margin: -10px 0 18px; }
  .mesa h1 { margin: 0 0 20px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: min(2.375rem, 11.88vw); line-height: 1.1; font-weight: 740; font-stretch: 112%; letter-spacing: -0.024em; }
  .barra { flex: none; display: flex; align-items: center; gap: 12px; margin-bottom: 14px; }
  .barra .v-busca { flex: 1 1 auto; max-width: 460px; height: 44px; min-height: 44px; margin: 0; padding-block: 0; }
  .barra .v-busca::-webkit-search-cancel-button { display: none; }
  .quantos { flex: 1; min-width: max-content; color: var(--grafite); font-size: 0.9375rem; }
  .barra .v-grande { flex: none; width: auto; min-height: 44px; margin: 0; padding: 0 22px; font-size: 1rem; }
  .barra .mais-materia { width: 44px; height: 44px; border-radius: 11px; }
  .duas { flex: 1; min-height: 0; display: grid; grid-template-columns: minmax(0, 1fr) clamp(320px, 27vw, 600px); gap: clamp(28px, 2.6vw, 60px); }
  .tabela { min-height: 0; overflow-y: auto; margin-left: -12px; padding-bottom: 24px; }
  .titulos, .fila { display: grid; grid-template-columns: var(--colunas); align-items: center; gap: 18px; padding: 0 12px; }
  .titulos { position: sticky; top: 0; z-index: 2; background: var(--papel); border-bottom: 1px solid var(--linha-forte); }
  .titulos button { min-height: 36px; display: flex; align-items: center; gap: 4px; padding: 0; border: 0; background: none; color: var(--grafite); font: inherit; font-size: 0.875rem; font-weight: 600; cursor: pointer; }
  .titulos button:hover, .titulos [aria-sort="ascending"] button, .titulos [aria-sort="descending"] button { color: var(--tinta); }
  .sentido { display: grid; transform: rotate(-90deg); }
  .sentido.desce { transform: rotate(90deg); }
  .fila { min-height: 44px; border-bottom: 1px solid var(--linha); scroll-margin: 40px 0 8px; font-size: 0.9375rem; cursor: default; content-visibility: auto; contain-intrinsic-size: auto 45px; }
  .fila > * { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .fila b { font-weight: 620; }
  .fila span { color: var(--grafite); }
  .fila.fora b { color: var(--grafite); font-weight: 500; }
  .fila[aria-selected="true"] { border-color: transparent; border-radius: 8px; background: var(--superficie-2); }
  .fila[aria-selected="true"] span { color: var(--tinta); }
  .fila:focus-visible { outline: 2.5px solid var(--foco, var(--marca)); outline-offset: -2.5px; border-radius: 8px; }
  @media (hover: hover) { .fila:not([aria-selected="true"]):hover { background: var(--ritmo-suave); } }
  .sugestoes { display: grid; grid-template-columns: repeat(auto-fit, minmax(300px, 460px)); gap: 8px 56px; align-items: start; }
  .mesa .vazio .v-grande { width: auto; padding: 0 26px; }
  .mesa .primeiro { min-height: 300px; padding: 44px 72px 36px 44px; }
  .mesa .primeiro strong { max-width: 14ch; font-size: min(2.5rem, 12.5vw); }
  .mesa .primeiro .v-grande { display: inline-flex; }
  .mesa .primeiro .v-quieto { display: inline-flex; width: auto; margin: 0 0 0 10px; }
  .barra.nada :is(.v-busca, .quantos) { display: none; }
  .barra.nada { justify-content: flex-end; }

  @media (min-width: 68.75em) {
    /* a lista à esquerda, o que cria e traz cartões à direita */
    .baralhos { display: grid; grid-template-columns: minmax(0, 700px) 280px; gap: 0 60px; align-items: start; }
    .baralhos.raiz { max-width: 2200px; grid-template-columns: minmax(0, 1fr) 280px; }
    /* a galeria: cada matéria é um cartão com o nome grande; sem nada para hoje, vazado */
    .raiz .arvore { display: grid; grid-template-columns: repeat(auto-fill, minmax(clamp(250px, 14vw, 360px), 1fr)); gap: 20px; }
    .raiz .arvore li { border: 0; }
    .raiz .baralho { position: relative; align-self: stretch; align-items: stretch; min-height: 188px; padding: 20px 44px 18px 22px; overflow: hidden; border-radius: 16px; background: var(--frente); color: var(--frente-texto); transition: transform var(--d-toque, 90ms) var(--mola); }
    .raiz .baralho::after { content: ""; position: absolute; inset: 0 0 0 auto; width: 26px; background: var(--dobra); clip-path: polygon(48% 0, 100% 0, 100% 100%, 76% 100%); transition: transform var(--d-rapida) var(--mola); transform-origin: 100% 50%; }
    .raiz .baralho:active { transform: scale(0.985); }
    .raiz .quieta { background: none; box-shadow: inset 0 0 0 2px var(--campo); color: var(--tinta); }
    .raiz .quieta::after { background: var(--superficie-2); }
    .raiz .baralho > :is(.macinho, :global(.icone)) { display: none; }
    .raiz .nome { display: flex; flex-direction: column; font-size: 1.6875rem; line-height: 1.08; font-weight: 700; letter-spacing: -0.02em; }
    .raiz .nome em { margin-top: auto; padding-top: 20px; font-size: 0.96875rem; line-height: 1.35; color: inherit; }
    .raiz .quieta em { color: var(--grafite); }
    @media (hover: hover) { .raiz .baralho:hover { background: var(--frente); } .raiz .quieta:hover { background: none; } .raiz .baralho:hover::after { transform: scaleX(1.5); } }
    .baralhos > :global(*) { grid-column: 1; max-width: none; }
    .baralhos > .pe { grid-column: 2; grid-row: 2 / span 3; }
    .falsa { max-width: none; }
    .da-prova > :global(*) { max-width: 1760px; }
    .da-prova .abas-materia { margin-bottom: 34px; }
    .raiz .nome em i { color: inherit; }
    .busca-tela { max-width: none; margin: 0; }
    .topo-busca { padding: 40px var(--margem) 8px calc(var(--margem) - 10px); max-width: 920px; }
    .achados { width: 100%; max-width: 920px; padding: 14px var(--margem) 60px; }
    .lote { grid-template-columns: repeat(4, 130px); padding-left: var(--margem); }
  }
</style>
