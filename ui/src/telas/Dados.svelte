<!--
  Ajustes: a lista de seções e uma seção por vez. No computador as duas ficam lado a lado; no celular, a lista leva à
  seção e o voltar traz de volta. Cada seção tem endereço (#ajustes/estudo) e a busca leva ao ajuste, não só à seção.
  Moram aqui a conta (com a decisão antes de qualquer sincronização completa) e os backups; as outras seções estão em
  lib/ajustes. Regras em docs/SYNC.md. Estados ruins, cada um com o fato, a consequência e a saída: sem internet,
  sincronizando, servidor fora ou erro, backup que falhou e restauração em andamento.
-->
<script lang="ts">
  import { onMount, tick, untrack } from "svelte";
  import Dica from "../lib/Dica.svelte";
  import Tipos from "../lib/ajustes/Tipos.svelte";
  import Verificar from "../lib/ajustes/Verificar.svelte";
  import Icone from "../lib/Icone.svelte";
  import { fly } from "../lib/movimento.svelte";
  import { quintOut } from "svelte/easing";
  import {
    emPwa, entregarArquivo, exportarParaAnki, guardadas, importarColecao, lerBackup, motivoDoBackup, nucleo, podeBaixarBackup, podeImportar,
    type Backup, type Backups, type Guardada, type Estado, type EstadoMidia, type ItemSync, type Resumo, type ResultadoSync,
  } from "../lib/nucleo";
  import { camada } from "../lib/voltar";
  import { tema } from "../lib/tema.svelte";
  import { letra } from "../lib/letra.svelte";
  import { temChaveIa } from "../lib/idioma/ia";
  import { prefLocal } from "../lib/botoes";
  import ChaveIa from "../lib/idioma/ChaveIa.svelte";
  import Habito from "../lib/Habito.svelte";
  import VozGoogle from "../lib/VozGoogle.svelte";
  import ObjetivoForm from "../lib/ObjetivoForm.svelte";
  import { FOCOS, lerObjetivo } from "../lib/objetivo";
  import { ehApp, lerHabito, lerLembrete, type Habito as Hab } from "../lib/habito";
  import { lerLembretePush } from "../lib/lembrete";
  import { emblemaLigado, temEmblema } from "../lib/emblema";
  import Linguas from "../lib/lingua/Linguas.svelte";
  import Importar from "../lib/Importar.svelte";
  import { lerPrefVoz } from "../lib/voz";
  import { GRUPOS, procurarAjuste, SECOES, type Ajuste, type Secao } from "../lib/ajustes/secoes";
  import Aparencia from "../lib/ajustes/Aparencia.svelte";
  import Estudo from "../lib/ajustes/Estudo.svelte";
  import Fontes from "../lib/ajustes/Fontes.svelte";
  import LeituraJa from "../lib/ajustes/LeituraJa.svelte";
  import Privacidade from "../lib/ajustes/Privacidade.svelte";
  import Voz from "../lib/ajustes/Voz.svelte";
  import Ajuda from "./Ajuda.svelte";

  type Area = "inicio" | "ler" | "baralhos" | "relatorios" | "dados";
  let { estado, onmudou, onestado, onir, onbuscar, onsecao, secaoInicial, tipoInicial }: {
    estado: Estado | null;
    /** abrir direto numa seção (o aviso de sincronização abre a Conta; a lateral, a Ajuda) */
    secaoInicial?: string;
    /** o tipo de cartão a abrir (#ajustes/tipos/123) */
    tipoInicial?: number;
    onmudou: () => void;
    onestado: () => Promise<Estado | null>;
    onir?: (area: Area) => void;
    /** abre a busca de Matérias com uma consulta */
    onbuscar?: (consulta: string) => void;
    /** a seção à vista: a lateral do computador acende a Ajuda ou os Ajustes */
    onsecao?: (s: Secao | null) => void;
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
    aviso = "Conta ligada.";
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
      aviso = r.resultado === "pede_enviar_tudo" ? "O servidor estava vazio e recebeu esta coleção." : "Este aparelho estava vazio e recebeu a coleção do servidor.";
    } else {
      decisao = r.resultado;
    }
  });

  const completa = (sentido: "enviar" | "receber") => tarefa("completa", async () => {
    const r = await nucleo.sincronizarCompleta(sentido);
    decisao = null;
    aviso = "Pronto. O backup de antes está em Dados e backups.";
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

  // ---- a lista de seções e a seção aberta
  const inicial = untrack(() => secaoInicial);
  const conhecida = (x?: string): x is Secao => !!x && Object.hasOwn(SECOES, x);
  let busca = $state("");
  /** o que se procurou aqui sem achar, levado à busca da Ajuda */
  let duvida = $state("");
  let secao = $state<Secao>(conhecida(inicial) ? inicial : "estudo");
  /** no celular: a lista de seções ou uma seção aberta */
  let secaoAberta = $state(conhecida(inicial));
  let largo = $state(matchMedia("(min-width: 45em)").matches);
  onMount(() => { const m = matchMedia("(min-width: 45em)"), f = () => (largo = m.matches); m.addEventListener("change", f); return () => m.removeEventListener("change", f); });
  let titulo = $state<HTMLElement>();
  /** um nível dentro da seção (um tipo de cartão aberto): o título e o voltar são os dele */
  let nivel = $state.raw<{ titulo: string; voltar: () => void } | null>(null);
  let lista = $state<HTMLElement>();
  /** a seção acesa na lista: a Voz do Google abre a partir de Voz e áudio */
  const acesa = $derived(SECOES[secao].dentro ?? secao);
  const achados = $derived(procurarAjuste(busca));
  // aberta pelo endereço, a seção pode estar no fim de uma lista que rola
  $effect(() => { if (largo) lista?.querySelector(`[data-secao="${acesa}"]`)?.scrollIntoView({ block: "nearest" }); });

  // o endereço diz a seção à vista; ao sair, ele volta a ser o do app
  $effect(() => {
    const s = largo || secaoAberta ? secao : null;
    history.replaceState(history.state, "", s ? `#ajustes/${s}` : location.pathname + location.search);
    untrack(() => onsecao?.(s));
  });
  onMount(() => {
    // voltar pelo histórico pode trazer o endereço de uma seção de antes
    const f = () => { if (location.hash.startsWith("#ajustes") && (largo || secaoAberta)) history.replaceState(history.state, "", `#ajustes/${secao}`); };
    addEventListener("hashchange", f);
    return () => removeEventListener("hashchange", f);
  });
  onMount(() => {
    // aberta de fora numa seção, no celular: o título dela é o da tela
    if (secaoAberta) requestAnimationFrame(() => titulo?.focus({ preventScroll: true }));
    return () => { if (location.hash.startsWith("#ajustes")) history.replaceState(history.state, "", location.pathname + location.search); };
  });

  // o estado de verdade de cada seção, relido ao voltar para a lista (só o celular mostra todos)
  let habitoResumo = $state<Hab | null>(null);
  let versaoResumo = $state(0);
  const relerResumo = () => { versaoResumo++; lerHabito().then((h) => (habitoResumo = h)).catch(() => {}); };
  onMount(relerResumo);
  const resumoSecao = $derived.by((): Partial<Record<Secao, { texto: string; ruim?: boolean }>> => {
    void versaoResumo;
    const o = lerObjetivo(), p = lerLembretePush(), l = lerLembrete(), h = habitoResumo;
    return {
      estudo: { texto: prefLocal().modo === "dois" ? "Dois botões de resposta" : "Quatro botões de resposta" },
      // sem objetivo gravado, o formulário mostra o padrão (um pouco de tudo, 10 min): o resumo diz o mesmo
      objetivo: { texto: `${FOCOS.find((f) => f.id === (o?.foco ?? "tudo"))?.rotulo ?? "Um pouco de tudo"}, ${o?.minutos ?? 10} min por dia` },
      metas: { texto: h ? `${h.meta} ${h.meta === 1 ? "cartão" : "cartões"} por dia, ${h.semana ?? 4} ${(h.semana ?? 4) === 1 ? "dia" : "dias"} por semana` : "" },
      lembretes: { texto: p.ligado ? `À noite, às ${p.hora}` : ehApp() && l.ligado ? `Às ${l.hora}, neste aparelho` : temEmblema() && emblemaLigado() ? "Número no ícone do app" : "Desligados" },
      aparencia: { texto: `${{ sistema: "Tema do aparelho", escuro: "Tema escuro", claro: "Tema claro" }[tema.pref]}, letra ${letra.tamanho}%` },
      voz: { texto: lerPrefVoz().automatica ? "Lê os cartões em voz alta" : "Leitura em voz alta desligada" },
      linguas: { texto: "Baixar, atualizar e tirar" },
      conta: estado?.servidor ? { texto: estadoSync.texto, ruim: estadoSync.ruim } : { texto: "Desligada" },
      dados: { texto: backups[0] ? `Último backup ${haQuanto(backups[0].quando_ms)}` : "Nenhum backup ainda" },
      privacidade: { texto: "O que sai deste aparelho" },
      tipos: { texto: "Campos, frente, verso e estilo" },
      ia: { texto: temChaveIa() ? "Ligada, com a sua chave" : "Desligada" },
      ajuda: { texto: "Dúvidas comuns e gestos" },
    };
  });

  /** `em`: o ajuste achado pela busca, que fica à vista e com o foco */
  async function abrir(id: Secao, { em, focar = !largo }: { em?: string; focar?: boolean } = {}) {
    // o aviso de uma seção não segue para a outra
    if (id !== secao) { aviso = ""; erro = ""; }
    secao = id;
    secaoAberta = true;
    relerResumo();
    scrollTo(0, 0);
    await tick();
    const alvo = em ? document.getElementById(em) : null;
    if (alvo) {
      if (alvo instanceof HTMLDetailsElement) alvo.open = true;
      const bloco = alvo.closest<HTMLElement>(".preferencia") ?? alvo;
      bloco.scrollIntoView({ block: "center" });
      bloco.classList.add("achado");
      setTimeout(() => bloco.classList.remove("achado"), 1600);
      (bloco.querySelector<HTMLElement>("input, select, summary, button:not(.dica *), textarea") ?? titulo)?.focus({ preventScroll: true });
    } else if (focar) titulo?.focus({ preventScroll: true });
  }
  const abrirAchado = (a: Ajuste) => { busca = ""; void abrir(a.secao, { em: a.em, focar: true }); };
  // no celular, o voltar do sistema sobe um nível, como o botão (no computador a lista fica à vista)
  $effect(() => (secaoAberta && !inicial && !largo ? camada(() => { if (secaoAberta) subir(); }) : undefined));
  $effect(() => (SECOES[secao].dentro && !largo ? camada(() => { if (SECOES[secao].dentro) subir(); }) : undefined));
  async function subir() {
    const de = SECOES[secao].dentro, era = acesa;
    if (de) secao = de; else secaoAberta = false;
    relerResumo();
    scrollTo(0, 0);
    await tick();
    if (de) titulo?.focus({ preventScroll: true });
    else lista?.querySelector<HTMLElement>(`[data-secao="${era}"]`)?.focus();
  }

  // só com o teclado: setas andam na lista (no computador, já mostrando a seção), → entra nela e Esc volta à lista
  function teclaNaLista(e: KeyboardEvent) {
    if (e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return;
    const campo = e.target instanceof HTMLInputElement;
    if (campo && e.key === "Escape" && busca) { e.preventDefault(); busca = ""; return; }
    if (campo && e.key === "Enter" && busca && achados[0]) { e.preventDefault(); abrirAchado(achados[0]); return; }
    if (e.key === "ArrowRight" && !campo && largo) { e.preventDefault(); titulo?.focus(); return; }
    const itens = [...(lista?.querySelectorAll<HTMLButtonElement>("ul button") ?? [])], i = itens.indexOf(e.target as HTMLButtonElement);
    const vai = e.key === "ArrowDown" ? i + 1 : e.key === "ArrowUp" ? i - 1 : campo ? null : e.key === "Home" ? 0 : e.key === "End" ? itens.length - 1 : null;
    if (vai === null || (campo && e.key === "ArrowUp")) return;
    e.preventDefault();
    if (vai < 0) { lista?.querySelector("input")?.focus(); return; }
    const alvo = itens[Math.min(vai, itens.length - 1)];
    alvo?.focus();
    if (largo && conhecida(alvo?.dataset.secao)) void abrir(alvo.dataset.secao, { focar: false });
  }
  function teclaNaSecao(e: KeyboardEvent) {
    // com um nível aberto dentro da seção, o Esc é do botão de voltar (App.svelte)
    if (e.key !== "Escape" || e.defaultPrevented || !largo || nivel || (e.target as HTMLElement).matches("select, input[type=search]")) return;
    e.preventDefault();
    lista?.querySelector<HTMLElement>(`[data-secao="${acesa}"]`)?.focus();
  }
</script>

<div class="v-pagina v-ajustes dados">
  <div class="ajustes" class:aberto={secaoAberta} class:com-nivel={!!nivel}>
  <!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
  <nav class="menu" aria-label="Seções dos ajustes" bind:this={lista} onkeydown={teclaNaLista}>
    <h1 tabindex="-1">Ajustes</h1>
    <input class="v-busca" type="search" placeholder="Buscar um ajuste" aria-label="Buscar um ajuste" bind:value={busca} />
    {#if busca.trim()}
      <ul class="achados">
        {#each achados as a (a.nome)}
          <li><button onclick={() => abrirAchado(a)}><span class="rotulo">{a.nome}{#if a.nome !== SECOES[a.secao].rotulo}<em class="resumo">{SECOES[a.secao].rotulo}</em>{/if}</span></button></li>
        {/each}
      </ul>
      <p class="nota" role="status">{achados.length ? "" : `Nada com “${busca.trim()}”.`}</p>
      {#if !achados.length}<button class="discreto" onclick={() => { const q = busca; busca = ""; duvida = q; void abrir("ajuda", { focar: true }); }}>Procurar na Ajuda</button>{/if}
    {:else}
      {#each GRUPOS as g (g.nome)}
        <h2 class="grupo" id="g-{g.secoes[0]}">{g.nome}</h2>
        <ul aria-labelledby="g-{g.secoes[0]}">
          {#each g.secoes as id (id)}
            {@const r = resumoSecao[id]}
            <li><button data-secao={id} data-tela={id === "ajuda" ? "ajuda" : undefined} class:ativa={acesa === id} aria-current={largo && acesa === id ? "page" : undefined} onclick={(e) => abrir(id, { focar: !largo || e.detail === 0 })}>
              <span class="rotulo">{id === "linguas" ? "Línguas" : SECOES[id].rotulo}{#if r?.texto}<em class="resumo" class:ruim={r.ruim}>{r.texto}</em>{/if}</span><Icone nome="seta" tamanho={18} />
            </button></li>
          {/each}
        </ul>
      {/each}
    {/if}
  </nav>
  <!-- svelte-ignore a11y_no_static_element_interactions -->
  <div class="conteudo" onkeydown={teclaNaSecao}>
  <button class="v-voltar" class:so-celular={!SECOES[secao].dentro && !nivel} onclick={() => (nivel ? nivel.voltar() : subir())}><Icone nome="voltar" tamanho={20} />{nivel ? SECOES[secao].rotulo : SECOES[secao].dentro ? SECOES[SECOES[secao].dentro!].rotulo : "Ajustes"}</button>
  <svelte:element this={largo && secao !== "ajuda" ? "h2" : "h1"} class="titulo-secao" tabindex="-1" bind:this={titulo}>{nivel?.titulo ?? SECOES[secao].rotulo}</svelte:element>
  <!-- o resultado de uma ação fica junto da seção em que ela aconteceu -->
  {#if aviso}<p class="aviso" role="status" in:fly={{ y: 6, duration: 240 }}>{aviso}</p>{/if}
  {#if erro}<p class="erro" role="alert">{erro}</p>{/if}
  <div class="secoes secao-{secao}">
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
          <strong>Sem internet.</strong>
          <p>Suas respostas ficam guardadas aqui e sobem depois.</p>
        </div>
      {:else if ocupado === "sincronizar" || ocupado === "completa"}
        <div class="quadro" role="status" aria-live="polite">
          <strong>Sincronizando…</strong>
          <div class="indeterminada" aria-hidden="true"><span></span></div>
          <p>Não feche o app. <span class="tempo">{segundos} s</span></p>
        </div>
      {:else if erroSync}
        <div class="quadro ruim" role="alert">
          <strong>{erroSync.rede ? "O servidor não respondeu." : "A sincronização não terminou."}</strong>
          <p>
            {erroSync.rede ? "Nada se perdeu. Tente de novo mais tarde." : "Nada se perdeu. Crie um backup antes de tentar de novo."}
          </p>
          <details class="tecnico"><summary>Detalhe técnico</summary><p>{erroSync.texto}</p></details>
          <p class="motivo">
            {ultimaBoa ? `Última que deu certo: ${quando.format(new Date(ultimaBoa.quando_ms))}.` : "Este aparelho ainda não sincronizou."}
          </p>
        </div>
      {/if}
      <!-- com a decisão aberta, ela é o assunto da tela -->
      {#if !decisao}
      <div class="acoes">
        <button class="primario" onclick={sincronizar} disabled={!!ocupado || !online}>
          {ocupado === "sincronizar" ? "Sincronizando…" : erroSync ? "Tentar de novo" : "Sincronizar agora"}
        </button>
        <button onclick={sair} disabled={!!ocupado}>{estado.servidor.endpoint ? "Esquecer este servidor" : "Sair da conta"}</button>
      </div>
      {/if}
    {:else}
      <p class="linha-estado">Entre com a conta do <strong>AnkiWeb</strong>, a mesma do Anki e do AnkiDroid.</p>
      <form class="login" onsubmit={(e) => { e.preventDefault(); entrar(); }}>
        <!-- no PWA a conexão passa pelo retransmissor, que só fala com o AnkiWeb (06-18) -->
        {#if !emPwa}<label>Servidor<input bind:value={form.endpoint} placeholder="AnkiWeb" autocomplete="url" title="Deixe em branco para usar o AnkiWeb. Para um servidor próprio, escreva o endereço dele." /></label>{/if}
        <label>E-mail da conta<input bind:value={form.usuario} autocomplete="username" required /></label>
        <label>Senha<input bind:value={form.senha} type="password" autocomplete="current-password" required /></label>
        <button class="botao principal" disabled={!!ocupado}>{ocupado === "entrar" ? "Entrando…" : "Entrar"}</button>
        <p class="nota">A senha não fica gravada.</p>
      </form>
    {/if}

    {#if decisao}
      <div class="decisao" role="alertdialog" aria-labelledby="t-decisao" in:fly={{ y: 10, duration: 360, easing: quintOut }}>
        <h3 id="t-decisao">Qual versão da coleção fica?</h3>
        <p>
          {#if decisao === "pede_enviar_tudo"}
            O servidor está vazio e recebe a coleção deste aparelho.
          {:else if decisao === "pede_receber_tudo"}
            Este aparelho está vazio e recebe a coleção do servidor.
          {:else}
            As duas mudaram, e o Anki não consegue juntar.
          {/if}
          Este aparelho ganha um backup antes.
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
            <span>O servidor fica igual a este. Para quem estudou aqui por último.</span>
          </button>
          <button onclick={() => completa("receber")} disabled={decisao === "pede_enviar_tudo" || !!ocupado}>
            <strong>Manter o servidor</strong>
            <span>Este fica igual ao servidor. Para quem estudou em outro por último.</span>
          </button>
        </div>
        <button class="discreto" onclick={() => (decisao = null)}>Decidir depois</button>
      </div>
    {/if}

    {#if historico.length}
      <h3 class="titulo-lista">Últimas sincronizações</h3>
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
  <section class="bloco" aria-labelledby="t-backups" id="aj-backups">
    <h2 id="t-backups" class="com-dica">Backups neste aparelho <Dica rotulo="Sobre os backups" texto={dicaBackups} /></h2>
    <p class="linha-estado">Cópias completas. Não sobem para o AnkiWeb.</p>
    {#if erroBackup}
      <div class="quadro ruim" role="alert">
        <strong>O backup não foi criado.</strong>
        <p>Nada mudou. Se faltar espaço, libere e tente de novo.</p>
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
                {#if !b.pratica || voltaCartoes}Esta coleção{#if resumo}{" "}({numero.format(resumo.cartoes)} cartões){/if} será trocada pela de {quando.format(new Date(b.quando_ms))}. A atual vira backup.{/if}
                {#if b.pratica && voltaPratica}Palavras e exercícios se juntam aos daqui.{/if}
              </p>
            {:else if apagando === b.nome}
              <p class="o-que-muda" in:fly={{ y: -4, duration: 180 }}>
                Libera {mb(b.bytes)}. Não dá para desfazer.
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
                Libera {mb(g.bytes)}. Não dá para desfazer.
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
  <section class="bloco" aria-labelledby="t-colecao" id="aj-trazer">
    <h2 id="t-colecao">Trazer cartões</h2>
    <p class="linha-estado">Baralho (.apkg) e planilha entram junto com os seus. Um backup do Anki (.colpkg) troca a coleção, e a atual vira backup.</p>
    <div class="acoes">
      <Importar onmudou={() => { void onestado(); void recarregar(); }} desligado={!!ocupado || !estado?.aberta} />
      <button onclick={() => (emPwa ? seletor?.click() : importar())} disabled={!!ocupado || !podeImportar}>
        {ocupado === "importar" ? "Importando…" : "Importar backup do Anki"}
      </button>
      <input bind:this={seletor} type="file" accept=".colpkg" hidden
        onchange={(e) => { const f = e.currentTarget.files?.[0]; if (f) importar(f); e.currentTarget.value = ""; }} />
    </div>
    {#if !podeImportar}<p class="nota">O backup do Anki entra só no app instalado.</p>{/if}
  </section>
  {#if podeBaixarBackup}
  <section class="bloco" aria-labelledby="t-levar" id="aj-levar">
    <h2 id="t-levar" class="com-dica">Levar para o Anki <Dica rotulo="O que vai no arquivo" texto="A coleção inteira no formato do próprio Anki (.colpkg): cartões, todo o histórico de revisões, o agendamento de cada cartão, as opções dos baralhos e a mídia. Abre no Anki 2.1.50 ou mais novo, no computador ou no AnkiDroid." /></h2>
    <p class="linha-estado">A coleção inteira, com o histórico, num arquivo do Anki. Ao importar lá, ela troca a que estiver no Anki.</p>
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
  <Verificar ocupado={!!ocupado || !estado?.aberta} onver={onbuscar} onmudou={() => { void onestado(); void recarregar(); }} />
  {/if}
  {#if secao === "estudo"}<Estudo onmaterias={onir ? () => onir("baralhos") : undefined} />
  {:else if secao === "objetivo"}
    <section class="bloco" aria-label="Objetivo"><ObjetivoForm naHora /></section>
    <Habito parte="objetivo" />
  {:else if secao === "metas"}<Habito parte="metas" />
  {:else if secao === "lembretes"}<Habito parte="lembretes" />
  {:else if secao === "aparencia"}<Aparencia />
  {:else if secao === "voz"}<Voz onsecao={(x) => abrir(x, { focar: true })} />
  {:else if secao === "google"}<VozGoogle />
  {:else if secao === "linguas"}
    <section class="bloco" aria-label="Línguas neste aparelho">
      <p class="linha-estado">Baixada, a língua abre sem internet. O áudio vem à parte.</p>
      <Linguas escolher={false} />
    </section>
    <LeituraJa />
  {:else if secao === "privacidade"}<Privacidade />
  {:else if secao === "fontes"}<Fontes />
  {:else if secao === "ia"}<ChaveIa />
  {:else if secao === "tipos"}<Tipos servidor={!!estado?.servidor} abrirJa={tipoInicial} bind:nivel onver={onbuscar} />
  {:else if secao === "ajuda"}<Ajuda inicial={duvida} onir={(a, x) => (a === "dados" ? conhecida(x) && void abrir(x, { focar: true }) : onir?.(a))} />{/if}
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
      <p>A coleção atual vira backup. Não feche o app.</p>
    </div>
  </div>
{/if}

<style>
  /* o desenho das peças vem de ajustes.css; aqui só o arranjo desta tela */
  .menu ul { list-style: none; margin: 0; padding: 0; }
  .menu h1 { margin: 6px 0 16px; font-size: min(1.9375rem, 9.69vw); line-height: 1.1; font-weight: 760; font-stretch: 112%; letter-spacing: -0.022em; }
  .menu h1:focus, .titulo-secao:focus { outline: none; }
  .grupo { margin: 26px 0 0 !important; font-size: 0.9375rem !important; font-weight: 640 !important; font-stretch: 100% !important; letter-spacing: 0 !important; color: var(--grafite); }
  .menu li button { width: 100%; min-height: 66px; padding: 10px 0; display: flex; align-items: center; gap: 14px; border: 0; border-bottom: 1px solid var(--linha); background: none; color: var(--tinta); font: inherit; text-align: left; cursor: pointer; }
  .menu li:last-child button { border-bottom: 0; }
  .menu li button :global(.icone) { color: var(--grafite); }
  .menu .nota { margin: 14px 0 0; }
  .menu .nota:empty { display: none; }
  .achados { margin-top: 10px !important; }
  .rotulo { flex: 1; min-width: 0; font-size: 1.09375rem; line-height: 1.25; font-weight: 660; }
  .resumo { display: block; margin-top: 3px; font-size: 0.90625rem; font-style: normal; font-weight: 500; color: var(--grafite); }
  .resumo::first-letter { text-transform: uppercase; }
  .resumo.ruim { color: var(--quase-texto); }
  .conteudo { min-width: 0; }
  .titulo-secao { margin: 6px 0 20px; font-size: min(1.9375rem, 9.69vw); line-height: 1.1; font-weight: 760; font-stretch: 112%; letter-spacing: -0.022em; text-wrap: balance; }
  .secoes { display: grid; gap: 34px; }
  /* a seção é a própria página, em qualquer largura: sem painel e sem repetir o título */
  .secoes :global(.repete) { display: none; }
  .conteudo .secoes > :global(.bloco + .bloco) { padding-top: 30px; border-top: 1px solid var(--linha); }
  .conteudo .secoes > :global(.bloco.subpaginas) { padding-top: 0; }
  .secoes :global(.achado) { border-radius: 8px; animation: achado 1.5s var(--curva); }
  @keyframes achado { 0%, 60% { background: var(--superficie-2); box-shadow: 0 0 0 8px var(--superficie-2); } 100% { background: transparent; box-shadow: 0 0 0 8px transparent; } }
  .conteudo > .aviso, .conteudo > .erro { margin-bottom: 20px; }
  .midia.ruim, .tipo.ruim { color: var(--quase-texto); }
  .login { display: grid; gap: 14px; }
  .decisao { display: grid; gap: 12px; }
  .decisao h3 { margin: 0; font-size: 1.25rem; font-weight: 730; }
  .decisao p { margin: 0; font-size: 0.96875rem; line-height: 1.5; color: var(--grafite); }
  .decisao .lado strong { color: var(--tinta); }
  .escolhas { display: grid; gap: 4px; }
  .escolhas button { display: grid; gap: 4px; padding: 16px 18px; border: 0; border-radius: 8px; background: var(--superficie-2); color: var(--tinta); font: inherit; text-align: left; cursor: pointer; }
  .escolhas button:first-child { border-radius: 18px 18px 8px 8px; }
  .escolhas button:last-child { border-radius: 8px 8px 18px 18px; }
  .escolhas button:disabled { color: var(--nevoa); cursor: default; }
  .escolhas strong { font-size: 1.0625rem; }
  .escolhas span { font-size: 0.90625rem; line-height: 1.4; color: var(--grafite); }
  .lista li { display: grid; grid-template-columns: 1fr auto; align-items: center; gap: 2px 14px; }
  .lista .quando { grid-column: 1; }
  .lista .tipo { grid-column: 2; grid-row: 1; justify-self: end; color: var(--grafite); }
  .lista .detalhe { grid-column: 1 / -1; font-size: 0.875rem; color: var(--grafite); overflow-wrap: anywhere; }
  .abre-backup { grid-column: 1 / -1; min-height: 48px; padding: 0; display: flex; align-items: center; gap: 14px; border: 0; background: none; color: var(--grafite); font: inherit; text-align: left; cursor: pointer; }
  .abre-backup .quando { flex: 1; min-width: 0; }
  .abre-backup em { display: block; margin-top: 2px; font-style: normal; font-size: 0.875rem; font-weight: 500; color: var(--grafite); }
  .abre-backup :global(.icone) { flex: none; transform: rotate(90deg); transition: transform var(--d-rapida) var(--mola); }
  .abre-backup[aria-expanded="true"] :global(.icone) { transform: rotate(-90deg); }
  .linha-acoes, .confirmar { grid-column: 1 / -1; display: flex; flex-wrap: wrap; align-items: center; gap: 4px 22px; }
  .confirmar { gap: 10px 18px; margin-top: 8px; }
  .o-que-muda { grid-column: 1 / -1; }
  .o-que-volta { grid-column: 1 / -1; display: flex; flex-wrap: wrap; gap: 0 22px; margin: 8px 0 0; padding: 0; border: 0; }
  .o-que-volta legend { padding: 0; font-size: 0.90625rem; color: var(--grafite); }
  .o-que-volta label { display: inline-flex; align-items: center; gap: 10px; min-height: 44px; }
  .o-que-volta input { width: 20px; height: 20px; accent-color: var(--marca); }
  .mais-backups { justify-self: start; }
  .tecnico { font-size: 0.875rem; color: var(--grafite); }
  .tecnico p { margin: 4px 0 0; overflow-wrap: anywhere; }
  .tempo { margin-left: 8px; color: var(--tinta); font-weight: 640; }
  .indeterminada { height: 4px; margin: 6px 0; border-radius: 2px; background: var(--linha); overflow: hidden; }
  .indeterminada span { display: block; width: 35%; height: 100%; margin-left: 32%; border-radius: inherit; background: var(--marca); }
  @media (prefers-reduced-motion: no-preference) { .indeterminada span { margin-left: 0; animation: corre 1.3s var(--mola) infinite; } @keyframes corre { from { transform: translateX(-100%); } to { transform: translateX(290%); } } }
  .cortina { position: fixed; inset: 0; z-index: 30; display: grid; place-items: center; padding: 22px; background: var(--veu); }
  .cartaz { width: min(460px, 100%); display: grid; gap: 14px; padding: 26px 24px; border-radius: 22px; background: var(--folha); }
  .cartaz strong { font-size: 1.3125rem; line-height: 1.2; font-weight: 730; }
  .cartaz p { margin: 0; color: var(--grafite); }
  @media (max-width: 44.9375em) {
    .ajustes.aberto .menu, .ajustes:not(.aberto) .conteudo { display: none; }
  }
  @media (min-width: 45em) {
    .so-celular { display: none; }
    .dados { max-width: 1060px; }
    .ajustes { display: grid; grid-template-columns: 14.75rem minmax(0, 1fr); gap: 0 44px; align-items: start; }
    /* a lista cabe inteira numa tela baixa; quando não cabe, rola sozinha */
    .menu { position: sticky; top: 24px; max-height: calc(100dvh - 48px); margin: -4px -10px 0; padding: 4px 10px; overflow-y: auto; scrollbar-width: thin; }
    .menu h1 { font-size: 2.125rem; }
    .menu .v-busca { min-height: 46px; padding: 9px 13px; }
    .grupo { margin: 20px 0 4px 12px !important; font-size: 0.84375rem !important; }
    .menu li button { min-height: 40px; padding: 7px 12px; border: 0; border-radius: 10px; }
    .menu li button :global(.icone), .menu li button .resumo:not(.ruim) { display: none; }
    .achados li button .resumo:not(.ruim) { display: block; }
    .rotulo { font-size: 1rem; font-weight: 580; }
    .menu li button:hover { background: var(--superficie-2); }
    .menu li button.ativa { background: var(--superficie-2); font-weight: 700; }
    .menu li button.ativa .rotulo { font-weight: 720; }
    .titulo-secao { margin: 5px 0 26px; font-size: 1.75rem; }
    .secoes > :global(*) { max-width: 660px; }
    .secoes > :global(.tipos) { max-width: none; }
    /* um tipo de cartão aberto pede largura para o cartão ao lado: a lista sai, e o voltar no alto a traz */
    @media (max-width: 94.99em) { .dados > .ajustes.com-nivel { grid-template-columns: minmax(0, 1fr); } .ajustes.com-nivel .menu { display: none; } }
    .conteudo > :is(.aviso, .erro) { max-width: 660px; }
    .login button { justify-self: start; min-width: 190px; }
    .lista li { grid-template-columns: 11em 1fr auto; }
    .lista .detalhe { grid-column: 2; grid-row: 1; }
    .lista .tipo { grid-column: 3; }
  }
  @media (min-width: 45em) and (pointer: coarse) { .menu li button { min-height: 46px; } }
  @media (min-width: 68.75em) {
    .dados { max-width: none; }
    .dados > .ajustes { max-width: 1320px; grid-template-columns: 16.5rem minmax(0, 1fr); gap: 0 clamp(48px, 5vw, 96px); }
    .menu { top: 40px; max-height: calc(100dvh - 80px); }
    /* a tela de um notebook (1536 × 864): todas as seções à vista, sem rolar */
    @media (max-height: 940px) and (pointer: fine) {
      .menu { top: 28px; max-height: calc(100dvh - 44px); }
      .grupo { margin-top: 12px !important; }
      .menu li button { min-height: 36px; padding-block: 5px; }
    }
    .menu h1 { font-size: 2.375rem; }
    .titulo-secao { margin-top: 9px; }
    .secoes > :global(.aparencia) { max-width: none; }
    .secoes > :global(.ajuda) { max-width: 940px; }
  }
</style>
