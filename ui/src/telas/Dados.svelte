<!--
  Dados: sincronização (com a tela de decisão antes de qualquer sincronização
  completa), backups com mídia, a coleção e as preferências deste aparelho.
  Regras em docs/SYNC.md.
  Estados ruins, cada um com o fato, a consequência e a saída: sem internet,
  sincronizando, servidor fora ou erro, backup que falhou e restauração em andamento.
-->
<script lang="ts">
  import { onMount, untrack } from "svelte";
  import Dica from "../lib/Dica.svelte";
  import Icone from "../lib/Icone.svelte";
  import { fly } from "../lib/movimento.svelte";
  import { quintOut } from "svelte/easing";
  import {
    emPwa, entregarArquivo, exportarParaAnki, guardadas, importarColecao, lerBackup, motivoDoBackup, nucleo, podeBaixarBackup, podeImportar,
    type Backup, type Backups, type Guardada, type Estado, type EstadoMidia, type ItemSync, type Resumo, type ResultadoSync,
  } from "../lib/nucleo";
  import { gravarSom, somLigado, tique } from "../lib/som";
  import { gravarNivelSom, nivelSom, somRetorno, type NivelSom } from "../lib/sons";
  import { movimento, type PrefMovimento } from "../lib/movimento.svelte";
  import { gravarBotoes, lerBotoes, prefLocal, type PrefBotoes } from "../lib/botoes";
  import ChaveIa from "../lib/idioma/ChaveIa.svelte";
  import EnvioFala from "../lib/pratica/EnvioFala.svelte";
  import Habito from "../lib/Habito.svelte";
  import VozGoogle from "../lib/VozGoogle.svelte";
  import ObjetivoForm from "../lib/ObjetivoForm.svelte";
  import AudioOffline from "../lib/AudioOffline.svelte";
  import Importar from "../lib/Importar.svelte";
  import { falar, gravarPrefVoz, idiomasComVoz, lerPrefVoz, listarVozes, nomeDaVoz, temGravador, temVoz, type PrefVoz } from "../lib/voz";

  let { estado, onmudou, onestado, secaoInicial }: {
    estado: Estado | null;
    /** abrir direto numa seção (o aviso de sincronização abre a Conta) */
    secaoInicial?: string;
    onmudou: () => void;
    onestado: () => Promise<Estado | null>;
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
    // os idiomas mais prováveis primeiro (português e inglês), e dentro deles as vozes neurais
    const peso = (x: SpeechSynthesisVoice) =>
      (x.lang.startsWith("pt") ? 0 : x.lang.startsWith("en") ? 1 : 2) * 10 + (/natural|neural|online|google/i.test(x.name) ? 0 : 1);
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

  const restaurar = (b: Backup) => tarefa("restaurar", async () => {
    restaurando = b;
    try {
      await nucleo.backupRestaurar(b.nome);
    } finally {
      restaurando = null;
    }
    confirmar = null;
    aviso = "Coleção restaurada. A versão de antes ficou guardada como backup.";
    onmudou();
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
  type Secao = "conta" | "estudo" | "voz" | "metas" | "ia" | "dados" | "privacidade";
  const SECOES: { id: Secao; rotulo: string; palavras: string }[] = [
    { id: "conta", rotulo: "Conta e sincronização", palavras: "ankiweb sincronizar sincronização login entrar senha servidor conta e-mail nuvem completa" },
    { id: "estudo", rotulo: "Estudo", palavras: "botões resposta quatro dois revelar digitar som batida sons prática movimento animação retenção fsrs" },
    { id: "voz", rotulo: "Voz e áudio", palavras: "voz leitura ler em voz alta velocidade gravador fala google áudio sem internet baixar offline pacotes tts" },
    { id: "metas", rotulo: "Objetivo e metas", palavras: "objetivo nome chamado foco nível minutos hábito meta mínima lembrete semana data prova folga" },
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
  const resumoSecao = $derived<Record<string, { texto: string; ruim?: boolean }>>({
    conta: estado?.servidor ? { texto: estadoSync.texto, ruim: estadoSync.ruim } : { texto: "Desligada" },
    dados: { texto: backups[0] ? `Último backup ${haQuanto(backups[0].quando_ms)}` : "Nenhum backup ainda" },
  });
  const secoesVisiveis = $derived.by(() => {
    const q = semAcento(busca.trim());
    return SECOES.filter((x) => !q || semAcento(`${x.rotulo} ${x.palavras}`).includes(q))
      .map((x) => ({ ...x, resumo: resumoSecao[x.id]?.texto ?? "", ruim: resumoSecao[x.id]?.ruim ?? false }));
  });
  /** Voz e áudio: a Voz do Google e o áudio sem internet abrem numa página própria (07-13) */
  let subVoz = $state<"google" | "offline" | null>(null);
  const SUBVOZ = { google: "Voz do Google", offline: "Áudio sem internet" } as const;
  function abrir(id: Secao) {
    // o aviso de uma seção não segue para a outra
    if (id !== secao) { aviso = ""; erro = ""; }
    secao = id;
    secaoAberta = true;
    subVoz = null;
    scrollTo(0, 0);
  }
  function abrirSubVoz(id: "google" | "offline") {
    subVoz = id;
    scrollTo(0, 0);
  }
  // no celular, com uma seção aberta, o título é o da seção, e o voltar leva um nível acima (07-16)
  const tituloAberto = $derived(subVoz ? SUBVOZ[subVoz] : SECOES.find((x) => x.id === secao)?.rotulo ?? "Ajustes");
  function voltarUmNivel() {
    if (subVoz) subVoz = null;
    else secaoAberta = false;
    scrollTo(0, 0);
  }
</script>

<div class="pagina dados" class:secao-aberta={secaoAberta}>
  {#if secaoAberta}
    <button class="voltar-pagina so-celular" onclick={voltarUmNivel}><Icone nome="voltar" tamanho={18} /> {subVoz ? "Voz e áudio" : "Ajustes"}</button>
  {/if}
  <header class="pagina-cabeca">
    <h1 tabindex="-1"><span class="titulo-geral">Ajustes</span><span class="titulo-aberto">{tituloAberto}</span></h1>
  </header>


  {#if aviso}<p class="aviso" role="status" in:fly={{ y: 6, duration: 240 }}>{aviso}</p>{/if}
  {#if erro}<p class="erro" role="alert">{erro}</p>{/if}

  <div class="ajustes" class:aberto={secaoAberta}>
  <nav class="menu" aria-label="Seções dos ajustes">
    <input class="busca" type="search" placeholder="Buscar um ajuste" aria-label="Buscar um ajuste" bind:value={busca} />
    <ul>
      {#each secoesVisiveis as x (x.id)}
        <li><button class:ativa={secao === x.id} aria-current={secao === x.id ? "page" : undefined} onclick={() => abrir(x.id)}>
          <span class="rotulo">{x.rotulo}</span>{#if x.resumo}<span class="resumo" class:ruim={x.ruim}>{x.resumo}</span>{/if}
        </button></li>
      {/each}
    </ul>
    {#if !secoesVisiveis.length}<p class="nota">Nenhum ajuste com "{busca}".</p>{/if}
  </nav>
  <div class="conteudo">
  <div class="secoes">
  {#if secao === "conta"}
  <section class="bloco" aria-labelledby="t-sync">
    <h2 id="t-sync" class="repete">Conta e sincronização</h2>
    {#if estado?.servidor}
      <p class="linha-estado">
        Sincroniza com <strong>{estado.servidor.endpoint ?? "o AnkiWeb"}</strong>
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
        <div class="quadro ruim" role="status">
          <strong>Este aparelho está sem internet.</strong>
          <p>Estudar continua normal: as respostas ficam guardadas aqui e sobem na próxima sincronização.
            O botão volta quando a conexão voltar.</p>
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
      <div class="acoes">
        <button class="primario" onclick={sincronizar} disabled={!!ocupado || !online}>
          {ocupado === "sincronizar" ? "Sincronizando…" : erroSync ? "Tentar de novo" : "Sincronizar agora"}
        </button>
        <button onclick={sair} disabled={!!ocupado}>Esquecer este servidor</button>
      </div>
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
      <h3 class="titulo-lista">Neste aparelho</h3>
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
    <h2 id="t-backups" class="com-dica">Seus dados e backups <Dica rotulo="Sobre os backups" texto={dicaBackups} /></h2>
    <p class="linha-estado">Cópias completas guardadas neste aparelho; não sobem para o AnkiWeb.</p>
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
          <li>
            <span class="quando">{quando.format(new Date(b.quando_ms))}</span>
            <span class="tipo">{mb(b.bytes)}</span>
            <span class="detalhe nome" title={b.nome}>{motivoDoBackup(b.nome)}</span>
            {#if baixando?.nome === b.nome}
              <span class="confirmar">
                <button class="primario" onclick={salvarBackup}>Salvar o arquivo</button>
                <button class="discreto" onclick={largarBaixar}>Cancelar</button>
              </span>
            {:else if confirmar === b.nome}
              <span class="confirmar">
                <button class="perigo" onclick={() => restaurar(b)} disabled={!!ocupado}>Restaurar mesmo</button>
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
                <button class="discreto" onclick={() => { apagando = null; confirmar = b.nome; requestAnimationFrame(() => document.querySelector<HTMLButtonElement>(".confirmar .discreto")?.focus()); }} disabled={!!ocupado}>Restaurar</button>
                <button class="discreto" onclick={() => { confirmar = null; apagando = b.nome; requestAnimationFrame(() => document.querySelector<HTMLButtonElement>(".confirmar .discreto")?.focus()); }} disabled={!!ocupado}>Apagar</button>
              </span>
            {/if}
            {#if confirmar === b.nome}
              <p class="o-que-muda" in:fly={{ y: -4, duration: 180 }}>
                A coleção deste aparelho{#if resumo}{" "}({numero.format(resumo.cartoes)} cartões){/if} será trocada pela deste backup,
                de {quando.format(new Date(b.quando_ms))}. Antes, o Ritfer guarda um backup da atual.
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
    <h2 id="t-privacidade">Privacidade: o que sai deste aparelho</h2>
    <p class="nota">O Ritfer não tem servidor, conta, anúncio nem rastreador. Seus cartões, a prática e as gravações ficam neste aparelho. Só sai alguma coisa quando você faz uma destas ações:</p>
    <ul class="privacidade">
      <li><strong>Sincronizar</strong>: a coleção vai para o AnkiWeb (ou o servidor que você configurou), como no Anki.</li>
      <li><strong>IA</strong>: a frase ou o texto daquela pergunta vai para o Groq, com a sua chave, só quando você aperta o botão.</li>
      <EnvioFala />
      <li><strong>Voz do Google</strong> (se você ligou): o texto do cartão vai para o serviço de voz para virar áudio.</li>
      <li><strong>Links</strong> (YouGlish, Forvo, a fonte de um texto): abrem no navegador, que leva a palavra pesquisada.</li>
      <li><strong>Exportar</strong> e <strong>backups</strong>: viram arquivos neste aparelho; para onde vão depois é escolha sua.</li>
    </ul>
    <p class="nota">A prática de inglês (exercícios, erros, palavras guardadas, destaques) não sincroniza: para levar a outro aparelho, use Exportar toda a prática, em Relatórios, Prática de inglês.</p>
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


  {#if secao === "metas"}
  <section class="bloco" aria-labelledby="t-objetivo">
    <h2 id="t-objetivo">Objetivo</h2>
    <ObjetivoForm />
  </section>
  {/if}

  {#if secao === "estudo"}
  <section class="bloco" aria-labelledby="t-preferencias">
    <h2 id="t-preferencias">Como você estuda</h2>

    <h3 class="titulo-lista com-dica" id="t-botoes">Botões de resposta <Dica rotulo="Onde vale" texto="Esta escolha vai com a coleção e sincroniza com os outros aparelhos." /></h3>
    <div class="botoes-nota" role="radiogroup" aria-labelledby="t-botoes">
      <label class="opcao" class:marcada={botoes.modo === "quatro"}>
        <input type="radio" name="modo-botoes" checked={botoes.modo === "quatro"} onchange={() => mudarBotoes({ modo: "quatro" })} />
        <span><strong>Quatro botões</strong><span>De novo, Difícil, Bom e Fácil, como no Anki.</span></span>
      </label>
      <label class="opcao" class:marcada={botoes.modo === "dois"}>
        <input type="radio" name="modo-botoes" checked={botoes.modo === "dois"} onchange={() => mudarBotoes({ modo: "dois" })} />
        <span><strong>Dois botões</strong><span>Um para "não lembrei" e um para "lembrei". Menos decisão a cada cartão.</span></span>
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
          <span>O campo de digitar some; você responde de cabeça e revela.</span>
        </span>
      </label>
    </div>
    <div class="preferencia">
      <label class="chave">
        <input type="checkbox" role="switch" checked={som} onchange={(e) => mudarSom(e.currentTarget.checked)} />
        <span class="trilho" aria-hidden="true"><span></span></span>
        <span class="texto">
          <strong>Som na batida</strong>
          <span>Um tique curto a cada resposta.</span>
        </span>
      </label>
      <button class="discreto" onclick={ouvirSom}>Ouvir</button>
    </div>

    <div class="preferencia">
      <label class="escolha">
        <span class="texto">
          <strong>Sons da prática</strong>
          <span>Acerto, erro e fim de rodada nos exercícios de inglês. O áudio das frases não muda, e o som nunca toca por cima de uma frase.</span>
        </span>
        <select value={sonsPratica} onchange={(e) => mudarSonsPratica(e.currentTarget.value as NivelSom)}>
          <option value="desligado">Desligados</option>
          <option value="discreto">Discretos</option>
          <option value="claro">Claros</option>
        </select>
      </label>
    </div>
    <div class="preferencia">
      <label class="escolha">
        <span class="texto">
          <strong>Movimento</strong>
          <span>Reduzido troca deslizes e tremidas por cortes, sem perder nenhuma informação. Sistema segue a opção de acessibilidade do aparelho.</span>
        </span>
        <select value={movimento.pref} onchange={(e) => (movimento.pref = e.currentTarget.value as PrefMovimento)}>
          <option value="sistema">Como o sistema</option>
          <option value="reduzido">Reduzido</option>
          <option value="completo">Completo</option>
        </select>
      </label>
    </div>
    <p class="nota">A retenção desejada, o FSRS (otimizar e simular a carga) e os limites de cada baralho ficam em Baralhos, no botão Opções ao lado de cada baralho.</p>

  </section>
  {/if}
  {#if secao === "voz" && subVoz}
    <div class="bloco-sub">
      <button class="voltar-pagina so-largo" onclick={voltarUmNivel}><Icone nome="voltar" tamanho={18} /> Voz e áudio</button>
      {#if subVoz === "google"}<VozGoogle />{:else}<AudioOffline />{/if}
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
            <span>Lê a pergunta quando ela aparece e a resposta quando você a revela. R repete.</span>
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
          <input type="range" min="0.6" max="1.4" step="0.05" bind:value={voz.velocidade} disabled={!voz.automatica} />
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
            <span>No estudo, G grava; ao parar, você ouve a sua voz e depois o modelo. Nada é guardado.</span>
          </span>
        </label>
      </div>
    {/if}
  </section>
  <nav class="bloco subpaginas" aria-label="Mais de voz e áudio">
    <button onclick={() => abrirSubVoz("google")}>
      <span class="texto"><strong>Voz do Google</strong><span>Vozes neurais gravadas no próprio cartão</span></span>
      <span class="seta" aria-hidden="true">›</span>
    </button>
    {#if emPwa}
      <button onclick={() => abrirSubVoz("offline")}>
        <span class="texto"><strong>Áudio sem internet</strong><span>Os pacotes da prática, para usar offline</span></span>
        <span class="seta" aria-hidden="true">›</span>
      </button>
    {/if}
  </nav>
  {/if}
  {#if secao === "ia"}<ChaveIa />{/if}
  {#if secao === "metas"}<Habito />{/if}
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
  .botoes-nota { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: var(--e2); margin-block: var(--e2); }
  .botoes-nota .opcao {
    display: flex; gap: var(--e2); align-items: flex-start; padding: var(--e3);
    border: 1px solid var(--linha); border-radius: var(--r-controle); background: var(--superficie); cursor: pointer;
  }
  .botoes-nota .opcao.marcada { border-color: var(--marca); box-shadow: inset 0 0 0 1px var(--marca); }
  .botoes-nota .opcao > span { display: grid; gap: 2px; }
  .botoes-nota .opcao > span > span { color: var(--grafite); font-size: var(--t-1); }
  .botoes-nota input { margin-top: 3px; accent-color: var(--marca); }
  .pares { display: flex; flex-wrap: wrap; gap: var(--e3); margin-block: var(--e2); }
  .pares label { display: grid; gap: 4px; font-size: var(--t-1); color: var(--grafite); }
  .aviso-nota { border-left: 3px solid var(--nota-1); padding-left: var(--e2); }
  @media (max-width: 35em) { .botoes-nota { grid-template-columns: 1fr; } }

  /* o menu das seções e o conteúdo da escolhida */
  .ajustes { display: grid; grid-template-columns: 260px minmax(0, 1fr); gap: var(--e6); align-items: start; }
  .menu { position: sticky; top: calc(60px + var(--e4)); display: grid; gap: var(--e3); }
  .busca { font: inherit; color: var(--tinta); background: var(--superficie); border: 1px solid var(--linha-forte); border-radius: var(--r-controle); padding: 9px 12px; width: 100%; }
  .busca:focus-visible { outline: 2px solid var(--foco); outline-offset: 0; border-color: transparent; }
  .menu ul { list-style: none; margin: 0; padding: 0; display: grid; gap: 2px; }
  .menu li button { width: 100%; display: grid; gap: 1px; text-align: left; border: 0; border-radius: 10px; padding: 9px 12px; background: none; color: var(--grafite); font-weight: 560; }
  .menu li button:hover { color: var(--tinta); }
  .menu li button.ativa { background: var(--superficie-2); color: var(--tinta); }
  .menu .resumo { font-size: var(--t-1); font-weight: 450; color: var(--grafite); }
  .menu .resumo::first-letter { text-transform: uppercase; }
  .menu .resumo.ruim { color: var(--nota-1-texto); }
  .conteudo { min-width: 0; }
  /* as seções da escolha em colunas que se encaixam, quando há largura */
  .secoes { columns: 2 460px; column-gap: var(--e4); }
  .secoes > :global(*) { break-inside: avoid; margin: 0 0 var(--e4); }
  /* os voltar seguem o das outras telas (Icone "voltar"); o botão daqui não tem borda */
  .voltar-pagina { border: 0; padding: 6px 8px 6px 2px; }
  .so-celular, .titulo-aberto { display: none; }
  .subpaginas { display: grid; gap: 0; }
  .subpaginas button {
    display: flex; align-items: center; justify-content: space-between; gap: var(--e3);
    text-align: left; border: 0; border-bottom: 1px solid var(--linha); border-radius: 0;
    padding: 12px 2px; min-height: 52px; font-weight: 450;
  }
  .subpaginas button:last-child { border-bottom: 0; }
  .subpaginas .seta { font-size: 1.4em; line-height: 1; color: var(--grafite); }
  .midia.ruim { color: var(--nota-1-texto); }
  @media (max-width: 44.9375em) {
    .secao-aberta .so-celular { display: inline-flex; }
    .so-largo { display: none; }
    .secao-aberta .titulo-geral { display: none; }
    .secao-aberta .titulo-aberto { display: inline; }
    .ajustes.aberto .repete { display: none; }
    .ajustes { grid-template-columns: 1fr; gap: var(--e3); }
    .menu { position: static; }
    .menu li button { padding: 14px 12px; border-bottom: 1px solid var(--linha); border-radius: 0; }
    .menu li button.ativa { background: none; }
    .ajustes.aberto .menu { display: none; }
    .ajustes:not(.aberto) .conteudo { display: none; }
  }
  h2 { margin: 0; font-size: var(--t2); font-weight: var(--peso-titulo); font-stretch: var(--largura-titulo); letter-spacing: -0.015em; }
  .titulo-lista { margin: var(--e4) 0 0; font-size: var(--t0); font-weight: 600; color: var(--grafite); }
  section { display: grid; gap: var(--e3); align-content: start; }
  .linha-estado { margin: 0; color: var(--grafite); max-width: 60ch; }
  .linha-estado strong { color: var(--tinta); font-weight: 600; }
  .acoes { display: flex; gap: var(--e3); flex-wrap: wrap; }
  /* .botao (o Entrar) segue o padrão das páginas, de tokens.css */
  button:not(.botao) {
    border: 1px solid var(--linha-forte);
    background: none;
    border-radius: var(--r-controle);
    padding: 10px 16px;
    font-weight: 600;
    cursor: pointer;
    transition: transform var(--d-rapida) var(--mola), background var(--d-rapida);
  }
  @media (hover: hover) { button:not(.botao):hover:not(:disabled) { background: var(--superficie-2); } }
  button:not(.botao):active:not(:disabled) { transform: scale(0.985); }
  button:not(.botao):disabled { opacity: 0.5; cursor: default; }
  /* button.primario: com .primario só, o button:not(.botao) acima (mais específico) apagava o fundo e
     o texto claro sumia no fundo claro */
  button.primario { background: var(--tinta); color: var(--papel); border-color: transparent; }
  @media (hover: hover) { button.primario:hover:not(:disabled) { background: color-mix(in srgb, var(--tinta) 88%, var(--papel)); } }
  .perigo { border-color: var(--nota-1); color: var(--nota-1-texto); }
  .discreto { border-color: transparent; color: var(--grafite); padding: 6px 10px; }
  .login { display: grid; grid-template-columns: repeat(auto-fit, minmax(170px, 1fr)); gap: var(--e3); align-items: end; }
  .login label { min-width: 0; }
  .login input { width: 100%; min-width: 0; }
  .login > button, .login > .nota { grid-column: 1 / -1; justify-self: start; }
  .login label { display: grid; gap: 4px; font-size: var(--t-1); color: var(--grafite); font-weight: 540; }
  .login input {
    font: inherit;
    font-size: var(--t0);
    color: var(--tinta);
    background: var(--superficie);
    border: 1px solid var(--linha-forte);
    border-radius: var(--r-controle);
    padding: 9px 11px;
  }
  .login input:focus-visible { outline: 2px solid var(--foco); outline-offset: 0; border-color: transparent; }
  .login .principal, .login .nota { grid-column: 1 / -1; justify-self: start; }
  .nota { margin: 0; font-size: var(--t-1); color: var(--grafite); }
  .aviso, .erro {
    margin: 0;
    padding: 10px 14px;
    border-radius: var(--r-controle);
    background: var(--superficie);
    box-shadow: inset 3px 0 0 var(--nota-3), inset 0 0 0 1px var(--linha);
  }
  .erro { box-shadow: inset 3px 0 0 var(--nota-1), inset 0 0 0 1px var(--linha); }
  .decisao {
    background: var(--superficie);
    border-radius: var(--r-palco);
    padding: var(--e5);
    box-shadow: var(--sombra-palco), inset 0 0 0 1px var(--ritmo-suave);
    display: grid;
    gap: var(--e3);
  }
  .decisao h3 { margin: 0; font-size: var(--t1); font-weight: 650; }
  .decisao p { margin: 0; color: var(--grafite); max-width: 62ch; }
  .lado strong { color: var(--tinta); }
  .escolhas { display: grid; grid-template-columns: 1fr 1fr; gap: var(--e3); }
  .escolhas button { display: grid; gap: 4px; text-align: left; padding: 14px 16px; background: var(--papel); }
  .escolhas button span { font-weight: 450; color: var(--grafite); font-size: var(--t-1); }
  .decisao .discreto { justify-self: start; }
  .lista { list-style: none; margin: 0; padding: 0; }
  .linha-acoes { display: flex; gap: var(--e2); justify-content: flex-end; }
  .lista li {
    display: grid;
    grid-template-columns: 9.5em 9em 1fr auto;
    align-items: center;
    gap: var(--e3);
    min-height: 44px;
    border-bottom: 1px solid var(--linha);
    font-size: var(--t-1);
  }
  .o-que-muda {
    grid-column: 1 / -1;
    margin: 0 0 var(--e3);
    padding: var(--e2) var(--e3);
    border-radius: var(--r-mini);
    background: color-mix(in srgb, var(--nota-1) 10%, transparent);
    color: var(--tinta);
  }
  .quando { color: var(--grafite); }
  .preferencia { display: flex; align-items: center; gap: var(--e3); justify-content: space-between; flex-wrap: wrap; }
  .escolha { display: flex; align-items: center; justify-content: space-between; gap: var(--e3); flex-wrap: wrap; width: 100%; }
  .escolha .texto { display: grid; gap: 2px; flex: 1 1 260px; }
  .escolha .texto span { color: var(--grafite); font-size: var(--t-1); }
  .escolha select { font: inherit; padding: 8px 10px; border-radius: var(--r-controle); border: 1px solid var(--linha-forte); background: var(--superficie); color: var(--tinta); min-height: 40px; }
  .chave { display: flex; gap: var(--e3); align-items: flex-start; cursor: pointer; flex: 1; min-width: 240px; }
  .chave input { position: absolute; opacity: 0; width: 1px; height: 1px; }
  .trilho {
    flex: none;
    width: 40px;
    height: 24px;
    margin-top: 1px;
    border-radius: 999px;
    background: var(--superficie-2);
    box-shadow: inset 0 0 0 1px var(--linha-forte);
    position: relative;
    transition: background var(--d-rapida);
  }
  .trilho span {
    position: absolute;
    top: 3px;
    left: 3px;
    width: 18px;
    height: 18px;
    border-radius: 50%;
    background: var(--superficie);
    box-shadow: 0 1px 3px rgb(0 0 0 / 0.25);
    transition: transform var(--d-rapida) var(--mola);
  }
  .chave input:checked + .trilho { background: var(--marca); box-shadow: inset 0 0 0 1.5px var(--tinta); }
  .chave input:checked + .trilho span { transform: translateX(16px); background: var(--marca-tinta); }
  .chave input:focus-visible + .trilho { outline: 2px solid var(--foco); outline-offset: 2px; }
  .texto { display: grid; gap: 2px; }
  .vozes { display: grid; gap: var(--e3); padding-left: 52px; transition: opacity var(--d-rapida); }
  .vozes.apagado select, .vozes.apagado input { opacity: 0.6; }
  .vozes label { display: grid; gap: 4px; font-size: var(--t-1); color: var(--grafite); font-weight: 540; }
  .vozes label strong { color: var(--tinta); }
  .escolha { display: flex; gap: var(--e2); align-items: center; }
  .vozes select {
    font: inherit;
    font-size: var(--t0);
    color: var(--tinta);
    background: var(--superficie);
    border: 1px solid var(--linha-forte);
    border-radius: var(--r-controle);
    padding: 9px 11px;
    min-width: 0;
    flex: 1;
    max-width: 440px;
  }
  .vozes input[type="range"] { max-width: 440px; accent-color: var(--tinta); }
  @media (max-width: 40em) { .vozes { padding-left: 0; } }
  .texto strong { font-weight: 620; }
  .texto span { color: var(--grafite); font-size: var(--t-1); }
  .quadro {
    display: grid;
    gap: 6px;
    padding: var(--e4);
    border-radius: var(--r-controle);
    background: var(--superficie);
    box-shadow: inset 3px 0 0 var(--ritmo), inset 0 0 0 1px var(--linha);
  }
  .quadro.ruim { box-shadow: inset 3px 0 0 var(--nota-1), inset 0 0 0 1px var(--linha); }
  .quadro strong { font-weight: 650; }
  .quadro p { margin: 0; color: var(--grafite); max-width: 62ch; }
  .quadro .motivo { font-size: var(--t-1); }
  .tecnico { font-size: var(--t-1); color: var(--grafite); }
  .tecnico summary { cursor: pointer; width: fit-content; padding: 4px 0; }
  .tecnico p { margin: 4px 0 0; font-family: ui-monospace, monospace; overflow-wrap: anywhere; }
  .tempo { margin-left: var(--e2); color: var(--tinta); font-weight: 600; font-stretch: var(--largura-titulo); }
  /* barra sem porcentagem: o trecho anda de um lado ao outro; sem movimento, fica parada no meio */
  .indeterminada { height: 4px; border-radius: 999px; background: var(--ritmo-suave); overflow: hidden; margin: 4px 0; }
  .indeterminada span { display: block; width: 35%; height: 100%; border-radius: inherit; background: var(--ritmo); margin-left: 32%; }
  @media (prefers-reduced-motion: no-preference) {
    .indeterminada span { margin-left: 0; animation: corre 1.3s var(--mola) infinite; }
    @keyframes corre { from { transform: translateX(-100%); } to { transform: translateX(290%); } }
  }
  .cortina {
    position: fixed;
    inset: 0;
    z-index: 30;
    display: grid;
    place-items: center;
    padding: var(--e4);
    background: color-mix(in srgb, var(--papel) 78%, transparent);
    backdrop-filter: blur(6px);
  }
  .cartaz {
    width: min(460px, 100%);
    display: grid;
    gap: var(--e3);
    padding: var(--e5);
    border-radius: var(--r-palco);
    background: var(--superficie);
    box-shadow: var(--sombra-palco);
  }
  .cartaz strong { font-size: var(--t1); font-weight: 650; }
  .cartaz p { margin: 0; color: var(--grafite); }
  .tipo { font-weight: 600; }
  .tipo.ruim { color: var(--nota-1-texto); }
  .detalhe { color: var(--grafite); min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .confirmar { display: flex; gap: var(--e2); }
  .mais-backups { justify-self: start; }
  @media (max-width: 40em) {
    .login, .escolhas { grid-template-columns: 1fr; }
    /* no celular: quando e o quê à esquerda, uma embaixo da outra; ação à direita */
    .lista li {
      grid-template-columns: 1fr auto;
      grid-template-areas: "quando acao" "detalhe acao";
      padding: var(--e2) 0;
      row-gap: 2px;
    }
    .lista .quando { grid-area: quando; }
    .lista .detalhe { grid-area: detalhe; white-space: normal; }
    .lista .tipo { display: none; }
    .lista .linha-acoes, .lista .confirmar { grid-area: acao; }
    .lista .confirmar { flex-direction: column; align-items: flex-end; }
  }
  .privacidade { margin: 0 0 var(--e2); padding-left: 1.2em; display: grid; gap: 4px; max-width: 70ch; }
</style>
