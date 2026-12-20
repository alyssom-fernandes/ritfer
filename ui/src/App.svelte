<!--
  Ritfer: casca da interface. No computador, uma barra lateral fixa com as quatro áreas (e Ajustes na engrenagem) (cada uma
  só com o nome), o atalho para estudar e o de criar um cartão; a área da
  direita usa a largura inteira. Rótulos curtos, sem texto miúdo explicando; o que precisa de
  explicação tem um "?" (lib/Dica.svelte). Entre 720 e 1099 px a barra vira um trilho de ícones com rótulo;
  no celular, uma barra embaixo, ao alcance do polegar. O estudo é modo de foco, sem a barra.
  Sem coleção aberta, a primeira abertura oferece importar um backup do Anki ou começar do zero.
  Ctrl+K (ou "/" fora de um campo de texto) abre a paleta de ações (lib/Paleta.svelte), que começa pela busca de cartões.
-->
<script lang="ts">
  import { onMount } from "svelte";
  import Marca from "./lib/Marca.svelte";
  import Icone, { type NomeIcone } from "./lib/Icone.svelte";
  import Inicio from "./telas/Inicio.svelte";
  import Estudo from "./telas/Estudo.svelte";
  import Dados from "./telas/Dados.svelte";
  import Baralhos from "./telas/Baralhos.svelte";
  import Ingles from "./telas/Ingles.svelte";
  import Escuta from "./telas/Escuta.svelte";
  import Relatorios from "./telas/Relatorios.svelte";
  import Oclusao from "./lib/Oclusao.svelte";
  import NovoCartao from "./lib/NovoCartao.svelte";
  import Paleta, { type Acao } from "./lib/Paleta.svelte";
  import Ajuda from "./telas/Ajuda.svelte";
  import PrimeiraAbertura from "./lib/PrimeiraAbertura.svelte";
  import { perguntarObjetivo } from "./lib/objetivo";
  import BoasVindas from "./telas/BoasVindas.svelte";
  import { emPwa, emTauri, motivoDoBackup, nucleo, type Backup, type Estado } from "./lib/nucleo";
  import { acompanharArmazenamento, acompanharVersaoNova, aplicarVersaoNova, persistir, prepararDadosBrutos, type FalhaArmazenamento } from "./lib/wasm";
  import { vigiarLembrete } from "./lib/habito";
  import { imersao } from "./lib/imersao.svelte";
  import { anuncio } from "./lib/anuncio.svelte";
  import { lerFragmento, limparFragmento, type TextoDeFora } from "./lib/idioma/textoDeFora";

  type Area = "inicio" | "ler" | "baralhos" | "relatorios" | "dados";
  type Tela =
    | { nome: "carregando" }
    | { nome: "falha" }
    | { nome: "boas-vindas" }
    | { nome: "inicio"; comecar?: boolean }
    | { nome: "estudo"; meta: number; baralho: string; origem: "plano" | "baralho"; antes?: number }
    | { nome: "dados"; secao?: string }
    | { nome: "ler"; ex?: string }
    | { nome: "escuta"; modo?: "vencidos" | "hoje" }
    | { nome: "relatorios" }
    | { nome: "ajuda" }
    | { nome: "oclusao" }
    | { nome: "baralhos"; buscar?: boolean; consulta?: string; opcoes?: number };
  let tela = $state<Tela>({ nome: "carregando" });
  let versao = $state(0); // força recarregar a tela ao voltar a ela
  let estado = $state<Estado | null>(null);
  // no PWA: leitura inicial que falhou, coleção que não abriu ou gravação que não deu certo
  let falhaDados = $state<FalhaArmazenamento | null>(null);
  if (emPwa) acompanharArmazenamento((f) => (falhaDados = f));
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
      await persistir();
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
  /** a pergunta do objetivo, uma vez só (respondida ou dispensada) */
  let objetivoAberto = $state(perguntarObjetivo() && !(import.meta.env.DEV && location.hash === "#sem-guia"));
  let paletaAberta = $state(false);
  const ACOES_PALETA: Acao[] = [
    { id: "estudar", rotulo: "Estudar agora", grupo: "Hoje", fazer: () => estudarAgora() },
    { id: "novo", rotulo: "Novo cartão", grupo: "Cartões", fazer: () => (novoAberto = true) },
    { id: "escuta", rotulo: "Ouvir as revisões em voz alta", grupo: "Hoje", fazer: () => irPara("escuta") },
    { id: "hoje", rotulo: "Hoje", grupo: "Ir para", fazer: () => irPara("inicio") },
    { id: "ingles", rotulo: "Inglês: ler, praticar e trilha", grupo: "Ir para", fazer: () => irPara("ler") },
    { id: "baralhos", rotulo: "Baralhos e opções de cada baralho", grupo: "Ir para", fazer: () => irPara("baralhos") },
    { id: "oclusao", rotulo: "Cartão de imagem (oclusão)", grupo: "Cartões", fazer: () => irPara("oclusao") },
    { id: "relatorios", rotulo: "Relatórios e sua semana", grupo: "Ir para", fazer: () => irPara("relatorios") },
    { id: "ajustes", rotulo: "Ajustes: sincronizar, backups, hábito, sons, movimento, privacidade", grupo: "Ir para", fazer: () => irPara("dados") },
    { id: "ajuda", rotulo: "Ajuda: dúvidas comuns e atalhos", grupo: "Ajuda", fazer: () => irPara("ajuda") },
  ];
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
        if (tela.nome === "inicio") versao++;
        return;
      }
      avisoSync = r.resultado === "feita" ? "" : "Os dois lados mudaram e um precisa substituir o outro. Toque para escolher qual fica.";
      if (r.resultado === "feita" && (r.subiram || r.desceram) && tela.nome === "inicio") versao++;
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

  const AREAS: { id: Area; rotulo: string; curto: string; icone: NomeIcone }[] = [
    { id: "inicio", rotulo: "Hoje", curto: "Hoje", icone: "hoje" },
    { id: "ler", rotulo: "Inglês", curto: "Inglês", icone: "ler" },
    { id: "baralhos", rotulo: "Baralhos", curto: "Baralhos", icone: "baralhos" },
    { id: "relatorios", rotulo: "Relatórios", curto: "Relatórios", icone: "relatorios" },
    { id: "dados", rotulo: "Ajustes", curto: "Ajustes", icone: "ajustes" },
  ];
  // Ajustes saiu da cápsula e da barra de baixo: fica na engrenagem do topo (Alt+5 continua)
  const NAVEGACAO = AREAS.filter((a) => a.id !== "dados");
  /** a área da navegação acesa em cada tela (a escuta é do Hoje; a oclusão, dos Baralhos) */
  const area = $derived<Area | null>(
    tela.nome === "escuta" ? "inicio" : tela.nome === "oclusao" ? "baralhos"
      : (["inicio", "ler", "baralhos", "relatorios", "dados"] as string[]).includes(tela.nome) ? (tela.nome as Area) : null,
  );
  const comNavegacao = $derived(tela.nome !== "estudo" && tela.nome !== "boas-vindas" && tela.nome !== "carregando" && tela.nome !== "falha");
  // enquanto o núcleo abre, as barras já aparecem (sem responder ao toque): a tela não fica vazia
  // e nada pula de lugar quando o Hoje chega
  const comBarras = $derived(comNavegacao || tela.nome === "carregando");

  // o realce da cápsula: a posição e a largura da área ativa. As medidas saem de um
  // ResizeObserver, que roda com o layout já pronto (ler offsetLeft na montagem forçava um
  // layout inteiro da página antes da hora); trocar de área só lê o que já foi medido.
  let capsula = $state<HTMLElement>();
  let medidas = $state<Record<string, { x: number; w: number }>>({});
  const realce = $derived((area && medidas[area]) || { x: 0, w: 0 });
  $effect(() => {
    const c = capsula;
    if (!c) return;
    const ro = new ResizeObserver(() => {
      const m: Record<string, { x: number; w: number }> = {};
      for (const b of c.querySelectorAll<HTMLElement>("button[data-tela]")) m[b.dataset.tela!] = { x: b.offsetLeft, w: b.offsetWidth };
      medidas = m;
    });
    for (const b of c.querySelectorAll("button[data-tela]")) ro.observe(b);
    return () => ro.disconnect();
  });

  async function atualizarEstado() {
    estado = await nucleo.estado().catch(() => null);
    return estado;
  }

  onMount(async () => {
    const e = await atualizarEstado();
    // os dados do aparelho não vieram (ou a coleção não abriu): nada de boas-vindas, que
    // criariam uma coleção vazia por cima do que está guardado
    if (falhaDados && falhaDados.tipo !== "gravacao") { tela = { nome: "falha" }; return; }
    // só no desenvolvimento: ver a primeira abertura com uma coleção aberta (capturas de tela)
    const forcar = import.meta.env.DEV && location.hash === "#boas-vindas";
    tela = forcar || (e && !e.aberta) ? { nome: "boas-vindas" } : { nome: "inicio" };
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

  function estudar(meta: number, baralho: string, origem: "plano" | "baralho", antes = 0) {
    tela = { nome: "estudo", meta, baralho, origem, antes };
  }
  function irPara(nome: Area | "escuta" | "oclusao" | "ajuda", buscar = false) {
    tela = nome === "baralhos" ? { nome, buscar } : { nome };
    versao++;
    atualizarEstado();
    // a área nova começa do alto, e o foco vai para o título dela (leitor de tela e teclado)
    scrollTo(0, 0);
    requestAnimationFrame(() => document.querySelector<HTMLElement>("main h1")?.focus({ preventScroll: true }));
  }
  /** Ajustes já numa seção (a sincronização abre a Conta) */
  function abrirAjustes(secao?: string) {
    irPara("dados");
    if (secao) tela = { nome: "dados", secao };
  }
  /** a busca de cartões já com uma consulta (um clique numa barra dos gráficos do Anki) */
  function buscarCartoes(consulta: string) {
    irPara("baralhos", true);
    tela = { nome: "baralhos", buscar: true, consulta };
  }
  /** "Estudar agora", de qualquer área: abre o Hoje e começa a sessão do plano */
  function estudarAgora() {
    tela = { nome: "inicio", comecar: true };
    versao++;
  }
  /** Ctrl+K ou "/" (fora de um campo de texto) abrem a paleta de ações, de qualquer tela com a barra. */
  function tecla(e: KeyboardEvent) {
    if (!comNavegacao || document.querySelector("dialog[open]")) return;
    // Alt+1..5 trocam de área; Alt+N abre o Novo cartão (de qualquer tela com a barra)
    if (e.altKey && !e.ctrlKey && !e.metaKey) {
      const n = Number(e.key);
      if (n >= 1 && n <= AREAS.length) { e.preventDefault(); irPara(AREAS[n - 1].id); return; }
      if (e.key.toLowerCase() === "n") { e.preventDefault(); novoAberto = true; return; }
    }
    if (tela.nome === "baralhos") return;
    if (e.altKey || e.metaKey) return;
    const digitando = (e.target as HTMLElement | null)?.closest?.("input, textarea, select, [contenteditable]");
    if ((e.key === "/" && !digitando && !e.ctrlKey) || (e.ctrlKey && e.key.toLowerCase() === "k")) {
      e.preventDefault();
      paletaAberta = true;
    }
  }

  // ---- pacote L: texto que chega de fora (Atalho do iOS ou link) com #ler=<texto>
  // O fragmento é lido aqui, antes de tudo, e sai da barra de endereço na hora. O texto espera a
  // tela Hoje (o app abriu, a coleção carregou, ou o estudo terminou) e então abre no leitor: não
  // interrompe o estudo nem a tela de falha. Com o app já aberto, o hashchange traz o texto novo.
  let lerDeFora = $state<(TextoDeFora & { n: number }) | null>(null);
  let lerPendente: TextoDeFora | null = null;
  function receberFragmento() {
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
    addEventListener("hashchange", receberFragmento);
    return () => removeEventListener("hashchange", receberFragmento);
  });
  // ---- fim do bloco do pacote L

  async function colecaoMudou() {
    await atualizarEstado();
    irPara("inicio");
  }

</script>

<svelte:window onkeydown={tecla} />

<div class="app" class:com-navegacao={comBarras} class:foco={tela.nome === "estudo"} class:imersivo={imersao.ativa}>
  {#if comBarras}
    <!-- a barra do topo: a marca, as quatro áreas numa cápsula (o realce desliza até a escolhida)
         e, à direita, criar, ajustes e ajuda. A sincronização aparece no Hoje e em Ajustes.
         No celular as áreas descem para a barra de baixo. -->
    <header class="topo" inert={!comNavegacao}>
      <button class="marca" onclick={() => irPara("inicio")} aria-label="Ritfer, ir para Hoje">
        <Marca altura={26} />
      </button>

      <nav class="capsula" aria-label="Áreas" bind:this={capsula} style:--x="{realce.x}px" style:--w="{realce.w}px">
        <span class="realce" class:visivel={realce.w > 0} aria-hidden="true"></span>
        {#each NAVEGACAO as a (a.id)}
          <button data-tela={a.id} class:ativo={area === a.id} aria-current={area === a.id ? "page" : undefined}
            onclick={() => irPara(a.id)}>
            <Icone nome={a.icone} tamanho={18} />
            <span class="longo">{a.rotulo}</span><span class="curto">{a.curto}</span>
          </button>
        {/each}
      </nav>

      <div class="acoes-topo">
        <button class="acao-topo" onclick={() => (novoAberto = true)} data-acao="novo" title="Novo cartão">
          <Icone nome="mais" tamanho={18} /><span class="rotulo-acao">Novo cartão</span><span class="so-leitor rotulo-curto">Novo cartão</span>
        </button>
        <button class="acao-topo" class:ativo={area === "dados"} data-tela="dados" onclick={() => irPara("dados")} aria-current={area === "dados" ? "page" : undefined} title="Ajustes: sincronizar, backups, hábito, sons, privacidade">
          <Icone nome="ajustes" tamanho={18} /><span class="rotulo-acao">Ajustes</span><span class="so-leitor rotulo-curto">Ajustes</span>
        </button>
        <button class="acao-topo" class:ativo={tela.nome === "ajuda"} data-tela="ajuda" onclick={() => irPara("ajuda")} aria-current={tela.nome === "ajuda" ? "page" : undefined} title="Dúvidas comuns e atalhos">
          <Icone nome="ajuda" tamanho={18} /><span class="rotulo-acao">Ajuda</span><span class="so-leitor rotulo-curto">Ajuda</span>
        </button>
      </div>
    </header>
  {:else if tela.nome === "boas-vindas" || tela.nome === "falha"}
    <header class="topo-simples"><Marca altura={26} /></header>
  {/if}

  <main>
    {#if falhaDados?.tipo === "gravacao"}
      <div class="faixa-falha" role="alert">
        <p><strong>{falhaDados.cota ? "O aparelho está sem espaço para salvar." : "As respostas não estão sendo salvas neste aparelho."}</strong>
          Não feche o app ainda. Toque em Tentar salvar; se não resolver, leve uma cópia em Ajustes, Dados e backups, Levar para o Anki.</p>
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
      <BoasVindas onimportou={async (d) => { await colecaoMudou(); if (d) irPara(d); }} />
    {:else if tela.nome === "inicio"}
      {#key versao}
        <Inicio onestudar={estudar} onbaralhos={() => irPara("baralhos")} ondados={() => abrirAjustes("conta")} onbackups={() => abrirAjustes("dados")}
          onouvir={() => irPara("escuta")} onler={() => irPara("ler")} onnovo={() => (novoAberto = true)}
          onpraticar={(ex) => { irPara("ler"); tela = { nome: "ler", ex }; }}
          sincroniza={!!estado?.servidor} {online}
          comecarJa={tela.comecar} />
      {/key}
    {:else if tela.nome === "estudo"}
      <Estudo meta={tela.meta} baralho={tela.baralho} origem={tela.origem} antes={tela.antes ?? 0} onsair={() => { irPara("inicio"); sincronizarDepois(); }}
        onbaralhos={() => irPara("baralhos")} onouvir={() => { irPara("escuta"); tela = { nome: "escuta", modo: "hoje" }; }} />
    {:else if tela.nome === "baralhos"}
      {#key versao}
        <Baralhos onestudar={estudar} focarBusca={tela.buscar} consultaInicial={tela.consulta} opcoesDe={tela.opcoes} onoclusao={() => irPara("oclusao")}
          onnovo={() => (novoAberto = true)} />
      {/key}
    {:else if tela.nome === "oclusao"}
      <Oclusao onvoltar={() => irPara("baralhos")} />
    {:else if tela.nome === "relatorios"}
      {#key versao}
        <Relatorios ondados={() => abrirAjustes("estudo")} onbuscar={buscarCartoes} onopcoes={(id) => { irPara("baralhos"); tela = { nome: "baralhos", opcoes: id }; }} onpraticar={(ex) => { irPara("ler"); tela = { nome: "ler", ex }; }} />
      {/key}
    {:else if tela.nome === "escuta"}
      <Escuta modoInicial={tela.modo} onsair={() => irPara("inicio")} />
    {:else if tela.nome === "ler"}
      {#key versao}
        <Ingles exercicio={tela.ex ?? null} deFora={lerDeFora} onrecebido={() => (lerDeFora = null)} />
      {/key}
    {:else if tela.nome === "ajuda"}
      <Ajuda onir={(a, secao) => (a === "dados" ? abrirAjustes(secao) : irPara(a))} />
    {:else if tela.nome === "dados"}
      {#key versao}
        <Dados {estado} secaoInicial={tela.secao} onmudou={colecaoMudou} onestado={atualizarEstado} />
      {/key}
    {/if}
  </main>

  {#if comBarras}
    <nav class="abas-celular" aria-label="Áreas" inert={!comNavegacao}>
      {#each NAVEGACAO as a (a.id)}
        <button data-tela={a.id} class:ativo={area === a.id} aria-current={area === a.id ? "page" : undefined}
          onclick={() => irPara(a.id)}>
          <Icone nome={a.icone} tamanho={22} />
          <span>{a.curto}</span>
        </button>
      {/each}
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
    onbuscar={(t) => (t ? buscarCartoes(t) : irPara("baralhos", true))}
    onexercicio={(ex) => { irPara("ler"); tela = { nome: "ler", ex }; }} />
{/if}
{#if novoAberto}
  <NovoCartao onfechar={(criou) => { novoAberto = false; if (criou && (tela.nome === "inicio" || tela.nome === "baralhos")) { versao++; } }} />
{/if}
{#if objetivoAberto && comNavegacao}
  <PrimeiraAbertura onfechar={() => { objetivoAberto = false; versao++; }} />
{/if}

<style>
  .app { min-height: 100dvh; }
  /* a região viva única: fixa, para não somar altura à página */
  .vivo { position: fixed; top: 0; left: 0; }
  main { min-width: 0; }
  .faixa-falha { display: flex; align-items: center; gap: var(--e3); flex-wrap: wrap; margin: var(--e3) var(--e4) 0; padding: var(--e3) var(--e4); border-radius: var(--r-controle); background: var(--superficie); box-shadow: inset 3px 0 0 var(--nota-1, #e5484d), inset 0 0 0 1px var(--linha); }
  .faixa-falha p { margin: 0; flex: 1 1 18rem; color: var(--grafite); }
  .faixa-falha strong { display: block; color: var(--tinta); }
  .abrindo { min-height: 70vh; display: grid; place-content: center; justify-items: center; gap: var(--e3); color: var(--tinta); animation: aparecer 0.3s ease 0.4s both; }
  .abrindo p { margin: 0; color: var(--grafite); }
  @keyframes aparecer { from { opacity: 0; } to { opacity: 1; } }
  .falha-dados { max-width: 36rem; margin: 12vh auto 0; padding: 0 var(--e4); display: grid; gap: var(--e3); justify-items: start; }
  .falha-dados h1 { margin: 0; font-size: var(--t3); }
  .falha-dados p { margin: 0; color: var(--grafite); }
  .falha-dados details { color: var(--grafite); font-size: var(--t-1); }
  .acoes-falha { display: flex; flex-wrap: wrap; gap: var(--e2); }
  .backups-falha { list-style: none; margin: 0; padding: 0; display: grid; gap: var(--e2); width: 100%; }
  .backups-falha li { display: flex; flex-wrap: wrap; align-items: center; gap: var(--e2) var(--e3); }
  .backups-falha .quando-falha { flex: 1 1 10rem; display: grid; color: var(--tinta); }
  .backups-falha .motivo-falha { color: var(--grafite); font-size: var(--t-1); }
  .backups-falha .mais-recente { margin-left: var(--e2); padding: 1px 6px; border-radius: 999px; background: var(--superficie-2); border: 1px solid var(--linha-forte); color: var(--grafite); font-size: var(--t-1); }
  .backups-falha .botoes { display: flex; gap: var(--e2); }
  .titulo-backups { margin: var(--e2) 0 0; font-size: var(--t1); }
  .backups-falha .tamanho, .falha-dados .nota { color: var(--grafite); font-size: var(--t-1); }
  .erro-falha { color: var(--tinta) !important; }
  .aviso-versao { position: fixed; left: 50%; bottom: calc(16px + env(safe-area-inset-bottom)); transform: translateX(-50%); z-index: 21; min-height: 44px; padding: 8px 16px; border: 1px solid var(--linha-forte); border-radius: 999px; background: var(--superficie); color: var(--grafite); font: inherit; font-size: var(--t-1); box-shadow: var(--sombra-palco); cursor: pointer; white-space: nowrap; }
  .aviso-versao strong { color: var(--tinta); margin-left: 4px; }
  main :global(h1:focus) { outline: none; }

  /* ---------------------------------------------------------------- a barra do topo */
  .topo {
    position: sticky;
    top: 0;
    z-index: 10;
    display: grid;
    grid-template-columns: auto auto 1fr;
    align-items: center;
    gap: var(--e4);
    height: 60px;
    padding: 0 clamp(var(--e4), 2.4vw, var(--e6));
    background: var(--papel);
    box-shadow: 0 1px 0 var(--linha);
  }
  .marca {
    justify-self: start;
    display: inline-flex;
    border: 0;
    background: none;
    padding: var(--e1) var(--e2) var(--e1) 0;
    color: var(--tinta);
    cursor: pointer;
    border-radius: var(--r-controle);
  }
  /* as áreas numa cápsula; o realce (no acento) corre até a área escolhida */
  .capsula {
    position: relative;
    display: flex;
    gap: 2px;
    padding: 4px;
    border-radius: 12px;
    background: transparent;
  }
  .realce {
    position: absolute;
    top: 4px;
    bottom: 4px;
    left: 0;
    width: var(--w);
    transform: translateX(var(--x));
    border-radius: 9px;
    background: var(--superficie-2);
    opacity: 0;
    transition: transform var(--d-media) var(--mola), width var(--d-media) var(--mola);
  }
  .realce.visivel { opacity: 1; }
  .capsula button {
    position: relative;
    z-index: 1;
    display: inline-flex;
    align-items: center;
    gap: 7px;
    height: 36px;
    padding: 0 14px 0 11px;
    border: 0;
    border-radius: 9px;
    background: none;
    color: var(--grafite);
    font-weight: 500;
    white-space: nowrap;
    cursor: pointer;
    transition: color var(--d-media), background var(--d-rapida);
  }
  .capsula button:hover:not(.ativo) { color: var(--tinta); background: var(--ritmo-suave); }
  .capsula button.ativo { color: var(--tinta); }
  .capsula button:focus-visible { outline-offset: -2px; border-radius: 999px; }
  .curto { display: none; }

  .acoes-topo { justify-self: end; display: flex; align-items: center; gap: 6px; }

  .acao-topo {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    height: 38px;
    padding: 0 12px 0 10px;
    border: 0;
    border-radius: 999px;
    background: none;
    color: var(--grafite);
    font-weight: 500;
    white-space: nowrap;
    cursor: pointer;
  }
  .acao-topo:hover { color: var(--tinta); background: var(--ritmo-suave); }
  .aviso-sync { position: fixed; left: 50%; bottom: calc(16px + env(safe-area-inset-bottom)); transform: translateX(-50%); z-index: 20; max-width: min(92vw, 34rem); padding: 10px 16px; border: 1px solid var(--linha-forte); border-radius: 12px; background: var(--superficie); color: var(--tinta); font: inherit; font-size: var(--t-1); box-shadow: var(--sombra-palco); cursor: pointer; }
  @media (max-width: 44.9375em) { .aviso-sync, .aviso-versao { bottom: calc(84px + env(safe-area-inset-bottom)); } }
  .acao-topo.ativo { color: var(--tinta); background: var(--ritmo-suave); }
  .rotulo-curto { display: none; }

  .topo-simples { padding: var(--e5) var(--e6) 0; color: var(--tinta); }
  @media (min-width: 56.25em) { .topo-simples { display: none; } }
  .abas-celular { display: none; }

  /* janela média: rótulos curtos, a busca só com a lupa */
  @media (max-width: 85.3125em) {
    .longo { display: none; }
    .curto { display: inline; }
  }
  @media (max-width: 71.875em) {
    .capsula button { padding: 0 12px 0 10px; gap: 6px; }
  }
  @media (max-width: 63.9375em) {
    .topo { grid-template-columns: auto auto 1fr; }

    .capsula button { padding: 0 10px; }
    .capsula button :global(.icone) { display: none; }
    .rotulo-acao { display: none; }
    .rotulo-curto { display: inline; }
    .acao-topo { width: 38px; padding: 0; justify-content: center; }
  }

  /* toque (celular e tablet): os controles da barra do topo com pelo menos 44 px (guia da Apple) */
  @media (pointer: coarse) {
    .acao-topo { min-width: 44px; min-height: 44px; }
    .marca { min-height: 44px; align-items: center; }
    .capsula button { height: 44px; }
  }
  @media (pointer: coarse) and (max-width: 63.9375em) {
    .acao-topo { width: 44px; }
  }

  /* celular deitado ou zoom de 200%: a barra de baixo encolhe (só os ícones), sobra tela para o conteúdo */
  @media (max-width: 44.9375em) and (max-height: 28em) {
    .app.com-navegacao { padding-bottom: calc(52px + env(safe-area-inset-bottom)) !important; }
    .abas-celular button { min-height: 48px !important; gap: 0 !important; }
    .abas-celular button span { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
    .topo { height: 48px !important; }
  }
  /* ---------------------------------------------------------------- celular: áreas embaixo, no polegar */
  @media (max-width: 44.9375em) {
    .app.com-navegacao { padding-bottom: calc(92px + env(safe-area-inset-bottom)); }
    .topo { grid-template-columns: 1fr auto; height: 56px; }
    .capsula { display: none; }
    .abas-celular {
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      position: fixed;
      inset: auto 0 0 0;
      padding-bottom: env(safe-area-inset-bottom);
      background: var(--papel);
      border-top: 1px solid var(--linha);
      z-index: 6;
    }
    .abas-celular button {
      display: grid;
      justify-items: center;
      gap: 3px;
      min-height: 64px;
      padding: 9px 2px 8px;
      border: 0;
      background: none;
      color: var(--grafite);
      font-size: var(--t-1);
      font-weight: 600;
      cursor: pointer;
    }
    .abas-celular button.ativo { color: var(--tinta); }
    /* exercício aberto: a barra sai e o espaço dela volta para o exercício */
    .app.imersivo .abas-celular { display: none; }
    .app.com-navegacao.imersivo { padding-bottom: env(safe-area-inset-bottom); }
    .abas-celular button.ativo :global(.icone) {
      color: var(--marca-tinta);
      background: var(--marca);
      border-radius: 999px;
      width: 52px;
      padding: 3px 0;
      height: 28px;
    }
  }
</style>
