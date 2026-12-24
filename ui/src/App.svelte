<!--
  Ritfer: casca da interface. Três áreas: Hoje, Matérias e Progresso. Uma matéria é uma língua (com trilha, textos,
  exercícios e cartões) ou outro assunto (os cartões dele). Buscar, criar e Ajustes ficam à mão em qualquer tela: no
  computador, na lateral (lib/Lateral.svelte), com as matérias; no celular, buscar e Ajustes no alto e o + na barra de
  baixo, ao alcance do polegar. O estudo é modo de foco, sem barra nenhuma.
  Sem coleção aberta, a primeira abertura oferece importar um backup do Anki ou começar do zero.
  Ctrl+K (ou "/" fora de um campo de texto) abre a paleta de ações (lib/Paleta.svelte), que começa pela busca de cartões.
-->
<script lang="ts">
  import { onMount, untrack } from "svelte";
  import Marca from "./lib/Marca.svelte";
  import Icone from "./lib/Icone.svelte";
  import Lateral from "./lib/Lateral.svelte";
  import NovaMateria from "./lib/NovaMateria.svelte";
  import type { Pronto } from "./lib/prontos/prontos";
  import { lerMaterias, materias } from "./lib/materias.svelte";
  import type { DepoisDaqui, Materia, Parte, ProximoPasso } from "./lib/materias";
  import { comVoo } from "./lib/voo";
  import { finaisDeHoje, lerProvas, provas, trazerPlanoAntigo } from "./lib/prova/provas.svelte";
  import Inicio from "./telas/Inicio.svelte";
  import Estudo from "./telas/Estudo.svelte";
  import Dados from "./telas/Dados.svelte";
  import Baralhos from "./telas/Baralhos.svelte";
  import { lingua } from "./lib/lingua/atual.svelte";
  import Ingles from "./telas/Ingles.svelte";
  import Escuta from "./telas/Escuta.svelte";
  import Relatorios from "./telas/Relatorios.svelte";
  import Oclusao from "./lib/Oclusao.svelte";
  import Importar from "./lib/Importar.svelte";
  import NovoCartao from "./lib/NovoCartao.svelte";
  import Paleta, { type Acao } from "./lib/Paleta.svelte";
  import PrimeiraAbertura from "./lib/PrimeiraAbertura.svelte";
  import { dispensarObjetivo, perguntarObjetivo } from "./lib/objetivo";
  import BoasVindas from "./telas/BoasVindas.svelte";
  import { emPwa, emTauri, motivoDoBackup, navegador, nucleo, type Alvo, type Backup, type Estado } from "./lib/nucleo";
  import { recorte } from "./lib/recorte.svelte";
  import { acompanharArmazenamento, acompanharVersaoNova, aplicarVersaoNova, persistir, prepararDadosBrutos, type FalhaArmazenamento } from "./lib/wasm";
  import { vigiarLembrete } from "./lib/habito";
  import { imersao } from "./lib/imersao.svelte";
  import { anuncio } from "./lib/anuncio.svelte";
  import Aviso from "./lib/Aviso.svelte";
  import { aviso, avisar, desfazer, eDaDigitacao, fecharAviso } from "./lib/desfazer.svelte";
  import { quantoHoje } from "./lib/hoje";
  import { camada, ligarVoltar } from "./lib/voltar";
  import Folha from "./lib/Folha.svelte";
  import Atalhos from "./lib/Atalhos.svelte";
  import { lerFragmento, limparFragmento, type TextoDeFora } from "./lib/idioma/textoDeFora";

  type Destino = "inicio" | "ler" | "baralhos" | "relatorios" | "dados" | "escuta" | "oclusao" | "ajuda";
  type Tela =
    | { nome: "carregando" }
    | { nome: "falha" }
    | { nome: "boas-vindas" }
    | { nome: "inicio"; comecar?: boolean }
    | { nome: "estudo"; meta: number; baralho: string; origem: "plano" | "baralho" | "prova"; antes?: number; tempo?: { meta: number; antes: number }; materia?: string; parte?: number; virado?: boolean; /** veio da tela da prova, e volta para ela */ volta?: "prova"; aquecer?: boolean }
    | { nome: "dados"; secao?: string; tipo?: number }
    | { nome: "ler"; ex?: string; aba?: "ler" | "cartoes"; prova?: number }
    | { nome: "escuta"; modo?: "vencidos" | "hoje" }
    | { nome: "relatorios" }
    | { nome: "ajuda" }
    | { nome: "oclusao" }
    /** sem matéria: a lista delas; `buscar`: a busca em todos os cartões */
    | { nome: "baralhos"; materia?: string; prova?: number; buscar?: boolean; consulta?: string; opcoes?: number };
  let tela = $state<Tela>({ nome: "carregando" });
  let versao = $state(0); // força recarregar a tela ao voltar a ela
  /** algo mudou por fora (um cartão criado, uma sincronização, um desfazer): a tela relê os dados
   *  no lugar, sem perder a rolagem, a busca nem a seleção */
  let mudancas = $state(0);
  const mexeu = $derived(mudancas + aviso.mudou);
  /** cartões arrastados da tabela para um assunto da lateral */
  async function soltarCartoes(alvo: Alvo, baralho: number, nome: string) {
    try {
      const { cartoes } = await navegador.mudarBaralho(alvo, baralho);
      mudancas++;
      avisar(`${cartoes.toLocaleString("pt-BR")} ${cartoes === 1 ? "cartão foi" : "cartões foram"} para ${nome}.`);
    } catch (e) { avisar(`Não deu para mover: ${e instanceof Error ? e.message : e}`, false); }
  }

  // ---- o voltar do navegador e do sistema: cada tela depois do Hoje é uma camada (lib/voltar.ts)
  type Passo = { tela: Tela; soltar: () => void };
  let anteriores: Passo[] = [];
  /** Troca de tela e guarda a de antes para o voltar. O Hoje é o começo; ir a uma tela que já estava
   *  no caminho encurta o caminho; de uma sessão de estudo não se volta para dentro dela. */
  const qual = (t: Tela) => (t.nome === "baralhos" ? `baralhos:${t.materia ?? ""}` : t.nome);
  function mostrar(nova: Tela) {
    const antes = $state.snapshot(tela) as Tela;
    const cortar = (n: number) => { for (const a of anteriores.splice(n)) a.soltar(); };
    fecharAviso();
    if (nova.nome === "inicio" || nova.nome === "boas-vindas" || nova.nome === "falha") cortar(0);
    else if (qual(nova) !== qual(antes)) {
      const ja = anteriores.findIndex((a) => qual(a.tela) === qual(nova));
      if (ja >= 0) cortar(ja);
      else if (antes.nome !== "carregando" && antes.nome !== "estudo") {
        const passo: Passo = { tela: antes, soltar: () => {} };
        passo.soltar = camada(() => voltarTela(passo));
        anteriores.push(passo);
      }
    }
    tela = nova;
  }
  function voltarTela(passo: Passo) {
    const i = anteriores.indexOf(passo);
    if (i < 0) return;
    const estudava = tela.nome === "estudo";
    for (const a of anteriores.splice(i)) a.soltar();
    fecharAviso();
    // "começar já" valeu na ida: na volta, o Hoje só aparece
    tela = passo.tela.nome === "inicio" ? { nome: "inicio" } : passo.tela;
    chegou();
    if (estudava) sincronizarDepois();
  }
  function chegou() {
    versao++;
    void atualizarEstado();
    // a área nova começa do alto, e o foco vai para o título dela (leitor de tela e teclado)
    scrollTo(0, 0);
    focarTitulo(versao, document.activeElement, performance.now() + 1500);
  }
  /** O título pode vir um instante depois da tela (o Hoje espera as leituras dele). O foco o espera, a não ser que a
   *  pessoa já tenha ido para outro lugar. */
  function focarTitulo(minha: number, foco: Element | null, ate: number) {
    requestAnimationFrame(() => {
      const h = document.querySelector<HTMLElement>("main h1");
      if (h) h.focus({ preventScroll: true });
      else if (minha === versao && performance.now() < ate && (document.activeElement === foco || document.activeElement === document.body)) focarTitulo(minha, foco, ate);
    });
  }
  let estado = $state<Estado | null>(null);
  // no PWA: leitura inicial que falhou, coleção que não abriu ou gravação que não deu certo
  let falhaDados = $state<FalhaArmazenamento | null>(null);
  acompanharArmazenamento((f) => (falhaDados = f));
  let tentandoSalvar = $state(false);
  async function tentarSalvar() {
    tentandoSalvar = true;
    await persistir();
    tentandoSalvar = false;
  }

  // a tela de falha não é beco sem saída: com a coleção sem abrir, restaurar um backup (a que não
  // abre fica guardada de lado pelo núcleo); em qualquer falha, levar os arquivos do aparelho
  // num .zip, lidos direto do IndexedDB
  let backupsFalha = $state<Backup[] | null>(null);
  let confirmarBackup = $state<string | null>(null);
  let restaurando = $state(false);
  let erroFalha = $state("");
  // com segundos: vários backups do mesmo minuto (antes de restaurar, antes da completa) se distinguem
  const quando = new Intl.DateTimeFormat("pt-BR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", second: "2-digit" });
  const mb = (b: number) => `${(b / 2 ** 20).toFixed(1).replace(".", ",")} MB`;
  const mensagem = (e: unknown) => (e instanceof Error ? e.message : String(e));
  async function verBackups() {
    erroFalha = "";
    try {
      // a lista já vem do mais novo para o mais antigo, com o desempate do mesmo segundo
      backupsFalha = await nucleo.backups();
    } catch (e) {
      erroFalha = `Não deu para ler os backups: ${mensagem(e)}`;
    }
  }
  async function restaurarDaFalha(b: Backup) {
    restaurando = true;
    erroFalha = "";
    try {
      await nucleo.backupRestaurar(b.nome);
      // wasm.ts libera a gravação quando a restauração dá certo: grava antes de recarregar
      if (!(await persistir())) throw new Error("o aparelho não gravou a coleção restaurada. Libere espaço e tente de novo");
      location.reload();
    } catch (e) {
      erroFalha = `Não deu para restaurar: ${mensagem(e)}`;
      restaurando = false;
      confirmarBackup = null;
    }
  }
  let brutos = $state<File | null>(null);
  let preparandoBrutos = $state(false);
  async function prepararBrutos() {
    preparandoBrutos = true;
    erroFalha = "";
    try { brutos = await prepararDadosBrutos(); }
    catch (e) { erroFalha = `Não deu para ler os dados: ${mensagem(e)}`; }
    finally { preparandoBrutos = false; }
  }
  /** O iPhone só abre a folha de compartilhar (Salvar em Arquivos, AirDrop) dentro do toque: por
   *  isso o arquivo é preparado antes, num toque, e entregue aqui, noutro. No computador, baixa. */
  function entregarBrutos(arquivo: File) {
    const baixar = () => {
      const url = URL.createObjectURL(arquivo);
      const a = document.createElement("a");
      a.href = url; a.download = arquivo.name;
      document.body.append(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    };
    if (matchMedia("(pointer: coarse)").matches && navigator.canShare?.({ files: [arquivo] })) {
      navigator.share({ files: [arquivo] }).catch((e) => { if (!(e instanceof DOMException && e.name === "AbortError")) baixar(); });
    } else baixar();
  }

  // versão nova do app baixada: "Atualizar" troca na hora; no Hoje, sair do app também troca
  // (ao voltar, já é a nova). Nunca no meio do estudo.
  let versaoNova = $state(false);
  if (emPwa) acompanharVersaoNova((n) => (versaoNova = n));
  $effect(() => {
    const aoEsconder = () => {
      if (document.visibilityState === "hidden" && versaoNova && tela.nome === "inicio" && !sincronizando) void aplicarVersaoNova();
    };
    document.addEventListener("visibilitychange", aoEsconder);
    return () => document.removeEventListener("visibilitychange", aoEsconder);
  });
  let online = $state(navigator.onLine);
  let novoAberto = $state(false);
  /** a criação abre na aba de colar um texto ou abrir um arquivo */
  let novoVarios = $state(false);
  // um arquivo escolhido pela busca ou solto em qualquer tela: o baralho do Anki vai ao importador, o resto vira cartões
  let arquivoParaCriar = $state<File | null>(null), arquivoDoAnki = $state<File | null>(null), sobreAJanela = $state(false);
  let seletorDeArquivo = $state<HTMLInputElement>();
  function abrirArquivo(f: File | undefined) {
    if (!f) return;
    if (/\.apkg$/i.test(f.name)) arquivoDoAnki = f; else { arquivoParaCriar = f; novoAberto = true; }
  }
  const aceitaArquivo = () => comNavegacao && !document.querySelector("dialog[open]");
  let saiu: ReturnType<typeof setTimeout> | undefined;
  /** sem isto, soltar um arquivo na janela tirava a pessoa do app para o navegador abrir o arquivo */
  function arrastouArquivo(e: DragEvent) {
    if (e.defaultPrevented || !e.dataTransfer?.types.includes("Files")) return;
    e.preventDefault();
    const pode = aceitaArquivo(); e.dataTransfer.dropEffect = pode ? "copy" : "none"; sobreAJanela = pode;
    clearTimeout(saiu); saiu = setTimeout(() => (sobreAJanela = false), 250);
  }
  function soltouArquivo(e: DragEvent) {
    clearTimeout(saiu); sobreAJanela = false;
    if (e.defaultPrevented || !e.dataTransfer?.types.includes("Files")) return;
    e.preventDefault(); if (aceitaArquivo()) abrirArquivo(e.dataTransfer.files[0]);
  }
  /** a pergunta do objetivo, uma vez só (respondida ou dispensada) */
  let hojeNaTela = $state(false);
  let objetivoAberto = $state(perguntarObjetivo() && !(import.meta.env.DEV && location.hash === "#sem-guia"));
  let paletaAberta = $state(false);
  let teclasAbertas = $state(false);
  /** o que chegou com o backup do Anki */
  let recibo = $state<[number, string][] | null>(null);
  async function lerRecibo(): Promise<[number, string][]> {
    const [r, h] = await Promise.all([nucleo.resumo(), nucleo.historico(3650)]);
    return [[r.cartoes, "Cartões"], [h.dias.reduce((s, d) => s + d.revisoes, 0), "Revisões"], [h.dias.filter((d) => d.revisoes > 0).length, "Dias de estudo"]];
  }
  const ACOES_PALETA: Acao[] = $derived([
    { id: "estudar", rotulo: "Estudar agora", grupo: "Hoje", fazer: () => estudarAgora() },
    { id: "novo", rotulo: "Novo cartão", grupo: "Cartões", fazer: () => (novoAberto = true) },
    { id: "importar", rotulo: "Importar um arquivo", grupo: "Cartões", chaves: "anki apkg planilha csv texto pdf foto abrir trazer baralho", fazer: () => seletorDeArquivo?.click() },
    { id: "escuta", rotulo: "Ouvir as revisões em voz alta", grupo: "Hoje", fazer: () => irPara("escuta") },
    { id: "hoje", rotulo: "Hoje", grupo: "Ir para", fazer: () => irPara("inicio") },
    ...materias.lista.map((m) => ({ id: `materia:${m.id}`, rotulo: m.lingua ? `${m.nome}: trilha, ler, praticar e cartões` : m.nome, grupo: "Matérias", fazer: () => abrirMateria(m) })),
    { id: "baralhos", rotulo: "Matérias e baralhos", grupo: "Ir para", fazer: () => irPara("baralhos") },
    { id: "nova-materia", rotulo: "Nova matéria ou nova língua", grupo: "Matérias", fazer: () => (materiaNova = true) },
    { id: "oclusao", rotulo: "Imagem com partes escondidas", grupo: "Cartões", chaves: "oclusão cartão de imagem", fazer: () => irPara("oclusao") },
    { id: "relatorios", rotulo: "Progresso: quanto você lembra, próximos dias e números", grupo: "Ir para", fazer: () => irPara("relatorios") },
    { id: "ajustes", rotulo: "Ajustes: sincronizar, backups, hábito, sons, movimento, privacidade", grupo: "Ir para", fazer: () => irPara("dados") },
    { id: "ajuda", rotulo: "Ajuda: dúvidas comuns e atalhos", grupo: "Ajuda", fazer: () => irPara("ajuda") },
  ]);
  // sincronização sozinha: ao abrir, quando a rede volta, ao sair do estudo e ao voltar ao app
  // depois de um tempo fora. Só a normal: a completa sempre espera a decisão em Ajustes.
  // Enquanto sincroniza, o núcleo não atende mais nada (o Anki prende a coleção durante a
  // conversa com o servidor); por isso ela sai alguns segundos depois, quando a tela já
  // carregou, e nunca ao esconder o app: no iPhone a página congela no meio, a conexão
  // morre, e na volta tudo esperava por ela.
  let sincronizando = $state(false);
  let agendada: ReturnType<typeof setTimeout> | undefined;
  function sincronizarDepois(ms = 4000) {
    clearTimeout(agendada);
    agendada = setTimeout(() => void sincronizarSozinho(), ms);
  }
  let avisoSync = $state("");
  async function sincronizarSozinho() {
    if (!estado?.servidor || !navigator.onLine || sincronizando || tela.nome === "estudo" || tela.nome === "falha" || falhaDados?.tipo === "parado") return;
    sincronizando = true;
    try {
      const r = await nucleo.sincronizar();
      // um lado vazio não tem o que perder: servidor vazio recebe este aparelho; aparelho vazio
      // recebe o servidor. O núcleo guarda um backup antes. Só os dois lados com dados pedem decisão.
      if (r.resultado === "pede_enviar_tudo" || r.resultado === "pede_receber_tudo") {
        await nucleo.sincronizarCompleta(r.resultado === "pede_enviar_tudo" ? "enviar" : "receber");
        avisoSync = "";
        mudancas++;
        return;
      }
      avisoSync = r.resultado === "feita" ? "" : "Os dois lados mudaram e um precisa substituir o outro. Toque para escolher qual fica.";
      if (r.resultado === "feita" && (r.subiram || r.desceram)) mudancas++;
    } catch { /* sem rede de verdade ou servidor fora: tenta de novo na próxima ocasião */ }
    finally { sincronizando = false; }
  }
  let sincronizouAoAbrir = false;
  $effect(() => {
    if (estado?.servidor && !sincronizouAoAbrir) { sincronizouAoAbrir = true; sincronizarDepois(); }
  });
  $effect(() => {
    let escondidoEm = 0;
    const mudou = () => {
      if (document.visibilityState === "hidden") { escondidoEm = Date.now(); clearTimeout(agendada); }
      else if (escondidoEm && Date.now() - escondidoEm > 5 * 60_000) sincronizarDepois();
    };
    document.addEventListener("visibilitychange", mudou);
    return () => document.removeEventListener("visibilitychange", mudou);
  });
  $effect(() => {
    const ligar = () => { online = true; sincronizarDepois(); };
    const desligar = () => (online = false);
    addEventListener("online", ligar);
    addEventListener("offline", desligar);
    return () => { removeEventListener("online", ligar); removeEventListener("offline", desligar); };
  });

  const AREAS = [{ id: "inicio", rotulo: "Hoje" }, { id: "baralhos", rotulo: "Matérias" }, { id: "relatorios", rotulo: "Progresso" }] as const;
  /** a seção à vista nos Ajustes: a Ajuda é uma delas e tem o próprio lugar na lateral */
  let secaoAjustes = $state<string | null>(null);
  /** a área acesa em cada tela (a escuta é do Hoje; a língua e o cartão com imagem, das Matérias) */
  const area = $derived(
    tela.nome === "escuta" ? "inicio" : tela.nome === "oclusao" || tela.nome === "ler" ? "baralhos"
      : tela.nome === "dados" || tela.nome === "ajuda" ? (secaoAjustes === "ajuda" ? "ajuda" : "dados") : ["inicio", "baralhos", "relatorios"].includes(tela.nome) ? tela.nome : null,
  );
  const materiaAberta = $derived(tela.nome === "ler" ? lingua.id : tela.nome === "baralhos" ? tela.materia ?? null : null);
  /** a folha "Nova matéria"; com uma pronta, já na prévia dela */
  let materiaNova = $state.raw<boolean | Pronto>(false);
  // a barra de baixo volta à matéria em que a pessoa estava, como as abas do iPhone; outro toque mostra a lista
  const ULTIMA = "ritfer:ultima-materia";
  const guardarUltima = (id: string) => { try { localStorage.setItem(ULTIMA, id); } catch { /* vale só agora */ } };
  function abrirMateria(m: Pick<Materia, "id" | "lingua">, extra: Record<string, unknown> = {}) {
    guardarUltima(m.id);
    if (!m.lingua) { irPara("baralhos", { materia: m.id, ...extra }); return; }
    if (m.lingua !== lingua.id || !lingua.escolhida) lingua.trocar(m.lingua);
    irPara("ler", extra);
  }
  function tocarArea(id: (typeof AREAS)[number]["id"]) {
    if (id !== "baralhos") { irPara(id); return; }
    let ultima: string | null = null;
    try { ultima = localStorage.getItem(ULTIMA); } catch { /* a lista */ }
    const m = area === "baralhos" ? null : materias.achar(ultima) ?? (materias.lista.length === 1 ? materias.lista[0] : null);
    if (m) abrirMateria(m); else { guardarUltima(""); irPara("baralhos"); }
  }
  $effect(() => { if (tela.nome === "baralhos" && tela.materia && materias.pronto && !materias.achar(tela.materia)) untrack(() => irPara("baralhos")); });
  // a lateral e a lista seguem o que muda por fora; o Hoje lê junto com a conta do dia
  $effect(() => { void mexeu; void versao; if (estado?.aberta && tela.nome !== "inicio" && tela.nome !== "estudo") void Promise.all([lerMaterias(), lerProvas()]).catch(() => {}); });
  // o antigo "Plano por data" vira a prova da matéria, uma vez
  let trouxe = false;
  $effect(() => { if (!trouxe && estado?.aberta && materias.pronto && provas.pronto) { trouxe = true; void trazerPlanoAntigo().catch(() => {}); } });
  const comNavegacao = $derived(tela.nome !== "estudo" && tela.nome !== "boas-vindas" && tela.nome !== "carregando" && tela.nome !== "falha");
  // enquanto o núcleo abre, as barras já aparecem: a tela não fica vazia e nada pula de lugar quando
  // o Hoje chega. Um toque nelas antes disso vale assim que der (`cedo`)
  let cedo: (() => void) | null = null;
  const comBarras = $derived(comNavegacao || tela.nome === "carregando");

  async function atualizarEstado() {
    estado = await nucleo.estado().catch(() => null);
    return estado;
  }

  onMount(async () => {
    ligarVoltar();
    const e = await atualizarEstado();
    // os dados do aparelho não vieram (ou a coleção não abriu): nada de boas-vindas, que
    // criariam uma coleção vazia por cima do que está guardado
    if (falhaDados && falhaDados.tipo !== "gravacao") { tela = { nome: "falha" }; return; }
    // só no desenvolvimento: ver a primeira abertura com uma coleção aberta (capturas de tela)
    const forcar = import.meta.env.DEV && location.hash === "#boas-vindas";
    tela = forcar || (e && !e.aberta) ? { nome: "boas-vindas" } : { nome: "inicio" };
    if (tela.nome === "inicio") cedo?.();
    cedo = null;
    // o lembrete do app no Windows (Ajustes, Hábito e metas): confere a cada minuto
    if (e?.aberta) vigiarLembrete();
    // no celular, o campo em que se vai digitar sobe para o meio da área visível quando o
    // teclado abre (o visualViewport encolhe), para o teclado não cobrir o campo nem o botão
    if (matchMedia("(pointer: coarse)").matches) {
      addEventListener("focusin", (ev) => {
        const alvo = ev.target as HTMLElement | null;
        if (!alvo?.matches?.("input:not([type=checkbox]):not([type=radio]):not([type=range]), textarea, [contenteditable]")) return;
        const centralizar = () => alvo.scrollIntoView({ block: "center", behavior: "smooth" });
        const vv = window.visualViewport;
        if (vv) {
          const uma = () => { vv.removeEventListener("resize", uma); centralizar(); };
          vv.addEventListener("resize", uma);
          setTimeout(() => { vv.removeEventListener("resize", uma); }, 900);
        }
        setTimeout(centralizar, 350);
      });
    }
    // no app de computador, um link para fora (target=_blank) abre no navegador do sistema
    if (emTauri) {
      addEventListener("click", (ev) => {
        const a = (ev.target as HTMLElement | null)?.closest?.("a[target=_blank]") as HTMLAnchorElement | null;
        if (!a || !a.href.startsWith("https://")) return;
        ev.preventDefault();
        void import("@tauri-apps/api/core").then(({ invoke }) => invoke("abrir_link", { url: a.href })).catch(() => {});
      });
    }
    // PWA: pede ao navegador que não apague os dados deste aparelho por falta de espaço
    // (o Safari do iPhone apaga o armazenamento de sites não instalados após 7 dias sem uso)
    if (e?.aberta) void navigator.storage?.persist?.().catch(() => false);
  });

  // tempo: o plano por tempo (a cota é o tempo estudado hoje, em ms)
  function estudar(meta: number, baralho: string, origem: "plano" | "baralho", antes = 0, tempo?: { meta: number; antes: number }, mais: { materia?: string; parte?: number; virado?: boolean; volta?: "prova" } = {}) {
    aoEstudo({ nome: "estudo", meta, baralho, origem, antes, tempo, ...mais });
  }
  /** Do Hoje e da primeira abertura, o cartão que já está na mesa voa até o lugar dele no estudo (lib/voo.ts). */
  function aoEstudo(nova: Tela) {
    const ir = () => { mostrar(nova); versao++; };
    if ((tela.nome === "inicio" || tela.nome === "boas-vindas") && document.querySelector(".cartao-que-voa")) comVoo(ir, () => !!document.querySelector(".estudo .cartao")); else ir();
  }
  /** Um baralho, dentro da matéria dele. */
  function estudarParte(m: Materia, p: Parte, virado = false) {
    void nucleo.escolherBaralho(p.id).then(() => aoEstudo({ nome: "estudo", meta: p.n, baralho: m.nome, origem: "baralho", materia: m.id, parte: p.id, virado }))
      .catch((e) => avisar(`${m.nome} não abriu: ${mensagem(e)}`, false));
  }
  /** A parte de hoje da revisão final (lib/prova): um baralho que só existe durante a sessão e não muda data nenhuma. */
  async function reverFinal(r: { materia: string; baralho: number; desde: number; cota: number; aquecer?: boolean }, volta?: "prova") {
    try {
      const x = await nucleo.provaMontar(r.baralho, r.desde, r.cota);
      if (!x.cartoes) { avisar("Tudo já passou na revisão final.", false); mudancas++; return; }
      aoEstudo({ nome: "estudo", meta: x.cartoes, baralho: r.aquecer ? "Aquecimento" : "Revisão final", origem: "prova", materia: r.materia, parte: r.baralho, volta, aquecer: r.aquecer });
    } catch (e) { avisar(`A revisão final não abriu: ${mensagem(e)}`, false); }
  }
  function sairDoEstudo() {
    const t = tela.nome === "estudo" ? tela : null, m = t?.volta === "prova" ? materias.achar(t.materia) : null;
    if (t?.origem === "prova") void nucleo.provaGuardar().catch(() => {});
    if (m) abrirMateria(m, m.lingua ? { aba: "cartoes", prova: t!.parte } : { prova: t!.parte }); else irPara("inicio");
    sincronizarDepois();
  }
  function irPara(nome: Destino, extra: Record<string, unknown> = {}) {
    if (tela.nome === "carregando") { cedo = () => irPara(nome, extra); return; }
    mostrar({ nome, ...extra } as Tela);
    chegou();
  }
  /** Ajustes já numa seção (a sincronização abre a Conta) */
  function abrirAjustes(secao?: string, tipo?: number) {
    irPara("dados", secao ? { secao, tipo } : {});
  }
  /** a busca de cartões já com uma consulta (um clique numa barra dos gráficos do Anki) */
  function buscarCartoes(consulta: string) {
    irPara("baralhos", { buscar: true, consulta });
  }
  /** "Estudar agora", de qualquer área: abre o Hoje e começa a sessão do plano */
  function estudarAgora() {
    mostrar({ nome: "inicio", comecar: true });
    versao++;
  }
  /** No fim de um baralho, o que vem depois: outro da mesma matéria, que segue direto, ou a matéria seguinte, na
   *  ordem da lista e a partir da que acabou, com a pausa antes. */
  async function proximoPasso(): Promise<DepoisDaqui> {
    const h = await quantoHoje(), l = await lerMaterias(h.baralhos), id = tela.nome === "estudo" ? tela.materia : undefined;
    const nada = { passo: null as ProximoPasso | null, maisTarde: h.conta.maisTarde, feitasHoje: h.feitasHoje, msHoje: h.dias.find((d) => d.dias_atras === 0)?.ms ?? 0 };
    // a sessão aberta na tela da prova acaba nela; a revisão final de cada prova entra logo depois dos cartões da matéria
    if (h.conta.plano || (tela.nome === "estudo" && tela.volta)) return nada;
    const i = l.findIndex((m) => m.id === id), daVez = l[i]?.partes.find((p) => p.n > 0);
    if (daVez) return { ...nada, passo: { mesma: true, nome: l[i].nome, faltam: daVez.n, outras: [], ir: () => estudarParte(l[i], daVez) } };
    const finais = (await finaisDeHoje().catch(() => [])).map((f) => ({ id: `prova-${f.baralho}`, nome: `Revisão final, ${f.materia.nome}`, n: f.resta, dela: f.materia.id === id, ir: () => void reverFinal({ materia: f.materia.id, baralho: f.baralho, desde: f.desde, cota: f.resta }) }));
    const outras = [...finais.filter((f) => f.dela), ...[...l.slice(i + 1), ...l.slice(0, i + 1)].flatMap((m) => { const p = m.partes.find((x) => x.n > 0); return p ? [{ id: m.id, nome: m.nome, n: m.n, ir: () => estudarParte(m, p) }] : []; }), ...finais.filter((f) => !f.dela)];
    const m = outras[0];
    return m ? { ...nada, passo: { mesma: false, nome: m.nome, faltam: m.n, outras: outras.map(({ id, nome, n }) => ({ id, nome, n })), ir: m.ir } } : nada;
  }
  /** As teclas de qualquer tela com a barra, iguais às do Anki. A tela que usa uma delas para outra
   *  coisa trata antes e chama preventDefault; num exercício ou no leitor (imersão), as letras são dele. */
  /** Esc volta um nível, como o botão Voltar da página. O que está aberto dentro dela (`data-esc`) fecha antes; e,
   *  com o cursor num campo, a primeira vez só o tira dali */
  function voltarComEsc(e: KeyboardEvent) {
    if (e.repeat || e.isComposing) return;
    const volta = ["[data-esc]", ".v-voltar, .v-ex > .cab > .volta"].flatMap((s) => [...document.querySelectorAll<HTMLElement>(s)]).find((b) => b.offsetParent);
    if (!volta) return;
    e.preventDefault();
    const campo = (e.target as HTMLElement | null)?.closest?.<HTMLElement>("input:not([type=range], [type=checkbox], [type=radio]), textarea, select, [contenteditable]");
    if (campo) campo.blur(); else volta.click();
  }
  function tecla(e: KeyboardEvent) {
    if (e.defaultPrevented || document.querySelector("dialog[open]")) return;
    if (e.key === "Escape") return voltarComEsc(e);
    if (!comNavegacao) return;
    const k = e.key.toLowerCase();
    // Alt+1..3 trocam de área e Alt+4 abre os Ajustes; Alt+N, o Novo cartão
    if (e.altKey && !e.ctrlKey && !e.metaKey) {
      const n = Number(e.key);
      if (n >= 1 && n <= 4) { e.preventDefault(); if (n === 4) irPara("dados"); else tocarArea(AREAS[n - 1].id); }
      else if (k === "n") { e.preventDefault(); novoAberto = true; }
      return;
    }
    const digitando = !!(e.target as HTMLElement | null)?.closest?.("input, textarea, select, [contenteditable]");
    if (e.ctrlKey || e.metaKey) {
      if (e.shiftKey || e.altKey) return;
      if (k === "k") { e.preventDefault(); paletaAberta = true; }
      else if (k === "f" && tela.nome !== "ler" && tela.nome !== "ajuda") { e.preventDefault(); irPara("baralhos", { buscar: true }); }
      else if (k === "z" && !eDaDigitacao(e.target)) { e.preventDefault(); void desfazer(); }
      return;
    }
    if (digitando || e.repeat) return;
    if (e.key === "/") { e.preventDefault(); paletaAberta = true; return; }
    if (e.key === "?") { e.preventDefault(); teclasAbertas = true; return; }
    if ((imersao.ativa && tela.nome !== "baralhos") || e.shiftKey) return;
    const acao = ({ a: () => (novoAberto = true), n: () => (novoAberto = true), b: () => irPara("baralhos", { buscar: true }), d: () => irPara("baralhos"),
      s: () => estudarAgora(), t: () => irPara("relatorios") } as Record<string, () => void>)[k];
    if (acao) { e.preventDefault(); acao(); }
  }

  // ---- pacote L: texto que chega de fora (Atalho do iOS ou link) com #ler=<texto>
  // O fragmento é lido aqui, antes de tudo, e sai da barra de endereço na hora. O texto espera a
  // tela Hoje (o app abriu, a coleção carregou, ou o estudo terminou) e então abre no leitor: não
  // interrompe o estudo nem a tela de falha. Com o app já aberto, o hashchange traz o texto novo.
  let lerDeFora = $state<(TextoDeFora & { n: number }) | null>(null);
  let lerPendente: TextoDeFora | null = null;
  /** a entrada do histórico já era nossa (tem a altura do voltar.ts): não é um endereço novo */
  let peloHistorico = false;
  function receberFragmento() {
    // o endereço de uma seção dos Ajustes (#ajustes/aparencia, #ajustes/tipos/123), numa aba nova ou colado com o app aberto
    const ajuste = /^#ajustes\/([a-z]+)(?:\/(\d+))?$/.exec(location.hash);
    if (ajuste) {
      // andar no histórico passa por endereços antigos: quem manda ali é o voltar.ts, e o endereço segue a tela
      if (peloHistorico) { if (tela.nome !== "dados" && tela.nome !== "ajuda") history.replaceState(history.state, "", location.pathname + location.search); }
      else if (tela.nome === "carregando" || comNavegacao) abrirAjustes(ajuste[1], ajuste[2] ? +ajuste[2] : undefined);
      return;
    }
    const r = lerFragmento(location.hash);
    if (!r) return;
    limparFragmento();
    lerPendente = r;
    if (tela.nome === "inicio" || tela.nome === "ler" || tela.nome === "baralhos" || tela.nome === "relatorios" || tela.nome === "dados" || tela.nome === "ajuda") entregarLer();
  }
  function entregarLer() {
    if (!lerPendente) return;
    lerDeFora = { ...lerPendente, n: (lerDeFora?.n ?? 0) + 1 };
    lerPendente = null;
    irPara("ler");
  }
  receberFragmento();
  $effect(() => {
    if (tela.nome === "inicio" && lerPendente) entregarLer();
  });
  $effect(() => {
    const pop = (e: PopStateEvent) => { peloHistorico = typeof e.state?.ritfer === "number"; setTimeout(() => (peloHistorico = false), 60); };
    addEventListener("popstate", pop);
    addEventListener("hashchange", receberFragmento);
    return () => { removeEventListener("popstate", pop); removeEventListener("hashchange", receberFragmento); };
  });
  // ---- fim do bloco do pacote L
  // de dentro de um exercício (a chave da IA que falta), direto na seção dos Ajustes
  $effect(() => {
    const abrir = (e: Event) => { e.preventDefault(); abrirAjustes((e as CustomEvent<{ secao?: string }>).detail?.secao); };
    addEventListener("ritfer:ajustes", abrir);
    return () => removeEventListener("ritfer:ajustes", abrir);
  });

  async function colecaoMudou() {
    await atualizarEstado();
    irPara("inicio");
  }

</script>

<svelte:window onkeydown={tecla} ondragover={arrastouArquivo} ondrop={soltouArquivo} />
<input bind:this={seletorDeArquivo} type="file" hidden accept=".apkg,.colpkg,.csv,.tsv,.txt,.md,.pdf,image/*" onchange={(e) => { const f = e.currentTarget.files?.[0]; e.currentTarget.value = ""; abrirArquivo(f); }} />
{#if sobreAJanela}<div class="soltar" aria-hidden="true"><p>Solte para criar cartões</p></div>{/if}

<div class="app" class:com-navegacao={comBarras} class:foco={tela.nome === "estudo"} class:imersivo={imersao.ativa}>
  {#if comBarras}
    <Lateral {area} materia={materiaAberta} inerte={!comBarras} onir={irPara} onmateria={abrirMateria} onnovamateria={() => (materiaNova = true)}
      onassunto={(m, id) => { recorte.escolher(id); if (!m.lingua) return; const aba = document.querySelector<HTMLElement>("#aba-ingles-cartoes"); if (aba) aba.click(); else irPara("ler", { aba: "cartoes" }); }} onsoltar={soltarCartoes}
      onbuscar={() => (paletaAberta = true)} onnovo={() => (novoAberto = true)} />
    <header class="topo" inert={!comBarras}>
      {#if materiaAberta !== null}
        <button class="de-volta" onclick={() => { guardarUltima(""); irPara("baralhos"); }}><Icone nome="voltar" tamanho={20} />Matérias</button>
      {:else}<button class="marca" onclick={() => irPara("inicio")} aria-label="Ritfer, ir para Hoje"><Marca altura={30} /></button>{/if}
      <div class="acoes-topo">
        <button data-acao="buscar" onclick={() => (paletaAberta = true)} aria-label="Buscar" title="Buscar"><Icone nome="buscar" tamanho={23} /></button>
        <button data-tela="dados" class:ativo={area === "dados"} onclick={() => irPara("dados")} aria-label="Ajustes" title="Ajustes" aria-current={area === "dados" ? "page" : undefined}><Icone nome="ajustes" tamanho={23} /></button>
      </div>
    </header>
  {:else if tela.nome === "boas-vindas" || tela.nome === "falha"}
    <header class="topo-simples"><Marca altura={30} /></header>
  {/if}

  <main>
    {#if falhaDados?.tipo === "gravacao"}
      <div class="faixa-falha" role="alert">
        <p><strong>{falhaDados.cota ? "O aparelho está sem espaço para salvar." : falhaDados.origem === "pratica" ? "Os exercícios não estão sendo salvos neste aparelho." : "As respostas não estão sendo salvas neste aparelho."}</strong>
          Não feche o app ainda. Toque em Tentar salvar{falhaDados.origem === "pratica" ? "." : "; se não resolver, leve uma cópia em Ajustes, Dados e backups, Levar para o Anki."}</p>
        <button class="botao" onclick={tentarSalvar} disabled={tentandoSalvar}>{tentandoSalvar ? "Salvando…" : "Tentar salvar"}</button>
      </div>
    {/if}
    {#if falhaDados?.tipo === "parado" && tela.nome !== "falha"}
      <div class="faixa-falha" role="alert">
        <p><strong>O app parou de responder.</strong> Recarregue para continuar. O que já estava salvo continua no aparelho.</p>
        <button class="botao" onclick={() => location.reload()}>Recarregar</button>
      </div>
    {/if}
    {#if tela.nome === "falha"}
      <section class="falha-dados" role="alert">
        <h1>{falhaDados?.tipo === "abrir" ? "A coleção deste aparelho não abriu." : falhaDados?.tipo === "parado" ? "O app parou ao abrir." : "Não deu para ler os dados deste aparelho."}</h1>
        <p>Nada foi apagado: o app não gravou nada por cima. Feche o app e abra de novo. Se continuar, não apague o app nem os dados do site.</p>
        <div class="acoes-falha">
          <button class="botao principal" onclick={() => location.reload()}>Tentar de novo</button>
          {#if emPwa && falhaDados?.tipo === "abrir" && !backupsFalha}
            <button class="botao" onclick={verBackups}>Restaurar um backup</button>
          {/if}
          {#if emPwa}
            {#if brutos}
              <button class="botao" onclick={() => entregarBrutos(brutos!)}>Salvar o arquivo ({mb(brutos.size)})</button>
            {:else}
              <button class="botao" onclick={prepararBrutos} disabled={preparandoBrutos}>{preparandoBrutos ? "Preparando…" : "Baixar os dados deste aparelho"}</button>
            {/if}
          {/if}
        </div>
        {#if backupsFalha}
          {#if backupsFalha.length}
            <h2 class="titulo-backups">Backups deste aparelho</h2>
            <p class="nota">Do mais novo para o mais antigo.</p>
            <ul class="backups-falha">
              {#each backupsFalha as b, i (b.nome)}
                <li>
                  <span class="quando-falha">
                    <span>{quando.format(new Date(b.quando_ms))}{#if i === 0}<span class="mais-recente">mais recente</span>{/if}</span>
                    <span class="motivo-falha">{motivoDoBackup(b.nome)}</span>
                  </span>
                  <span class="tamanho">{mb(b.bytes)}</span>
                  <span class="botoes">
                    {#if confirmarBackup === b.nome}
                      <button class="botao principal" onclick={() => restaurarDaFalha(b)} disabled={restaurando}>{restaurando ? "Restaurando…" : "Restaurar mesmo"}</button>
                      <button class="botao" onclick={() => (confirmarBackup = null)} disabled={restaurando}>Cancelar</button>
                    {:else}
                      <button class="botao" onclick={() => (confirmarBackup = b.nome)} disabled={restaurando}>Restaurar</button>
                    {/if}
                  </span>
                </li>
              {/each}
            </ul>
            <p class="nota">A coleção que não abre fica guardada de lado.</p>
          {:else}
            <p class="nota">Não há backups neste aparelho.</p>
          {/if}
        {/if}
        {#if erroFalha}<p class="erro-falha">{erroFalha}</p>{/if}
        {#if falhaDados}<details><summary>Detalhe técnico</summary><p>{falhaDados.detalhe}</p></details>{/if}
      </section>
    {:else if tela.nome === "carregando"}
      <!-- a marca já está na barra do topo, que aparece desde o primeiro quadro -->
      <div class="abrindo" aria-live="polite"><p>Abrindo a coleção…</p></div>
    {:else if tela.nome === "boas-vindas"}
      <BoasVindas onimportou={async (d, veioDoAnki) => {
        // quem traz cartões do Anki já tem as próprias metas: nada de perguntas
        if (d || veioDoAnki) { dispensarObjetivo(); objetivoAberto = false; }
        await colecaoMudou();
        if (d) irPara(d);
        if (veioDoAnki) recibo = await lerRecibo().catch(() => null);
      }} onpronta={async (x) => {
        // direto ao que se escolheu: a primeira lição pronta, ou o primeiro cartão da matéria
        await atualizarEstado();
        const l = await lerMaterias().catch(() => []);
        const da = (id?: number) => l.find((y) => y.partes.some((p) => p.id === id)), m = da(x.materia), pronta = da(x.pronta);
        if (x.lingua) { irPara("ler", { ex: "pronta" }); return; }
        const parte = pronta?.partes.find((p) => p.n > 0) ?? pronta?.partes[0];
        if (pronta && parte) { estudarParte(pronta, parte); return; }
        if (!m) { irPara("inicio"); return; }
        await nucleo.escolherBaralho(x.materia!).catch(() => {});
        abrirMateria(m);
        novoAberto = true;
      }} />
    {:else if tela.nome === "inicio"}
      {#key versao}
        <Inicio onestudar={estudar} onbaralhos={() => irPara("baralhos")} ondados={() => abrirAjustes("conta")} onbackups={() => abrirAjustes("dados")}
          onouvir={() => irPara("escuta")} onler={() => (lingua.escolhida ? irPara("ler", { aba: "ler" }) : (materiaNova = true))} onbuscar={buscarCartoes} mudou={mexeu} onnovo={() => (novoAberto = true)}
          onpraticar={(ex) => irPara("ler", { ex })} onfinal={(r) => void reverFinal(r)}
          sincroniza={!!estado?.servidor} {online}
          comecarJa={tela.comecar} bind:naTela={hojeNaTela} />
      {/key}
      {#if objetivoAberto && hojeNaTela}<PrimeiraAbertura onfechar={() => { objetivoAberto = false; mudancas++; }} />{/if}
    {:else if tela.nome === "estudo"}
      {#key versao}
        <Estudo meta={tela.meta} baralho={tela.baralho} origem={tela.origem} antes={tela.antes ?? 0} tempo={tela.tempo} volta={tela.volta} aquecer={tela.aquecer} onsair={sairDoEstudo}
          onbaralhos={() => irPara("baralhos")} onouvir={() => irPara("escuta", { modo: "hoje" })} proximo={proximoPasso} materia={tela.materia} parte={tela.parte} virado={tela.virado} />
      {/key}
    {:else if tela.nome === "baralhos"}
      {#key versao}
        <Baralhos onestudar={estudar} materia={tela.materia} prova={tela.prova} onprova={(r) => void reverFinal(r, "prova")} onmateria={abrirMateria} onnovamateria={(p) => (materiaNova = p ?? true)} mudou={mexeu} focarBusca={tela.buscar} consultaInicial={tela.consulta} opcoesDe={tela.opcoes} onoclusao={() => irPara("oclusao")}
          onnovo={(varios) => { novoVarios = !!varios; novoAberto = true; }} />
      {/key}
    {:else if tela.nome === "oclusao"}
      <Oclusao onvoltar={() => irPara("baralhos")} />
    {:else if tela.nome === "relatorios"}
      {#key versao}
        <Relatorios ondados={() => abrirAjustes("estudo")} onbuscar={buscarCartoes} onopcoes={(id) => irPara("baralhos", { opcoes: id })} onpraticar={(ex) => irPara("ler", { ex })} onmateria={abrirMateria} onnovo={() => (novoAberto = true)} onestudar={estudarAgora} />
      {/key}
    {:else if tela.nome === "escuta"}
      <Escuta modoInicial={tela.modo} onsair={() => irPara("inicio")} />
    {:else if tela.nome === "ler"}
      {#key versao}
        <Ingles onhoje={() => irPara("inicio")} exercicio={tela.ex ?? null} abaInicial={tela.aba ?? null} prova={tela.prova ?? null} onprova={(r) => void reverFinal(r, "prova")} deFora={lerDeFora} onrecebido={() => (lerDeFora = null)} onestudar={estudar} mudou={mexeu} onnovo={(varios) => { novoVarios = !!varios; novoAberto = true; }} onoclusao={() => irPara("oclusao")} />
      {/key}
    {:else if tela.nome === "dados" || tela.nome === "ajuda"}
      <!-- (tela: tocar em Ajustes de novo volta ao menu, e um atalho para uma seção abre nela mesmo já estando aqui) -->
      {#key tela}{#key versao}
        <Dados {estado} secaoInicial={tela.nome === "ajuda" ? "ajuda" : tela.secao} tipoInicial={tela.nome === "dados" ? tela.tipo : undefined} onsecao={(x) => { secaoAjustes = x; if (tela.nome === "dados") tela.secao = x ?? undefined; }} onir={irPara} onbuscar={buscarCartoes} onmudou={colecaoMudou} onestado={atualizarEstado} />
      {/key}{/key}
    {/if}
  </main>

  {#if comBarras}
    <nav class="abas-celular" aria-label="Áreas" inert={!comBarras}>
      {#each AREAS as a (a.id)}
        <button data-tela={a.id} class:ativo={area === a.id} aria-current={area === a.id ? "page" : undefined} onclick={() => tocarArea(a.id)}>{a.rotulo}</button>
      {/each}
      <button class="criar" data-acao="novo" onclick={() => (novoAberto = true)} aria-label="Criar cartão"><Icone nome="mais" tamanho={22} /></button>
    </nav>
  {/if}
</div>

<p class="so-leitor vivo" aria-live="polite" aria-atomic="true">{anuncio.texto}</p>
{#if versaoNova && !(avisoSync && tela.nome !== "dados") && tela.nome !== "estudo" && tela.nome !== "falha"}
  <button class="aviso-versao" disabled={sincronizando} onclick={() => void aplicarVersaoNova()}>Versão nova pronta. <strong>Atualizar</strong></button>
{/if}
{#if avisoSync && tela.nome !== "dados"}
  <button class="aviso-sync" onclick={() => { avisoSync = ""; abrirAjustes("conta"); }}>{avisoSync}</button>
{/if}

{#if paletaAberta}
  <Paleta acoes={ACOES_PALETA} onfechar={() => (paletaAberta = false)}
    onbuscar={(t) => (t ? buscarCartoes(t) : irPara("baralhos", { buscar: true }))}
    onexercicio={(ex) => irPara("ler", { ex })} />
{/if}
{#if materiaNova}<NovaMateria pronta={materiaNova === true ? null : materiaNova} onfechar={() => (materiaNova = false)} onpronta={(m) => abrirMateria(m)} />{/if}
{#if novoAberto}
  <NovoCartao materia={materiaAberta} arquivo={arquivoParaCriar} varios={novoVarios} onfechar={(criou) => { novoAberto = false; novoVarios = false; arquivoParaCriar = null; if (criou) mudancas++; }} />
{/if}
{#if arquivoDoAnki}<Importar arquivoInicial={arquivoDoAnki} onmudou={() => mudancas++} onfim={() => (arquivoDoAnki = null)} />{/if}
{#if recibo}
  <Folha titulo="Seus cartões chegaram" onfechar={() => (recibo = null)}>
    <ul class="v-linhas recibo">
      {#each recibo as [n, o] (o)}<li><span>{o}</span><b>{n.toLocaleString("pt-BR")}</b></li>{/each}
    </ul>
    {#snippet rodape()}<button class="v-grande" data-foco onclick={() => (recibo = null)}>Ver o que há para hoje</button>{/snippet}
  </Folha>
{/if}
{#if teclasAbertas}
  <Folha titulo="Teclas" onfechar={() => (teclasAbertas = false)}><Atalhos /></Folha>
{/if}
{#if aviso.atual}
  <Aviso />
{/if}

<style>
  .soltar { position: fixed; inset: 0; z-index: 90; display: grid; place-items: center; padding: 20px; background: var(--veu); pointer-events: none; }
  .soltar p { position: relative; overflow: hidden; margin: 0; padding: 46px 84px 46px 36px; border-radius: 18px; rotate: -1.5deg; background: var(--frente); color: var(--frente-texto); box-shadow: var(--sombra-cartao); font-size: min(1.75rem, 8.75vw); line-height: 1.1; font-weight: 720; font-stretch: 108%; letter-spacing: -0.02em; }
  .soltar p::after { content: ""; position: absolute; inset: 0; background: var(--dobra); clip-path: polygon(calc(100% - 28px) 0, 100% 0, 100% 100%, calc(100% - 14px) 100%); }
  @media (prefers-reduced-motion: no-preference) {
    .soltar { animation: soltar 140ms ease-out; }
    .soltar p { animation: sobe-cartao 220ms cubic-bezier(0.2, 0, 0, 1); }
    @keyframes soltar { from { opacity: 0; } }
    @keyframes sobe-cartao { from { transform: translateY(18px) scale(0.96); } }
  }
  .app { min-height: 100dvh; }
  /* a região viva única: fixa, para não somar altura à página */
  .vivo { position: fixed; top: 0; left: 0; }
  main { min-width: 0; }
  .faixa-falha { display: flex; align-items: center; gap: var(--e3); flex-wrap: wrap; margin: var(--e3) var(--e4) 0; padding: var(--e3) var(--e4); border-radius: var(--r-controle); background: var(--superficie); border: 1.5px solid var(--erro); }
  .faixa-falha p { margin: 0; flex: 1 1 18rem; color: var(--grafite); }
  .faixa-falha strong { display: block; color: var(--tinta); }
  .abrindo { min-height: 70vh; display: grid; place-content: center; justify-items: center; gap: var(--e3); color: var(--tinta); animation: aparecer 0.3s ease 0.4s both; }
  .abrindo p { margin: 0; color: var(--grafite); }
  @keyframes aparecer { from { opacity: 0; } to { opacity: 1; } }
  .falha-dados { max-width: 36rem; margin: 12vh auto 0; padding: 0 var(--e4); display: grid; gap: var(--e3); justify-items: start; }
  .falha-dados h1 { margin: 0; font-size: var(--t3); }
  .falha-dados p { margin: 0; color: var(--grafite); }
  .falha-dados details { color: var(--grafite); font-size: var(--t-1); }
  /* o "Detalhe técnico" como nos Ajustes: alvo de 44 px e a seta de abrir */
  .falha-dados summary { min-height: 44px; display: flex; align-items: center; gap: 10px; font-weight: 640; cursor: pointer; list-style: none; }
  .falha-dados summary::-webkit-details-marker { display: none; }
  .falha-dados summary::after { content: ""; flex: none; width: 9px; height: 9px; margin-right: 6px; border: solid var(--grafite); border-width: 0 2.2px 2.2px 0; transform: rotate(45deg) translate(-3px, -3px); transition: transform 160ms; }
  .falha-dados details[open] > summary::after { transform: rotate(-135deg) translate(-2px, -2px); }
  .acoes-falha { display: flex; flex-wrap: wrap; gap: var(--e2); }
  .acoes-falha .botao, .faixa-falha .botao { min-height: 48px; padding-inline: 20px; }
  @media (max-width: 44.9375em) { .acoes-falha { display: grid; width: 100%; } .acoes-falha .botao { min-height: 52px; } }
  .backups-falha { list-style: none; margin: 0; padding: 0; display: grid; gap: var(--e2); width: 100%; }
  .backups-falha li { display: flex; flex-wrap: wrap; align-items: center; gap: var(--e2) var(--e3); }
  .backups-falha .quando-falha { flex: 1 1 10rem; display: grid; color: var(--tinta); }
  .backups-falha .motivo-falha { color: var(--grafite); font-size: var(--t-1); }
  .backups-falha .mais-recente { margin-left: var(--e2); padding: 1px 6px; border-radius: 999px; background: var(--superficie-2); border: 1px solid var(--linha-forte); color: var(--grafite); font-size: var(--t-1); }
  .backups-falha .botoes { display: flex; gap: var(--e2); }
  .titulo-backups { margin: var(--e2) 0 0; font-size: var(--t1); }
  .backups-falha .tamanho, .falha-dados .nota { color: var(--grafite); font-size: var(--t-1); }
  .erro-falha { color: var(--tinta) !important; }
  .recibo li { display: flex; justify-content: space-between; align-items: center; min-height: 52px; }
  .recibo b { font-size: 1.25rem; font-weight: 740; }
  .aviso-versao { position: fixed; left: 50%; bottom: calc(16px + env(safe-area-inset-bottom)); transform: translateX(-50%); z-index: 21; min-height: 44px; padding: 8px 16px; border: 1px solid var(--linha-forte); border-radius: 12px; background: var(--folha); color: var(--grafite); font: inherit; font-size: 0.9375rem; cursor: pointer; white-space: nowrap; }
  .aviso-versao strong { color: var(--tinta); margin-left: 4px; }
  main :global(h1:focus) { outline: none; }

  /* ---------------------------------------------------------------- celular e tablet */
  .marca { display: inline-flex; align-items: center; min-height: 44px; padding: 0; border: 0; background: none; color: var(--tinta); cursor: pointer; }
  .topo { display: flex; align-items: center; justify-content: space-between; padding: calc(10px + env(safe-area-inset-top)) max(12px, (100% - var(--coluna)) / 2 + 12px) 0 max(22px, (100% - var(--coluna)) / 2 + 22px); }
  .acoes-topo { display: flex; }
  .acoes-topo button { width: 44px; height: 44px; display: grid; place-items: center; border: 0; border-radius: var(--r-controle); background: none; color: var(--grafite); cursor: pointer; }
  .acoes-topo button.ativo { color: var(--tinta); }
  .de-volta { display: inline-flex; align-items: center; gap: 4px; min-height: 44px; margin-left: -10px; padding: 0 12px 0 4px; border: 0; border-radius: var(--r-controle); background: none; color: var(--grafite); font-size: 0.9375rem; font-weight: 620; cursor: pointer; }
  @media (hover: hover) { .acoes-topo button:hover { color: var(--tinta); background: var(--ritmo-suave); } }
  /* a partir daqui o Hoje usa a janela toda: as duas barras acompanham a margem dele, em todas as áreas, para não andarem de uma para outra */
  @media (min-width: 60em) { .topo, .abas-celular { --coluna: calc(100% - 2 * (clamp(32px, 3.6vw, 56px) - 22px)); } }
  .topo-simples { padding: calc(20px + env(safe-area-inset-top)) 22px 0; color: var(--tinta); }
  .aviso-sync { position: fixed; left: 50%; bottom: calc(16px + env(safe-area-inset-bottom)); transform: translateX(-50%); z-index: 20; width: max-content; max-width: min(92vw, 34rem); min-height: 44px; padding: 10px 16px; border: 1.5px solid var(--campo); border-radius: 12px; background: var(--folha); color: var(--tinta); font: inherit; font-size: 0.9375rem; cursor: pointer; }

  .app.com-navegacao { padding-bottom: calc(76px + env(safe-area-inset-bottom)); }
  /* a barra de baixo é só palavras, com o pingo da marca sobre a área acesa; criar fica no canto do polegar */
  .abas-celular { position: fixed; inset: auto 0 0 0; z-index: 6; display: flex; align-items: center; gap: 2px; height: calc(60px + env(safe-area-inset-bottom)); padding: 0 max(16px, (100% - var(--coluna)) / 2 + 16px) env(safe-area-inset-bottom) max(8px, (100% - var(--coluna)) / 2 + 8px); border-top: 1px solid var(--linha); background: var(--papel); }
  .abas-celular button { position: relative; min-height: 52px; padding: 0 14px; border: 0; border-radius: 10px; background: none; color: var(--grafite); font-size: min(0.9375rem, 4.75vw); font-weight: 600; cursor: pointer; }
  .abas-celular button.ativo { color: var(--tinta); font-weight: 720; }
  .abas-celular button.ativo::before { content: ""; position: absolute; left: 15px; top: 6px; width: 8px; height: 7px; border-radius: 1.5px; background: var(--pingo); transform: rotate(-14deg); }
  @media (prefers-reduced-motion: no-preference) { .abas-celular button.ativo::before { animation: pinga 220ms cubic-bezier(0.2, 0, 0, 1); } @keyframes pinga { from { transform: translateY(-7px) rotate(24deg); opacity: 0; } } }
  .abas-celular .criar { width: 48px; min-height: 44px; margin-left: auto; padding: 0; display: grid; place-items: center; background: var(--superficie-2); color: var(--tinta); }
  .abas-celular .criar:active { transform: scale(0.95); }
  @media (max-width: 21.9em) { .abas-celular button { padding: 0 10px; } .abas-celular button.ativo::before { left: 11px; } }
  /* exercício aberto: a barra sai e o espaço dela volta para o exercício */
  .app.imersivo .abas-celular { display: none; }
  @media (max-width: 68.6875em) { .app.imersivo > .topo { display: none; } }
  .app.com-navegacao.imersivo { padding-bottom: env(safe-area-inset-bottom); }
  @media (max-width: 68.6875em) { .aviso-sync, .aviso-versao { bottom: calc(84px + env(safe-area-inset-bottom)); } }

  /* celular deitado: a barra vai para o lado, com os nomes, e a altura toda fica para o conteúdo */
  @media (max-width: 68.6875em) and (max-height: 28em) and (min-width: 30em) {
    .app.com-navegacao:not(.imersivo) { padding: 0 0 0 calc(6.5rem + env(safe-area-inset-left)); }
    .abas-celular { inset: 0 auto 0 0; flex-direction: column; align-items: stretch; width: calc(6.5rem + env(safe-area-inset-left)); height: auto; padding: 4px 4px 4px calc(4px + env(safe-area-inset-left)); border-top: 0; border-right: 1px solid var(--linha); }
    .abas-celular button { text-align: left; white-space: nowrap; hyphens: none; } .abas-celular .criar { margin: 6px 14px 0; }
    .aviso-sync, .aviso-versao { bottom: calc(12px + env(safe-area-inset-bottom)); }
  }

  /* ---------------------------------------------------------------- computador: a coluna */
  @media (min-width: 68.75em) {
    .topo, .abas-celular { display: none; }
    .app.com-navegacao, .app.com-navegacao.imersivo { padding: 0 0 0 var(--lateral); }
    /* fazer um exercício é como estudar: a lateral sai, e volta com o "voltar" */
    .app.com-navegacao:has(:global(.v-ex)) { padding-left: 0; }
    .app:has(:global(.v-ex)) > :global(nav.coluna) { display: none; }
  }
</style>
