<!--
  Dados: sincronização (com a tela de decisão antes de qualquer sincronização
  completa), backups com mídia, a coleção e as preferências deste aparelho.
  Regras em docs/SYNC.md.
  Estados ruins, cada um com o fato, a consequência e a saída: sem internet,
  sincronizando, servidor fora ou erro, backup que falhou e restauração em andamento.
-->
<script lang="ts">
  import { lingua } from "../lib/lingua/atual.svelte";
  import { onMount, untrack } from "svelte";
  import Dica from "../lib/Dica.svelte";
  import Icone from "../lib/Icone.svelte";
  import { fly } from "../lib/movimento.svelte";
  import { quintOut } from "svelte/easing";
  import {
    emPwa, entregarArquivo, exportarParaAnki, guardadas, importarColecao, lerBackup, motivoDoBackup, nucleo, podeBaixarBackup, podeImportar,
    type Backup, type Backups, type Guardada, type Estado, type EstadoMidia, type ItemSync, type Resumo, type ResultadoSync,
  } from "../lib/nucleo";
  import { camada } from "../lib/voltar";
  import { gravarSom, somLigado, tique } from "../lib/som";
  import { gravarNivelSom, nivelSom, somRetorno, type NivelSom } from "../lib/sons";
  import { movimento, type PrefMovimento } from "../lib/movimento.svelte";
  import { tema, type PrefTema } from "../lib/tema.svelte";
  import { letra, TAMANHO } from "../lib/letra.svelte";
  import { temChaveIa } from "../lib/idioma/ia";
  import { gravarBotoes, lerBotoes, prefLocal, type PrefBotoes } from "../lib/botoes";
  import ChaveIa from "../lib/idioma/ChaveIa.svelte";
  import EnvioFala from "../lib/pratica/EnvioFala.svelte";
  import Habito from "../lib/Habito.svelte";
  import VozGoogle from "../lib/VozGoogle.svelte";
  import ObjetivoForm from "../lib/ObjetivoForm.svelte";
  import { FOCOS, lerObjetivo } from "../lib/objetivo";
  import { ehApp, lerHabito, lerLembrete, type Habito as Hab } from "../lib/habito";
  import { lerLembretePush } from "../lib/lembrete";
  import { emblemaLigado, temEmblema } from "../lib/emblema";
  import Linguas from "../lib/lingua/Linguas.svelte";
  import Importar from "../lib/Importar.svelte";
  import { falar, gravarPrefVoz, idiomasComVoz, lerPrefVoz, listarVozes, nomeDaVoz, temGravador, temVoz, type PrefVoz } from "../lib/voz";

  let { estado, onmudou, onestado, onajuda, secaoInicial }: {
    estado: Estado | null;
    /** abrir direto numa seção (o aviso de sincronização abre a Conta) */
    secaoInicial?: string;
    onmudou: () => void;
    onestado: () => Promise<Estado | null>;
    onajuda?: () => void;
  } = $props();

  let backups = $state<Backup[]>([]);
  /** o total ocupado e o limite deste aparelho (5 no PWA, 30 no app) */
  let infoBackups = $state<Backups | null>(null);
  let midia = $state<EstadoMidia | null>(null);
  let historico = $state<ItemSync[]>([]);
  let resumo = $state<Resumo | null>(null);
  let ocupado = $state<string | null>(null);
  let aviso = $state("");
  let erro = $state("");
  let decisao = $state<ResultadoSync | null>(null);
  let confirmar = $state<string | null>(null);
  /** o backup com as ações à vista */
  let backupAberto = $state<string | null>(null);
  let todosBackups = $state(false);
  let form = $state({ endpoint: "", usuario: "", senha: "" });
  // botões da nota: vai para a configuração da coleção e sincroniza
  let botoes = $state<PrefBotoes>(prefLocal());
  let botoesErro = $state("");
  onMount(() => { lerBotoes().then((p) => (botoes = p)); });
  async function mudarBotoes(mudanca: Partial<PrefBotoes>) {
    botoes = { ...botoes, ...mudanca };
    botoesErro = "";
    try {
      botoes = await gravarBotoes(botoes);
    } catch (e) {
      botoesErro = "Ficou valendo só neste aparelho: a coleção não aceitou a gravação agora.";
      console.error(e);
    }
  }
  // preferências deste aparelho (localStorage; não vão para a coleção)
  let producaoRevelar = $state((() => { try { return localStorage.getItem("ritfer:producao-modo") === "revelar"; } catch { return false; } })());
  let som = $state(somLigado());
  // os sons de retorno da prática (acerto, erro, fim de rodada) e o movimento da interface
  let sonsPratica = $state<NivelSom>(nivelSom());
  function mudarSonsPratica(n: NivelSom) {
    sonsPratica = n;
    gravarNivelSom(n);
    if (n !== "desligado") somRetorno("certo");
  }
  function mudarSom(ligado: boolean) {
    som = ligado;
    gravarSom(ligado);
    if (ligado) ouvirSom();
  }
  // voz dos cartões (texto-para-fala): vozes do sistema, preferência deste aparelho
  let voz = $state<PrefVoz>(lerPrefVoz());
  let vozes = $state<SpeechSynthesisVoice[]>([]);
  let idiomas = $state<string[]>([]);
  onMount(() => { idiomasComVoz().then((l) => (idiomas = l)); });
  onMount(() => { listarVozes().then((v) => {
    // os idiomas mais prováveis primeiro (português e a língua que se estuda), e dentro deles as vozes neurais
    const peso = (x: SpeechSynthesisVoice) =>
      (x.lang.startsWith("pt") ? 0 : x.lang.slice(0, 2) === lingua.id ? 1 : 2) * 10 + (/natural|neural|online|google/i.test(x.name) ? 0 : 1);
    vozes = [...v].sort((a, b) => peso(a) - peso(b) || a.lang.localeCompare(b.lang) || a.name.localeCompare(b.name));
  }); });
  $effect(() => gravarPrefVoz($state.snapshot(voz)));
  const amostra = (lang: string) =>
    lang.startsWith("pt") ? "É assim que o cartão vai soar." : lang.startsWith("es") ? "Así va a sonar la tarjeta."
    : lang.startsWith("fr") ? "Voici comment la carte va sonner." : lang.startsWith("de") ? "So wird die Karte klingen."
    : "This is how the card will sound.";
  function ouvirVoz(uri: string) {
    const v = vozes.find((x) => x.voiceURI === uri);
    if (v) void falar([{ texto: amostra(v.lang), voz: uri }], voz.velocidade);
  }

  function ouvirSom() {
    ([1, 2, 3, 4] as const).forEach((n, i) => tique(n, i * 0.16, true));
  }
  // estados ruins
  let online = $state(navigator.onLine);
  let erroSync = $state<{ rede: boolean; texto: string } | null>(null);
  let erroBackup = $state("");
  let restaurando = $state<Backup | null>(null);
  let segundos = $state(0);
  $effect(() => {
    const ligar = () => (online = true);
    const desligar = () => (online = false);
    addEventListener("online", ligar);
    addEventListener("offline", desligar);
    return () => { removeEventListener("online", ligar); removeEventListener("offline", desligar); };
  });
  // o núcleo atende um pedido por vez, então não há porcentagem para mostrar: só o tempo corrido
  $effect(() => {
    if (ocupado !== "sincronizar" && ocupado !== "completa") return;
    segundos = 0;
    const t = setInterval(() => segundos++, 1000);
    return () => clearInterval(t);
  });
  /** Erros de conexão do rslib (reqwest) e do sistema, em inglês ou português. */
  const ehRede = (t: string) =>
    /network|connect|timed? ?out|dns|resolve|sending request|unreachable|refused|offline|rede|conex|tempo esgotado/i.test(t);

  const quando = new Intl.DateTimeFormat("pt-BR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
  const mb = (b: number) => (b > 0 && b < 0.05 * 2 ** 20 ? "menos de 0,1 MB" : `${(b / 2 ** 20).toFixed(1).replace(".", ",")} MB`);
  const numero = new Intl.NumberFormat("pt-BR");

  async function recarregar() {
    [infoBackups, historico, resumo, midia, listaGuardadas] = await Promise.all([
      nucleo.backupsTudo().catch(() => null),
      nucleo.historicoSync().catch(() => []),
      nucleo.resumo().catch(() => null),
      estado?.servidor ? nucleo.estadoMidia().catch(() => null) : Promise.resolve(null),
      guardadas.listar().then((r) => r.itens).catch(() => []),
    ]);
    backups = infoBackups?.itens ?? [];
  }
  onMount(recarregar);
  // a mídia sincroniza em segundo plano depois da normal: com a Conta aberta, a linha acompanha
  $effect(() => {
    if (!midia?.ativa || secao !== "conta") return;
    const t = setInterval(async () => { midia = await nucleo.estadoMidia().catch(() => null); }, 2000);
    return () => clearInterval(t);
  });

  async function tarefa(nome: string, f: () => Promise<void>) {
    erro = "";
    aviso = "";
    ocupado = nome;
    try {
      await f();
    } catch (e) {
      erro = e instanceof Error ? e.message : String(e);
    } finally {
      ocupado = null;
      await recarregar();
    }
  }

  const entrar = () => tarefa("entrar", async () => {
    await nucleo.entrar(form.endpoint.trim(), form.usuario.trim(), form.senha);
    form.senha = "";
    await onestado();
    aviso = "Servidor configurado neste aparelho.";
  });

  const sair = () => tarefa("sair", async () => {
    await nucleo.sair();
    await onestado();
  });

  const sincronizar = () => tarefa("sincronizar", async () => {
    erroSync = null;
    let r;
    try {
      r = await nucleo.sincronizar();
    } catch (e) {
      const t = e instanceof Error ? e.message : String(e);
      erroSync = { rede: ehRede(t), texto: t };
      return;
    }
    if (r.resultado === "feita") {
      const partes = [];
      if (r.subiram) partes.push(`${r.subiram} ${r.subiram === 1 ? "revisão subiu" : "revisões subiram"}`);
      if (r.desceram) partes.push(`${r.desceram} ${r.desceram === 1 ? "revisão desceu" : "revisões desceram"}`);
      aviso = partes.length ? `Sincronizado: ${partes.join(", ")}.` : "Sincronizado. Nada mudou.";
      if (r.erro_juncao || r.segunda) aviso += " Os ajustes do app sobem na próxima sincronização.";
    } else if (r.resultado === "pede_enviar_tudo" || r.resultado === "pede_receber_tudo") {
      // um lado vazio: não há o que escolher (o núcleo guarda um backup antes)
      await nucleo.sincronizarCompleta(r.resultado === "pede_enviar_tudo" ? "enviar" : "receber");
      aviso = r.resultado === "pede_enviar_tudo" ? "O servidor estava vazio: a coleção deste aparelho foi enviada." : "Este aparelho estava vazio: a coleção do servidor foi recebida.";
    } else {
      decisao = r.resultado;
    }
  });

  const completa = (sentido: "enviar" | "receber") => tarefa("completa", async () => {
    const r = await nucleo.sincronizarCompleta(sentido);
    decisao = null;
    aviso = "Sincronização completa feita. O backup de antes está na lista de backups.";
  });

  // Levar para o Anki: a coleção inteira, com o histórico, num arquivo fora da lista de backups
  // (não ocupa espaço depois de entregue). São dois toques porque o iPhone só abre a folha de
  // compartilhar logo depois de um toque; os bytes esperam aqui, fora do $state (não viram proxy).
  let paraAnki = $state<{ nome: string; bytes: number } | null>(null);
  let bytesParaAnki: Uint8Array | null = null;
  const prepararParaAnki = () => tarefa("anki", async () => {
    const r = await exportarParaAnki();
    bytesParaAnki = r.dados;
    paraAnki = { nome: r.nome, bytes: r.dados.byteLength };
  });
  function largarParaAnki() {
    paraAnki = null;
    bytesParaAnki = null;
  }
  async function salvarParaAnki() {
    if (!paraAnki || !bytesParaAnki) return;
    try {
      if ((await entregarArquivo(bytesParaAnki, paraAnki.nome)) === "salvo") {
        largarParaAnki();
        aviso = "Arquivo entregue. No Anki do computador: Arquivo, Importar.";
      }
    } catch (e) {
      erro = e instanceof Error ? e.message : String(e);
    }
  }
  // Baixar um backup: no PWA ele está num banco próprio do IndexedDB e a leitura é assíncrona;
  // como no Levar para o Anki, um toque lê e outro entrega (a folha de compartilhar do iPhone).
  let baixando = $state<{ nome: string; bytes: number } | null>(null);
  let bytesBaixando: Uint8Array | null = null;
  let lendo = $state<string | null>(null);
  const prepararBaixar = (b: Backup) => tarefa("baixar", async () => {
    lendo = b.nome;
    try {
      bytesBaixando = await lerBackup(b.nome);
      baixando = { nome: b.nome, bytes: bytesBaixando.byteLength };
    } finally {
      lendo = null;
    }
  });
  function largarBaixar() {
    baixando = null;
    bytesBaixando = null;
  }
  async function salvarBackup() {
    if (!baixando || !bytesBaixando) return;
    try {
      if ((await entregarArquivo(bytesBaixando, baixando.nome)) === "salvo") largarBaixar();
    } catch (e) {
      erro = e instanceof Error ? e.message : String(e);
    }
  }

  // a coleção que não abriu e ficou guardada de lado quando a tela de falha restaurou um backup:
  // ocupa espaço (e, no PWA, memória a cada abertura) até ser apagada aqui
  let listaGuardadas = $state<Guardada[]>([]);
  let apagandoGuardada = $state<string | null>(null);
  const quandoSeg = new Intl.DateTimeFormat("pt-BR", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", second: "2-digit" });
  const apagarGuardada = (g: Guardada) => tarefa("guardada", async () => {
    const r = await guardadas.apagar(g.carimbo);
    apagandoGuardada = null;
    aviso = `Coleção guardada apagada (${mb(r.bytes)} liberados).`;
  });
  function baixarGuardada(g: Guardada) {
    erro = "";
    // sem await antes: o .zip é montado na hora, dentro do toque
    guardadas.baixar(g).catch((e) => (erro = e instanceof Error ? e.message : String(e)));
  }

  const dicaBackups = $derived(
    "Cópias completas, com mídia, no formato do Anki (.colpkg), guardadas na pasta do app neste aparelho. " +
    `O Ritfer guarda as ${infoBackups?.limite ?? 30} mais recentes` +
    (infoBackups?.teto_bytes ? `, até ${mb(infoBackups.teto_bytes)} somadas` : "") +
    ", e faz uma antes de cada troca de coleção.");
  let apagando = $state<string | null>(null);
  const apagar = (b: Backup) => tarefa("apagar", async () => {
    await nucleo.backupApagar(b.nome);
    apagando = null;
    aviso = `Backup apagado (${mb(b.bytes)} liberados).`;
  });

  const criarBackup = () => tarefa("backup", async () => {
    erroBackup = "";
    try {
      const r = await nucleo.backupCriar();
      aviso = `Backup criado (${mb(r.bytes)}).`;
    } catch (e) {
      erroBackup = e instanceof Error ? e.message : String(e);
    }
  });

  /** o que volta de um backup que também tem a prática: os cartões, as palavras e exercícios, ou os dois */
  let voltaCartoes = $state(true);
  let voltaPratica = $state(true);
  const restaurar = (b: Backup) => tarefa("restaurar", async () => {
    const cartoes = !b.pratica || voltaCartoes, pratica = !!b.pratica && voltaPratica;
    restaurando = b;
    let juntou = "";
    try {
      // a prática primeiro: restaurar os cartões cria outro backup, e o limite pode tirar este da lista
      if (pratica) {
        const n = await nucleo.backupRestaurarPratica(b.nome);
        const total = n ? n.eventos + n.erros + n.candidatos + n.valores : 0;
        juntou = total ? "Palavras e exercícios do backup juntados aos deste aparelho." : "As palavras e os exercícios deste backup já estavam aqui.";
      }
      if (cartoes) await nucleo.backupRestaurar(b.nome);
    } finally {
      restaurando = null;
    }
    confirmar = null;
    aviso = [cartoes && "Coleção restaurada. A versão de antes ficou guardada como backup.", juntou].filter(Boolean).join(" ");
    // só a prática: a coleção é a mesma, e a pessoa fica aqui para ler o aviso
    if (cartoes) onmudou();
  });

  let seletor = $state<HTMLInputElement>();
  const importar = (arquivo?: File) => tarefa("importar", async () => {
    if (estado?.aberta) await nucleo.backupCriar();
    const r = await importarColecao(arquivo);
    if (!r.cancelado) onmudou();
  });

  // o estado em uma linha, antes de qualquer formulário
  const relativo = new Intl.RelativeTimeFormat("pt-BR", { numeric: "auto" });
  function haQuanto(ms: number): string {
    const s = (ms - Date.now()) / 1000;
    if (s > -60) return "agora há pouco";
    if (s > -3600) return relativo.format(Math.round(s / 60), "minute");
    if (s > -86400) return relativo.format(Math.round(s / 3600), "hour");
    return relativo.format(Math.round(s / 86400), "day");
  }
  const ultimaBoa = $derived(historico.find((i) => i.resultado === "feita") ?? null);
  const estadoSync = $derived.by(() => {
    if (!estado?.servidor) return { texto: "Desligada", ruim: false };
    if (!online) return { texto: "Sem internet", ruim: true };
    const ultima = historico[0];
    if (!ultima) return { texto: "Ainda não sincronizou", ruim: false };
    if (ultima.resultado === "erro") return { texto: `Falhou ${haQuanto(ultima.quando_ms)}`, ruim: true };
    if (ultima.resultado !== "feita") return { texto: "Esperando a sua decisão", ruim: true };
    return { texto: `Feita ${haQuanto(ultima.quando_ms)}`, ruim: false };
  });


  const nomeDoTipo = { normal: "Normal", "completa-enviar": "Completa, enviou", "completa-receber": "Completa, recebeu" } as const;
  function descrever(i: ItemSync): string {
    // a mensagem do Anki pode trazer o erro da biblioteca de rede, em inglês: na lista fica só o resumo
    if (i.resultado === "erro") return ehRede(i.erro ?? "") ? "Falhou: o servidor não respondeu" : "Falhou: veja o detalhe ao sincronizar de novo";
    if (i.resultado === "pede_completa" || i.resultado.startsWith("pede_")) return "Parou: o servidor pediu sincronização completa";
    if (i.tipo !== "normal") return i.snapshot ? "Com backup antes" : "";
    const p = [];
    if (i.subiram) p.push(`${i.subiram} subiram`);
    if (i.desceram) p.push(`${i.desceram} desceram`);
    if (i.juncao?.length) p.push(`${i.juncao.length} ajuste do app reaplicado`);
    return p.length ? p.join(", ") : "Nada mudou";
  }

  // as seções: um menu à esquerda (no celular, uma lista que abre cada seção) e uma seção por vez.
  // A busca procura no nome e nas palavras de cada uma.
  // "Objetivo e metas" virou três seções curtas (rodada 13, 22/12/2026): objetivo, metas e lembretes
  type Secao = "aparencia" | "conta" | "estudo" | "voz" | "objetivo" | "metas" | "lembretes" | "ia" | "dados" | "privacidade";
  const SECOES: { id: Secao; rotulo: string; palavras: string }[] = [
    { id: "conta", rotulo: "Conta e sincronização", palavras: "ankiweb sincronizar sincronização login entrar senha servidor conta e-mail nuvem completa" },
    { id: "aparencia", rotulo: "Aparência", palavras: "tema claro escuro automático cor noite letra fonte tamanho maior menor zoom cartão movimento animação reduzir" },
    { id: "estudo", rotulo: "Estudo", palavras: "botões resposta quatro dois revelar digitar som batida sons prática retenção fsrs" },
    { id: "voz", rotulo: "Voz e áudio", palavras: "voz leitura ler em voz alta velocidade gravador fala google línguas espanhol inglês áudio sem internet baixar offline pacotes tts" },
    { id: "objetivo", rotulo: "Objetivo", palavras: "objetivo nome chamado foco nível minutos língua inglês ler ouvir falar escrever por que motivo quando onde" },
    { id: "metas", rotulo: "Metas e sequência", palavras: "hábito meta mínima semana sequência dias seguidos recorde folga descanso dias leves data prova plano" },
    { id: "lembretes", rotulo: "Lembretes", palavras: "lembrete noite aviso push notificação ícone número calendário ics windows hora" },
    { id: "ia", rotulo: "Inteligência artificial", palavras: "ia groq chave inteligência artificial explicar conversa" },
    { id: "dados", rotulo: "Dados e backups", palavras: "backup restaurar importar exportar baixar levar anki colpkg coleção cópia trocar histórico" },
    { id: "privacidade", rotulo: "Privacidade", palavras: "privacidade dados sai aparelho rastreador exportar" },
  ];
  const semAcento = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  let busca = $state("");
  const inicial = untrack(() => secaoInicial);
  let secao = $state<Secao>(SECOES.some((x) => x.id === inicial) ? (inicial as Secao) : "conta");
  /** no celular: a lista de seções ou uma seção aberta */
  let secaoAberta = $state(!!inicial);
  // o estado de verdade nas três seções do hábito, relido ao voltar para a lista
  let habitoResumo = $state<Hab | null>(null);
  let versaoResumo = $state(0);
  const relerResumo = () => { versaoResumo++; lerHabito().then((h) => (habitoResumo = h)).catch(() => {}); };
  onMount(relerResumo);
  const resumoHabito = $derived.by(() => {
    void versaoResumo;
    const o = lerObjetivo();
    const p = lerLembretePush();
    const l = lerLembrete();
    const h = habitoResumo;
    return {
      // sem objetivo gravado, o formulário mostra o padrão (um pouco de tudo, 10 min): o resumo diz o mesmo
      objetivo: { texto: `${FOCOS.find((f) => f.id === (o?.foco ?? "tudo"))?.rotulo ?? "Um pouco de tudo"}, ${o?.minutos ?? 10} min por dia` },
      metas: { texto: h ? `${h.meta} ${h.meta === 1 ? "cartão" : "cartões"} por dia, ${h.semana ?? 4} ${(h.semana ?? 4) === 1 ? "dia" : "dias"} por semana` : "" },
      lembretes: { texto: p.ligado ? `À noite, às ${p.hora}` : ehApp() && l.ligado ? `Às ${l.hora}, neste aparelho` : temEmblema() && emblemaLigado() ? "Número no ícone do app" : "Desligados" },
    };
  });
  const resumoSecao = $derived<Record<string, { texto: string; ruim?: boolean }>>({
    conta: estado?.servidor ? { texto: estadoSync.texto, ruim: estadoSync.ruim } : { texto: "Desligada" },
    aparencia: { texto: `${{ sistema: "Tema do aparelho", escuro: "Tema escuro", claro: "Tema claro" }[tema.pref]}, letra ${letra.tamanho}%` },
    estudo: { texto: botoes.modo === "dois" ? "Dois botões de resposta" : "Quatro botões de resposta" },
    voz: { texto: voz.automatica ? "Lê os cartões em voz alta" : "Leitura em voz alta desligada" },
    ...resumoHabito,
    ia: { texto: temChaveIa() ? "Ligada, com a sua chave" : "Desligada" },
    privacidade: { texto: "O que sai deste aparelho" },
    dados: { texto: backups[0] ? `Último backup ${haQuanto(backups[0].quando_ms)}` : "Nenhum backup ainda" },
  });
  const secoesVisiveis = $derived.by(() => {
    const q = semAcento(busca.trim());
    return SECOES.filter((x) => !q || semAcento(`${x.rotulo} ${x.palavras}`).includes(q))
      .map((x) => ({ ...x, resumo: resumoSecao[x.id]?.texto ?? "", ruim: resumoSecao[x.id]?.ruim ?? false }));
  });
  /** Voz e áudio: a Voz do Google e o áudio sem internet abrem numa página própria (07-13) */
  let subVoz = $state<"google" | "offline" | null>(null);
  const SUBVOZ = { google: "Voz do Google", offline: "Línguas neste aparelho" } as const;
  function abrir(id: Secao) {
    // o aviso de uma seção não segue para a outra
    if (id !== secao) { aviso = ""; erro = ""; }
    secao = id;
    secaoAberta = true;
    subVoz = null;
    relerResumo();
    scrollTo(0, 0);
  }
  function abrirSubVoz(id: "google" | "offline") {
    subVoz = id;
    scrollTo(0, 0);
  }
  // no celular, com uma seção aberta, o título é o da seção, e o voltar leva um nível acima (07-16)
  const tituloAberto = $derived(subVoz ? SUBVOZ[subVoz] : SECOES.find((x) => x.id === secao)?.rotulo ?? "Ajustes");
  // no celular, o voltar do sistema sobe um nível, como o botão (no computador o menu fica à vista)
  const estreito = () => !matchMedia("(min-width: 68.75em)").matches;
  $effect(() => (secaoAberta && !inicial && estreito() ? camada(() => { if (secaoAberta && !subVoz) voltarUmNivel(); }) : undefined));
  $effect(() => (subVoz && estreito() ? camada(() => { if (subVoz) voltarUmNivel(); }) : undefined));
  function voltarUmNivel() {
    if (subVoz) subVoz = null;
    else secaoAberta = false;
    relerResumo();
    scrollTo(0, 0);
  }
</script>

<div class="v-pagina v-ajustes dados" class:secao-aberta={secaoAberta}>
  {#if secaoAberta}
    <button class="v-voltar so-celular" onclick={voltarUmNivel}><Icone nome="voltar" tamanho={20} />{subVoz ? "Voz e áudio" : "Ajustes"}</button>
  {/if}
  <h1 tabindex="-1"><span class="titulo-geral">Ajustes</span><span class="titulo-aberto">{tituloAberto}</span></h1>


  <div class="ajustes" class:aberto={secaoAberta}>
  <nav class="menu" aria-label="Seções dos ajustes e ajuda">
    <input class="v-busca" type="search" placeholder="Buscar um ajuste" aria-label="Buscar um ajuste" bind:value={busca} />
    <ul>
      {#each secoesVisiveis as x (x.id)}
        <li><button class:ativa={secao === x.id} aria-current={secao === x.id ? "page" : undefined} onclick={() => abrir(x.id)}>
          <span class="rotulo">{x.rotulo}{#if x.resumo}<em class="resumo" class:ruim={x.ruim}>{x.resumo}</em>{/if}</span><Icone nome="seta" tamanho={18} />
        </button></li>
      {/each}
      <!-- no computador, a Ajuda está na lateral -->
      {#if onajuda && (!busca.trim() || "ajuda atalhos dúvidas".includes(busca.trim().toLowerCase()))}
        <li class="so-celular"><button data-tela="ajuda" onclick={onajuda}><span class="rotulo">Ajuda</span><Icone nome="seta" tamanho={18} /></button></li>
      {/if}
    </ul>
    {#if !secoesVisiveis.length}<p class="nota">Nenhum ajuste com “{busca}”. Procure também na Ajuda.</p>{/if}
  </nav>
  <div class="conteudo">
  <!-- o resultado de uma ação fica junto da seção em que ela aconteceu (no computador, ao lado do menu) -->
  {#if aviso}<p class="aviso" role="status" in:fly={{ y: 6, duration: 240 }}>{aviso}</p>{/if}
  {#if erro}<p class="erro" role="alert">{erro}</p>{/if}
  <div class="secoes">
  {#if secao === "conta"}
  <section class="bloco" aria-labelledby="t-sync">
    <h2 id="t-sync" class="repete">Conta e sincronização</h2>
    {#if estado?.servidor}
      <p class="linha-estado">
        Sincroniza com {#if estado.servidor.endpoint}<strong>{estado.servidor.endpoint}</strong>{:else}o <strong>AnkiWeb</strong>{/if}
        como <strong>{estado.servidor.usuario}</strong>.
      </p>
      {#if midia && midia.estado !== "parada"}
        <p class="nota midia" class:ruim={midia.estado === "erro"} role="status">
          Mídia: {midia.estado === "sincronizando" ? "sincronizando…" : midia.estado === "em_dia" ? "em dia" : "a última sincronização falhou"}
        </p>
        {#if midia.estado === "erro" && midia.erro}
          <details class="tecnico"><summary>Detalhe técnico</summary><p>{midia.erro}</p></details>
        {/if}
      {/if}
      {#if !online}
        <!-- sem internet não é falha: aviso neutro -->
        <div class="quadro" role="status">
          <strong>Este aparelho está sem internet.</strong>
          <p>Estudar continua normal: as respostas ficam guardadas aqui e sobem na próxima sincronização,
            quando a conexão voltar.</p>
        </div>
      {:else if ocupado === "sincronizar" || ocupado === "completa"}
        <div class="quadro" role="status" aria-live="polite">
          <strong>Sincronizando com o servidor…</strong>
          <div class="indeterminada" aria-hidden="true"><span></span></div>
          <p>Trocando revisões, notas e mídia. Não feche o app até terminar.
            <span class="tempo">{segundos} s</span></p>
        </div>
      {:else if erroSync}
        <div class="quadro ruim" role="alert">
          <strong>{erroSync.rede ? "O servidor não respondeu." : "A sincronização não terminou."}</strong>
          <p>
            {erroSync.rede
              ? "Pode ser a internet ou o servidor fora do ar. Nada se perdeu: as revisões deste aparelho continuam aqui e sobem quando der certo."
              : "Nada se perdeu: as revisões deste aparelho continuam aqui. Se o erro voltar, crie um backup antes de tentar de novo."}
          </p>
          <details class="tecnico"><summary>Detalhe técnico</summary><p>{erroSync.texto}</p></details>
          <p class="motivo">
            {ultimaBoa ? `A última sincronização que deu certo foi em ${quando.format(new Date(ultimaBoa.quando_ms))}.` : "Este aparelho ainda não sincronizou nenhuma vez."}
          </p>
        </div>
      {/if}
      <!-- com a decisão aberta, ela é o assunto da tela -->
      {#if !decisao}
      <div class="acoes">
        <button class="primario" onclick={sincronizar} disabled={!!ocupado || !online}>
          {ocupado === "sincronizar" ? "Sincronizando…" : erroSync ? "Tentar de novo" : "Sincronizar agora"}
        </button>
        <button onclick={sair} disabled={!!ocupado}>Esquecer este servidor</button>
      </div>
      {/if}
    {:else}
      <p class="linha-estado">Entre com a sua conta do <strong>AnkiWeb</strong> (a mesma do Anki e do AnkiDroid) para estudar
        também em outros aparelhos.</p>
      <form class="login" onsubmit={(e) => { e.preventDefault(); entrar(); }}>
        <!-- no PWA a conexão passa pelo retransmissor, que só fala com o AnkiWeb (06-18) -->
        {#if !emPwa}<label>Servidor<input bind:value={form.endpoint} placeholder="AnkiWeb" autocomplete="url" title="Deixe em branco para usar o AnkiWeb. Para um servidor próprio, escreva o endereço dele." /></label>{/if}
        <label>E-mail da conta<input bind:value={form.usuario} autocomplete="username" required /></label>
        <label>Senha<input bind:value={form.senha} type="password" autocomplete="current-password" required /></label>
        <button class="botao principal" disabled={!!ocupado}>{ocupado === "entrar" ? "Entrando…" : "Entrar"}</button>
        <p class="nota">A senha não fica gravada: o aparelho guarda só a chave de sessão do servidor.</p>
      </form>
    {/if}

    {#if decisao}
      <div class="decisao" role="alertdialog" aria-labelledby="t-decisao" in:fly={{ y: 10, duration: 360, easing: quintOut }}>
        <h3 id="t-decisao">Qual versão da coleção fica?</h3>
        <p>
          {#if decisao === "pede_enviar_tudo"}
            O servidor ainda não tem a coleção, então este aparelho a envia inteira.
          {:else if decisao === "pede_receber_tudo"}
            Este aparelho está vazio, então recebe a coleção inteira do servidor.
          {:else}
            Este aparelho e o servidor mudaram de um jeito que o Anki não sabe juntar: um vai substituir o outro inteiro.
          {/if}
          Antes, o Ritfer guarda um backup deste aparelho; dá para voltar atrás em Dados e backups.
        </p>
        {#if resumo}
          <p class="lado">
            Este aparelho: <strong>{numero.format(resumo.cartoes)}</strong> cartões,
            {#if resumo.dias_sem_estudar === 0}última revisão hoje.{:else if resumo.dias_sem_estudar === 1}última revisão ontem.{:else if resumo.dias_sem_estudar}última revisão há {resumo.dias_sem_estudar} dias.{:else}nenhuma revisão.{/if}
          </p>
        {/if}
        <div class="escolhas">
          <button onclick={() => completa("enviar")} disabled={decisao === "pede_receber_tudo" || !!ocupado}>
            <strong>Manter este aparelho</strong>
            <span>O servidor e os outros aparelhos ficam iguais a este. Escolha se você estudou aqui por último.</span>
          </button>
          <button onclick={() => completa("receber")} disabled={decisao === "pede_enviar_tudo" || !!ocupado}>
            <strong>Manter o servidor</strong>
            <span>Este aparelho fica igual ao servidor. Escolha se você estudou em outro aparelho por último.</span>
          </button>
        </div>
        <button class="discreto" onclick={() => (decisao = null)}>Decidir depois</button>
      </div>
    {/if}

    {#if historico.length}
      <h3 class="titulo-lista">Sincronizações deste aparelho</h3>
      <ul class="lista">
        {#each historico.slice(0, 8) as i (i.quando_ms)}
          <li>
            <span class="quando">{quando.format(new Date(i.quando_ms))}</span>
            <span class="tipo" class:ruim={i.resultado === "erro"}>{nomeDoTipo[i.tipo] ?? i.tipo}</span>
            <span class="detalhe">{descrever(i)}</span>
          </li>
        {/each}
      </ul>
    {/if}
  </section>
  {/if}

  {#if secao === "dados"}
  {#if podeBaixarBackup}
  <section class="bloco" aria-labelledby="t-levar">
    <h2 id="t-levar" class="com-dica">Levar para o Anki <Dica rotulo="O que vai no arquivo" texto="A coleção inteira no formato do próprio Anki (.colpkg): cartões, todo o histórico de revisões, o agendamento de cada cartão, as opções dos baralhos e a mídia. Abre no Anki 2.1.50 ou mais novo, no computador ou no AnkiDroid." /></h2>
    <p class="linha-estado">Seus cartões com todo o histórico de revisões, num arquivo que o Anki importa. Ao importar, a coleção do Anki é trocada por esta; ele guarda um backup da anterior.</p>
    <div class="acoes">
      {#if paraAnki}
        <button class="primario" onclick={salvarParaAnki}>Salvar o arquivo ({mb(paraAnki.bytes)})</button>
        <button class="discreto" onclick={largarParaAnki}>Cancelar</button>
      {:else}
        <button class="primario" onclick={prepararParaAnki} disabled={!!ocupado || !estado?.aberta}>
          {ocupado === "anki" ? "Preparando o arquivo…" : "Preparar o arquivo"}
        </button>
      {/if}
    </div>
  </section>
  {/if}
  <section class="bloco" aria-labelledby="t-backups">
    <h2 id="t-backups" class="com-dica">Backups neste aparelho <Dica rotulo="Sobre os backups" texto={dicaBackups} /></h2>
    <p class="linha-estado">Cópias completas da coleção. Não sobem para o AnkiWeb.</p>
    {#if erroBackup}
      <div class="quadro ruim" role="alert">
        <strong>O backup não foi criado.</strong>
        <p>A coleção não mudou, e os backups anteriores continuam guardados. Se o disco estiver cheio,
          libere espaço e tente de novo.</p>
        <details class="tecnico"><summary>Detalhe técnico</summary><p>{erroBackup}</p></details>
      </div>
    {/if}
    <div class="acoes">
      <button class="primario" onclick={criarBackup} disabled={!!ocupado || !estado?.aberta}>
        {ocupado === "backup" ? "Criando backup…" : erroBackup ? "Tentar de novo" : "Criar backup agora"}
      </button>
    </div>
    {#if backups.length}
      {#if infoBackups?.total_bytes != null}<p class="nota">{backups.length} {backups.length === 1 ? "backup ocupa" : "backups ocupam"} {mb(infoBackups.total_bytes)} neste aparelho.</p>{/if}
      <ul class="lista">
        {#each todosBackups ? backups : backups.slice(0, 5) as b (b.nome)}
          <li class="backup">
            <button class="abre-backup" title={b.nome} aria-expanded={backupAberto === b.nome} onclick={() => { backupAberto = backupAberto === b.nome ? null : b.nome; confirmar = apagando = null; }}>
              <span class="quando">{quando.format(new Date(b.quando_ms))}<em>{motivoDoBackup(b.nome)}</em></span>
              <span class="tipo">{mb(b.bytes)}</span><Icone nome="seta" tamanho={18} /></button>
            {#if backupAberto !== b.nome}
              <!-- fechada -->
            {:else if baixando?.nome === b.nome}
              <span class="confirmar">
                <button class="primario" onclick={salvarBackup}>Salvar o arquivo</button>
                <button class="discreto" onclick={largarBaixar}>Cancelar</button>
              </span>
            {:else if confirmar === b.nome}
              {#if b.pratica}
                <fieldset class="o-que-volta">
                  <legend>O que restaurar</legend>
                  <label><input type="checkbox" bind:checked={voltaCartoes} />Cartões</label>
                  <label><input type="checkbox" bind:checked={voltaPratica} />Palavras e exercícios</label>
                </fieldset>
              {/if}
              <span class="confirmar">
                <button class="perigo" onclick={() => restaurar(b)} disabled={!!ocupado || (!!b.pratica && !voltaCartoes && !voltaPratica)}>Restaurar mesmo</button>
                <button class="discreto" onclick={() => (confirmar = null)}>Cancelar</button>
              </span>
            {:else if apagando === b.nome}
              <span class="confirmar">
                <button class="perigo" onclick={() => apagar(b)} disabled={!!ocupado}>Apagar mesmo</button>
                <button class="discreto" onclick={() => (apagando = null)}>Cancelar</button>
              </span>
            {:else}
              <span class="linha-acoes">
                {#if podeBaixarBackup}<button class="discreto" onclick={() => { largarBaixar(); prepararBaixar(b); }} disabled={!!ocupado}>{lendo === b.nome ? "Lendo…" : "Baixar"}</button>{/if}
                <button class="discreto" onclick={() => { apagando = null; confirmar = b.nome; voltaCartoes = voltaPratica = true; requestAnimationFrame(() => document.querySelector<HTMLButtonElement>(".confirmar .discreto")?.focus()); }} disabled={!!ocupado}>Restaurar</button>
                <button class="discreto" onclick={() => { confirmar = null; apagando = b.nome; requestAnimationFrame(() => document.querySelector<HTMLButtonElement>(".confirmar .discreto")?.focus()); }} disabled={!!ocupado}>Apagar</button>
              </span>
            {/if}
            {#if confirmar === b.nome}
              <p class="o-que-muda" in:fly={{ y: -4, duration: 180 }}>
                {#if !b.pratica || voltaCartoes}A coleção deste aparelho{#if resumo}{" "}({numero.format(resumo.cartoes)} cartões){/if} será trocada pela deste backup,
                de {quando.format(new Date(b.quando_ms))}. Antes, o Ritfer guarda um backup da atual.{/if}
                {#if b.pratica && voltaPratica}As palavras e os exercícios do backup se juntam aos daqui; nada se perde.{/if}
              </p>
            {:else if apagando === b.nome}
              <p class="o-que-muda" in:fly={{ y: -4, duration: 180 }}>
                O backup de {quando.format(new Date(b.quando_ms))} sai deste aparelho e libera {mb(b.bytes)}. Não dá para desfazer.
              </p>
            {/if}
          </li>
        {/each}
      </ul>
      {#if backups.length > 5}
        <button class="discreto mais-backups" onclick={() => (todosBackups = !todosBackups)} aria-expanded={todosBackups}>
          {todosBackups ? "Mostrar só os 5 mais recentes" : `Mostrar todos (${backups.length})`}
        </button>
      {/if}
    {:else}
      <p class="nota">Nenhum backup ainda.</p>
    {/if}
    {#if listaGuardadas.length}
      <h3 class="titulo-lista com-dica">Coleção que não abriu <Dica rotulo="O que é" texto="Quando a coleção deste aparelho não abriu e você restaurou um backup, a que não abria ficou guardada aqui, com outro nome, para nada se perder. Se o app está funcionando bem, pode apagar." /></h3>
      <ul class="lista">
        {#each listaGuardadas as g (g.carimbo)}
          <li>
            <span class="quando">{quandoSeg.format(new Date(g.quando_ms))}</span>
            <span class="tipo">{mb(g.bytes)}</span>
            <span class="detalhe">Guardada de lado</span>
            {#if apagandoGuardada === g.carimbo}
              <span class="confirmar">
                <button class="perigo" onclick={() => apagarGuardada(g)} disabled={!!ocupado}>Apagar mesmo</button>
                <button class="discreto" onclick={() => (apagandoGuardada = null)}>Cancelar</button>
              </span>
              <p class="o-que-muda" in:fly={{ y: -4, duration: 180 }}>
                A coleção guardada de {quandoSeg.format(new Date(g.quando_ms))} sai deste aparelho e libera {mb(g.bytes)}. Não dá para desfazer.
              </p>
            {:else}
              <span class="linha-acoes">
                {#if podeBaixarBackup}<button class="discreto" onclick={() => baixarGuardada(g)} disabled={!!ocupado}>Baixar</button>{/if}
                <button class="discreto" onclick={() => (apagandoGuardada = g.carimbo)} disabled={!!ocupado}>Apagar</button>
              </span>
            {/if}
          </li>
        {/each}
      </ul>
    {/if}
  </section>
  {/if}



  {#if secao === "privacidade"}
  <section class="bloco" aria-labelledby="t-privacidade">
    <h2 id="t-privacidade" class="repete">O que sai deste aparelho</h2>
    <!-- o que sai e para onde, uma frase curta por item; como levar a prática a outro aparelho fica
         na Ajuda (rodada 12, 22/12/2026) -->
    <p class="nota">Sem conta, anúncio ou rastreador. Cartões, prática e gravações ficam neste aparelho. Só sai algo quando você usa:</p>
    <ul class="privacidade">
      <li><strong>Sincronizar</strong>: a coleção vai para o AnkiWeb (ou o seu servidor), como no Anki.</li>
      <li><strong>IA</strong>: a frase ou o texto da pergunta vai para o Groq, com a sua chave.</li>
      <EnvioFala />
      <li><strong>Voz do Google</strong>: o texto do cartão vira áudio no serviço do Google.</li>
      <li><strong>Lembrete à noite</strong>: um servidor do Ritfer guarda o endereço de aviso, a hora e o último dia com estudo, nada dos cartões. Desligar apaga.</li>
      <li><strong>Links</strong> (YouGlish, Forvo, a fonte de um texto): o navegador leva a palavra pesquisada.</li>
      <li><strong>Exportar</strong> e <strong>backups</strong>: viram arquivos neste aparelho.</li>
    </ul>
    <p class="nota">A prática das línguas fica neste aparelho; só os dias em que houve prática sincronizam.</p>
  </section>
  {/if}

  {#if secao === "dados"}
  <section class="bloco" aria-labelledby="t-colecao">
    <h2 id="t-colecao">Coleção</h2>
    <p class="linha-estado">Um baralho (.apkg) ou uma planilha (CSV) entra junto com os seus cartões. Um backup do Anki (.colpkg) troca a coleção; antes, o Ritfer guarda uma cópia da atual.</p>
    <div class="acoes">
      <Importar onmudou={() => { void onestado(); void recarregar(); }} desligado={!!ocupado || !estado?.aberta} />
      <button onclick={() => (emPwa ? seletor?.click() : importar())} disabled={!!ocupado || !podeImportar}>
        {ocupado === "importar" ? "Importando…" : "Importar backup do Anki"}
      </button>
      <input bind:this={seletor} type="file" accept=".colpkg" hidden
        onchange={(e) => { const f = e.currentTarget.files?.[0]; if (f) importar(f); e.currentTarget.value = ""; }} />
    </div>
    {#if !podeImportar}<p class="nota">Importar um backup só funciona no app instalado.</p>{/if}
  </section>
  {/if}


  {#if secao === "objetivo"}
  <section class="bloco" aria-labelledby="t-objetivo">
    <h2 id="t-objetivo" class="repete">Objetivo</h2>
    <ObjetivoForm naHora />
  </section>
  <Habito parte="objetivo" />
  {/if}

  {#if secao === "aparencia"}
  <section class="bloco" aria-labelledby="t-aparencia">
    <h2 id="t-aparencia" class="so-leitor">Aparência</h2>
    <!-- a amostra: um cartão com o tema, a letra e o tamanho escolhidos -->
    <div class="amostra" class:modelo={!letra.ritfer} style:--escala={letra.tamanho / 100} aria-hidden="true"><p>Onde está a <b>vela</b>?</p></div>
    <h3 class="titulo-lista primeiro">Tema</h3>
    <div class="v-seg" role="radiogroup" aria-label="Tema">{#each [["sistema", "Automático"], ["escuro", "Escuro"], ["claro", "Claro"]] as [v, rot] (v)}<button role="radio" aria-checked={tema.pref === v} onclick={() => (tema.pref = v as PrefTema)}>{rot}</button>{/each}</div>
    <p class="nota">Automático segue o aparelho. A escolha vale também dentro dos cartões.</p>
    <h3 class="titulo-lista">Letra dos cartões</h3>
    <div class="tamanho">
      <label class="v-faixa-valor" for="letra-tamanho"><span>Tamanho</span><output>{letra.tamanho}%</output></label>
      <input id="letra-tamanho" type="range" min={TAMANHO.min} max={TAMANHO.max} step={TAMANHO.passo} value={letra.tamanho}
        style:--p="{((letra.tamanho - TAMANHO.min) / (TAMANHO.max - TAMANHO.min)) * 100}%" aria-valuetext="{letra.tamanho}%"
        oninput={(e) => (letra.tamanho = Number(e.currentTarget.value))} />
      <p class="v-pontas" aria-hidden="true"><span>Menor</span><span>Maior</span></p>
    </div>
    <div class="preferencia">
      <label class="chave">
        <input type="checkbox" role="switch" checked={letra.ritfer} onchange={(e) => (letra.ritfer = e.currentTarget.checked)} />
        <span class="trilho" aria-hidden="true"><span></span></span>
        <span class="texto">
          <strong>Usar a letra do Ritfer</strong>
          <span>Só nos cartões com o visual padrão do Anki.</span>
        </span>
      </label>
    </div>
    <h3 class="titulo-lista">Movimento</h3>
    <div class="v-seg" role="radiogroup" aria-label="Movimento">{#each [["sistema", "Automático"], ["reduzido", "Reduzido"], ["completo", "Completo"]] as [v, rot] (v)}<button role="radio" aria-checked={movimento.pref === v} onclick={() => (movimento.pref = v as PrefMovimento)}>{rot}</button>{/each}</div>
    <p class="nota">Reduzido troca deslizes por cortes, sem perder nenhuma informação.</p>
  </section>
  {/if}

  {#if secao === "estudo"}
  <section class="bloco" aria-labelledby="t-preferencias">
    <h2 id="t-preferencias" class="repete">Estudo</h2>

    <h3 class="titulo-lista com-dica" id="t-botoes">Botões de resposta <Dica rotulo="Onde vale" texto="Esta escolha vai com a coleção e sincroniza com os outros aparelhos." /></h3>
    <div class="botoes-nota" role="radiogroup" aria-labelledby="t-botoes">
      <label class="opcao" class:marcada={botoes.modo === "quatro"}>
        <input type="radio" name="modo-botoes" checked={botoes.modo === "quatro"} onchange={() => mudarBotoes({ modo: "quatro" })} />
        <span><strong>Quatro botões</strong><span>De novo, Difícil, Bom e Fácil.</span></span>
      </label>
      <label class="opcao" class:marcada={botoes.modo === "dois"}>
        <input type="radio" name="modo-botoes" checked={botoes.modo === "dois"} onchange={() => mudarBotoes({ modo: "dois" })} />
        <span><strong>Dois botões</strong><span>Não lembrei e Lembrei.</span></span>
      </label>
    </div>
    {#if botoes.modo === "dois"}
      <div class="pares">
        <label>
          <span>Não lembrei</span>
          <select value={String(botoes.negativo)} onchange={(e) => mudarBotoes({ negativo: Number(e.currentTarget.value) as 1 | 2 })}>
            <option value="1">De novo</option>
            <option value="2">Difícil</option>
          </select>
        </label>
        <label>
          <span>Lembrei</span>
          <select value={String(botoes.positivo)} onchange={(e) => mudarBotoes({ positivo: Number(e.currentTarget.value) as 3 | 4 })}>
            <option value="3">Bom</option>
            <option value="4">Fácil</option>
          </select>
        </label>
      </div>
      {#if botoes.negativo === 2}
        <p class="nota aviso-nota">
          Atenção: para o algoritmo, Difícil conta como <strong>acerto</strong>. Um cartão esquecido marcado como Difícil
          ganha um intervalo maior em vez de voltar logo. Para "não lembrei", o certo é De novo.
        </p>
      {/if}
      <p class="nota com-dica">Os outros botões continuam nas teclas 1 a 4. <Dica rotulo="Por que dois botões" texto="O manual do Anki diz que o FSRS funciona bem só com De novo e Bom e, em alguns casos, fica até mais preciso. Espaço responde {botoes.positivo === 4 ? 'Fácil' : 'Bom'}." /></p>
    {/if}
    {#if botoesErro}<p class="nota aviso-nota" role="status">{botoesErro}</p>{/if}

    <h3 class="titulo-lista com-dica">Neste aparelho <Dica rotulo="Onde vale" texto="Estas valem só para este aparelho: não vão para a coleção nem sincronizam." /></h3>
    <div class="preferencia">
      <label class="chave">
        <input type="checkbox" role="switch" checked={producaoRevelar}
          onchange={(e) => { producaoRevelar = e.currentTarget.checked; localStorage.setItem("ritfer:producao-modo", producaoRevelar ? "revelar" : "digitar"); }} />
        <span class="trilho" aria-hidden="true"><span></span></span>
        <span class="texto">
          <strong>Só revelar, sem digitar</strong>
        </span>
      </label>
    </div>
    <div class="preferencia">
      <label class="chave">
        <input type="checkbox" role="switch" checked={som} onchange={(e) => mudarSom(e.currentTarget.checked)} />
        <span class="trilho" aria-hidden="true"><span></span></span>
        <span class="texto">
          <strong>Som na batida</strong>
          <span>Um tique a cada resposta.</span>
        </span>
      </label>
      <button class="discreto" onclick={ouvirSom}>Ouvir</button>
    </div>

    <div class="preferencia">
      <label class="escolha">
        <span class="texto">
          <strong>Sons da prática</strong>
          <span>Acerto, erro e fim de rodada nos exercícios.</span>
        </span>
        <select value={sonsPratica} onchange={(e) => mudarSonsPratica(e.currentTarget.value as NivelSom)}>
          <option value="desligado">Desligados</option>
          <option value="discreto">Discretos</option>
          <option value="claro">Claros</option>
        </select>
      </label>
    </div>
    <p class="nota">Quantos cartões por dia e quanto você quer lembrar ficam em Matérias, nas Opções de cada baralho.</p>

  </section>
  {/if}
  {#if secao === "voz" && subVoz}
    <div class="bloco-sub">
      <button class="v-voltar so-largo" onclick={voltarUmNivel}><Icone nome="voltar" tamanho={20} />Voz e áudio</button>
      {#if subVoz === "google"}<VozGoogle />{:else}
        <section class="bloco" aria-labelledby="t-linguas">
          <h2 id="t-linguas" class="repete">Línguas neste aparelho</h2>
          <p>Textos, exercícios e dicionário abrem sem internet depois de baixados. O áudio é à parte: sem ele aqui, toca pela internet.</p>
          <Linguas escolher={false} />
        </section>
      {/if}
    </div>
  {:else if secao === "voz"}
  <section class="bloco" aria-labelledby="t-voz">
    <h2 id="t-voz" class="com-dica">Voz dos cartões <Dica rotulo="Sobre a voz" texto="Cartões com {'{{tts}}'} do Anki são lidos sempre, na voz do idioma do cartão. Aqui você liga a leitura dos outros, com uma voz para a pergunta e outra para a resposta. As vozes são as do sistema; as marcadas como naturais soam melhor." /></h2>
    {#if !temVoz() || !vozes.length}
      <p class="nota">Este aparelho não oferece vozes de leitura ao app.</p>
    {:else}
      <div class="preferencia">
        <label class="chave">
          <input type="checkbox" role="switch" bind:checked={voz.automatica} />
          <span class="trilho" aria-hidden="true"><span></span></span>
          <span class="texto">
            <strong>Ler os cartões em voz alta</strong>
            <span>A pergunta ao aparecer, a resposta ao revelar.<span class="so-largo"> R repete.</span></span>
          </span>
        </label>
      </div>
      <div class="vozes" class:apagado={!voz.automatica}>
        {#each [["pergunta", "Voz da pergunta"], ["resposta", "Voz da resposta"]] as [lado, rotulo] (lado)}
          <label>
            <span>{rotulo}</span>
            <span class="escolha">
              <select bind:value={voz[lado as "pergunta" | "resposta"]} disabled={!voz.automatica}>
                <option value="">Não ler este lado</option>
                {#each vozes as v (v.voiceURI)}<option value={v.voiceURI}>{nomeDaVoz(v)}</option>{/each}
              </select>
              <button class="discreto" disabled={!voz.automatica || !voz[lado as "pergunta" | "resposta"]}
                onclick={() => ouvirVoz(voz[lado as "pergunta" | "resposta"])}>Ouvir</button>
            </span>
          </label>
        {/each}
        <label>
          <span>Velocidade <strong>{voz.velocidade.toFixed(2).replace(".", ",")}×</strong></span>
          <input type="range" min="0.6" max="1.4" step="0.05" bind:value={voz.velocidade} disabled={!voz.automatica} style:--p="{((voz.velocidade - 0.6) / 0.8) * 100}%" />
        </label>
      </div>
      <p class="nota com-dica">Vozes neste aparelho: {idiomas.join(", ")}. <Dica rotulo="Outros idiomas" texto="Cartões num idioma sem voz não são lidos (o app avisa). No Windows, outros idiomas entram em Configurações, Hora e idioma, Fala." /></p>
    {/if}

    {#if temGravador()}
      <div class="preferencia">
        <label class="chave">
          <input type="checkbox" role="switch" bind:checked={voz.gravador} />
          <span class="trilho" aria-hidden="true"><span></span></span>
          <span class="texto">
            <strong>Gravador para treinar a fala</strong>
            <span>Grave e ouça a sua voz antes do modelo. Nada é guardado.<span class="so-largo"> G grava.</span></span>
          </span>
        </label>
      </div>
    {/if}
  </section>
  <nav class="bloco subpaginas" aria-label="Mais de voz e áudio">
    <button onclick={() => abrirSubVoz("google")}>
      <span class="texto"><strong>Voz do Google</strong><span>Vozes neurais gravadas no próprio cartão</span></span>
      <Icone nome="seta" tamanho={18} />
    </button>
    {#if emPwa}
      <button onclick={() => abrirSubVoz("offline")}>
        <span class="texto"><strong>Línguas neste aparelho</strong><span>Textos, exercícios e áudio de cada uma</span></span>
        <Icone nome="seta" tamanho={18} />
      </button>
    {/if}
  </nav>
  {/if}
  {#if secao === "ia"}<ChaveIa />{/if}
  {#if secao === "metas"}<Habito parte="metas" />{/if}
  {#if secao === "lembretes"}<Habito parte="lembretes" />{/if}
  </div>
  </div>
</div>
</div>

{#if restaurando}
  <!-- restauração em andamento: a tela inteira espera, para nada mexer na coleção no meio -->
  <div class="cortina" role="alertdialog" aria-modal="true" aria-labelledby="t-restaurando" aria-busy="true">
    <div class="cartaz">
      <strong id="t-restaurando">Restaurando o backup de {quando.format(new Date(restaurando.quando_ms))}…</strong>
      <div class="indeterminada" aria-hidden="true"><span></span></div>
      <p>Antes de trocar, o Ritfer guarda a coleção atual como backup. Não feche o app até terminar.</p>
    </div>
  </div>
{/if}

<style>
  /* o desenho das peças vem de ajustes.css; aqui só o arranjo desta tela */
  .ajustes { display: grid; gap: 18px; }
  .menu { display: grid; gap: 10px; align-content: start; }
  .menu ul { list-style: none; margin: 0; padding: 0; }
  .menu li button { width: 100%; min-height: 74px; padding: 12px 0; display: flex; align-items: center; gap: 14px; border: 0; border-bottom: 1px solid var(--linha); background: none; color: var(--tinta); font: inherit; text-align: left; cursor: pointer; }
  .menu li button :global(.icone) { color: var(--grafite); }
  .rotulo { flex: 1; min-width: 0; font-size: 18px; line-height: 1.25; font-weight: 680; font-stretch: 103%; }
  .resumo { display: block; margin-top: 3px; font-size: 14.5px; font-style: normal; font-weight: 500; font-stretch: 100%; color: var(--grafite); }
  .resumo::first-letter { text-transform: uppercase; }
  .resumo.ruim { color: var(--quase-texto); }
  .conteudo { min-width: 0; }
  .secoes { display: grid; gap: 14px; }
  .conteudo > .aviso, .conteudo > .erro { margin-bottom: 16px; }
  .so-celular, .titulo-aberto { display: none; }
  /* sem a lateral, a Ajuda mora aqui */
  @media (max-width: 68.74em) { .menu li.so-celular { display: list-item; } }
  .secoes .v-seg { margin: 0; }
  .bloco .primeiro { margin-top: 0 !important; }
  .midia.ruim, .tipo.ruim { color: var(--quase-texto); }
  .pares { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
  .vozes { display: grid; gap: 16px; }
  .vozes .escolha { display: flex; align-items: center; gap: 14px; }
  /* a amostra: o cartão do estudo, pequeno, com a letra e o tamanho escolhidos */
  .amostra { position: relative; isolation: isolate; overflow: hidden; max-width: 460px; min-height: 142px; margin-bottom: 8px; padding: 24px 50px 26px 24px; display: flex; align-items: center; border-radius: 20px; background: var(--frente); color: var(--frente-texto); box-shadow: var(--sombra-cartao); }
  .amostra::after { content: ""; position: absolute; inset: 0; background: var(--dobra); clip-path: polygon(calc(100% - 26px) 0, 100% 0, 100% 100%, calc(100% - 13px) 100%); }
  .amostra p { margin: 0; font: 620 calc(27px * var(--escala, 1))/1.18 var(--fonte); font-stretch: 108%; letter-spacing: -0.018em; text-wrap: pretty; }
  .amostra b { font-weight: 800; font-stretch: 112%; text-decoration: underline; text-decoration-color: color-mix(in srgb, currentColor 48%, transparent); text-decoration-thickness: 3px; text-underline-offset: 0.17em; text-decoration-skip-ink: none; }
  /* sem a letra do Ritfer: a do modelo padrão do Anki */
  .amostra.modelo { justify-content: center; }
  .amostra.modelo p { font: 400 calc(20px * var(--escala, 1))/1.5 Arial, Helvetica, sans-serif; letter-spacing: 0; text-align: center; }
  .amostra.modelo b { font-weight: 700; font-stretch: 100%; text-decoration: none; }
  .tamanho { max-width: 460px; }
  .tamanho .v-faixa-valor { margin-top: 0; }
  .login { display: grid; gap: 14px; }
  .decisao { display: grid; gap: 12px; padding: 20px; border: 1.5px solid var(--campo); border-radius: 18px; }
  .decisao h3 { margin: 0; font-size: 20px; font-weight: 730; }
  .decisao p { margin: 0; font-size: 15.5px; line-height: 1.5; color: var(--grafite); }
  .decisao .lado strong { color: var(--tinta); }
  .escolhas { display: grid; gap: 4px; }
  .escolhas button { display: grid; gap: 4px; padding: 16px 18px; border: 0; border-radius: 8px; background: var(--superficie-2); color: var(--tinta); font: inherit; text-align: left; cursor: pointer; }
  .escolhas button:first-child { border-radius: 18px 18px 8px 8px; }
  .escolhas button:last-child { border-radius: 8px 8px 18px 18px; }
  .escolhas button:disabled { color: var(--nevoa); cursor: default; }
  .escolhas strong { font-size: 17px; }
  .escolhas span { font-size: 14.5px; line-height: 1.4; color: var(--grafite); }
  .escolha { width: 100%; display: grid; gap: 10px; }
  .lista li { display: grid; grid-template-columns: 1fr auto; align-items: center; gap: 2px 14px; }
  .lista .quando { grid-column: 1; }
  .lista .tipo { grid-column: 2; grid-row: 1; justify-self: end; color: var(--grafite); }
  .lista .detalhe { grid-column: 1 / -1; font-size: 14px; color: var(--grafite); overflow-wrap: anywhere; }
  .abre-backup { grid-column: 1 / -1; min-height: 48px; padding: 0; display: flex; align-items: center; gap: 14px; border: 0; background: none; color: var(--grafite); font: inherit; text-align: left; cursor: pointer; }
  .abre-backup .quando { flex: 1; min-width: 0; }
  .abre-backup em { display: block; margin-top: 2px; font-style: normal; font-size: 14px; font-weight: 500; color: var(--grafite); }
  .abre-backup :global(.icone) { flex: none; transform: rotate(90deg); transition: transform var(--d-rapida) var(--mola); }
  .abre-backup[aria-expanded="true"] :global(.icone) { transform: rotate(-90deg); }
  .linha-acoes, .confirmar { grid-column: 1 / -1; display: flex; flex-wrap: wrap; align-items: center; gap: 4px 22px; }
  .confirmar { gap: 10px 18px; margin-top: 8px; }
  .o-que-muda { grid-column: 1 / -1; }
  .o-que-volta { grid-column: 1 / -1; display: flex; flex-wrap: wrap; gap: 0 22px; margin: 8px 0 0; padding: 0; border: 0; }
  .o-que-volta legend { padding: 0; font-size: 14.5px; color: var(--grafite); }
  .o-que-volta label { display: inline-flex; align-items: center; gap: 10px; min-height: 44px; }
  .o-que-volta input { width: 20px; height: 20px; accent-color: var(--marca); }
  .mais-backups { justify-self: start; }
  .tecnico { font-size: 14px; color: var(--grafite); }
  .tecnico p { margin: 4px 0 0; overflow-wrap: anywhere; }
  .tempo { margin-left: 8px; color: var(--tinta); font-weight: 640; }
  .indeterminada { height: 4px; margin: 6px 0; border-radius: 2px; background: var(--linha); overflow: hidden; }
  .indeterminada span { display: block; width: 35%; height: 100%; margin-left: 32%; border-radius: inherit; background: var(--marca); }
  @media (prefers-reduced-motion: no-preference) { .indeterminada span { margin-left: 0; animation: corre 1.3s var(--mola) infinite; } @keyframes corre { from { transform: translateX(-100%); } to { transform: translateX(290%); } } }
  .cortina { position: fixed; inset: 0; z-index: 30; display: grid; place-items: center; padding: 22px; background: var(--veu); }
  .cartaz { width: min(460px, 100%); display: grid; gap: 14px; padding: 26px 24px; border-radius: 22px; background: var(--folha); }
  .cartaz strong { font-size: 21px; line-height: 1.2; font-weight: 730; }
  .cartaz p { margin: 0; color: var(--grafite); }
  @media (max-width: 44.9375em) {
    .secao-aberta .so-celular { display: inline-flex; }
    .so-largo { display: none; }
    .secao-aberta .titulo-geral { display: none; }
    .secao-aberta .titulo-aberto { display: inline; }
    .ajustes.aberto .menu, .ajustes:not(.aberto) .conteudo { display: none; }
    .secoes { gap: 30px; }
    .decisao { padding: 0; border: 0; }
  }
  @media (min-width: 45em) {
    .dados { max-width: 1060px; }
    .dados > .ajustes { max-width: 1000px; grid-template-columns: 290px minmax(0, 1fr); gap: 40px; align-items: start; }
    .menu { position: sticky; top: 24px; }
    .menu li button { min-height: 66px; padding: 10px 14px; border: 0; border-radius: 14px; }
    .menu li button :global(.icone) { display: none; }
    .menu .rotulo { font-size: 16.5px; }
    .menu li button.ativa { background: var(--superficie-2); }
    .lista li { grid-template-columns: 11em 1fr auto; }
    .lista .detalhe { grid-column: 2; grid-row: 1; }
    .lista .tipo { grid-column: 3; }
  }
</style>
