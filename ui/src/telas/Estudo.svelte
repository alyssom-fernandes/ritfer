<!--
  Estudo: denso, rápido e previsível (escopo 1 e 17.6). É um modo de foco: a barra
  do app some, e o topo tem só o caminho de volta, o baralho e o que falta.
  Teclas: Espaço/Enter mostram a resposta; depois, 1–4 respondem (Espaço = Bom);
  Ctrl+Z desfaz; R toca o áudio e a voz de novo; G grava a sua voz e toca o modelo em seguida
  (se o gravador estiver ligado em Dados > Preferências); "-" adia o cartão para amanhã; S suspende;
  E edita a nota (a edição entra no desfazer); Esc volta para Hoje. Como no Anki, também valem @ (suspender),
  Ctrl+1 a Ctrl+7 (bandeira) e * (marcar a nota). Cartão com resposta digitada ({{type:Campo}}): o campo de texto
  fica abaixo do cartão, fora do iframe, e o Enter confere e mostra a resposta.
  No toque, um toque no cartão (fora de links e controles) mostra a resposta.
-->
<script lang="ts">
  import { onMount } from "svelte";
  import { fly, fade } from "../lib/movimento.svelte";
  import { cubicOut, quintOut } from "svelte/easing";
  import Compasso from "../lib/Compasso.svelte";
  import PalcoCartao from "../lib/PalcoCartao.svelte";
  import FraseAncora from "../lib/pratica/FraseAncora.svelte";
  import Atalhos from "../lib/Atalhos.svelte";
  import EditarNota from "../lib/EditarNota.svelte";
  import { sequenciaDeAudio, sons, type ItemAudio } from "../lib/cartao";
  import { tique } from "../lib/som";
  import {
    calar, falar, gravar, lerPrefVoz, ondeInstalarVoz, parteDaResposta, temGravador, textoFalado, tocarGravacao,
    type Gravacao,
  } from "../lib/voz";
  import { emPwa, nucleo, urlMidia, type Contagens, type Fila } from "../lib/nucleo";
  import { acompanharGravacao, persistir } from "../lib/wasm";
  import { lerBotoes, notaDoEspaco, prefLocal, visiveis } from "../lib/botoes";
  import { aceitasDe, explicar } from "../lib/idioma/producao";
  import { aparelho, prepararLemas } from "../lib/idioma/conhecidas";

  let { meta, baralho, origem, onsair, onbaralhos, onouvir, antes = 0 }: {
    meta: number;
    /** revisões da mesma sessão do plano já feitas hoje (o placar continua de onde parou) */
    antes?: number;
    baralho: string;
    origem: "plano" | "baralho";
    onsair: () => void;
    onbaralhos?: () => void;
    /** ouvir os cartões respondidos hoje (a escuta, que não conta como revisão) */
    onouvir?: () => void;
  } = $props();

  let fila = $state<Fila | null>(null);
  let revelado = $state(false);
  let batidas = $state<number[]>([]);
  // reativo: o tempo do resumo acompanha o "Continuar estudando" e o desfazer
  let tempos = $state<number[]>([]);
  let ocupado = $state(false);
  let aviso = $state("");
  // no celular o aviso fica logo acima dos botões (perto do polegar, sem cobrir o baralho)
  let altBase = $state(0);
  const celular = matchMedia("(max-width: 35em)").matches;
  // o palco que falhou ao montar; depois de editar a nota, tenta de novo
  let refazerPalco: (() => void) | null = null;
  let continuar = $state(false);
  let inicioCartao = 0;
  const inicioSessao = performance.now();
  let fimSessao = $state(0);
  let tocando: HTMLAudioElement | null = null;
  // voz (texto-para-fala) e gravador, pelas preferências deste aparelho
  const prefVoz = lerPrefVoz();
  let gravacao = $state<Gravacao | null>(null);
  let abrindoMic = false;
  let gravandoCartao: NonNullable<Fila["cartao"]> | null = null;
  // a tela ainda está aberta (uma espera pelo microfone pode terminar depois de sair)
  let vivo = true;
  const gravadorVisivel = prefVoz.gravador && temGravador();
  const avisados = new Set<string>();
  let pressionado = $state<number | null>(null);
  // a saída do cartão diz o que a nota fez: "De novo" cai (volta logo), "Fácil" sobe longe
  const SAIDA: Record<number, number> = { 1: 22, 2: 8, 3: -16, 4: -34 };
  let saidaY = $state(-14);
  const semMovimento = matchMedia("(prefers-reduced-motion: reduce)").matches;

  /**
   * O momento da sessão: a batida sai do botão da nota e voa em arco até a vaga
   * dela no compasso. Só depois a vaga acende. Sem movimento, só acende.
   */
  function voarBatida(nota: number) {
    if (semMovimento) return;
    const origemEl = document.querySelector<HTMLElement>(`.nota[data-nota="${nota}"]`);
    const alvo = document.querySelector<HTMLElement>(".compasso .vaga.proxima");
    if (!origemEl || !alvo) return;
    const a = origemEl.getBoundingClientRect();
    const b = alvo.getBoundingClientRect();
    const x0 = a.left + a.width / 2, y0 = a.top + a.height / 2;
    const x1 = b.left + b.width / 2, y1 = b.top + b.height / 2;
    const ponto = document.createElement("span");
    ponto.className = "batida-voando";
    ponto.style.background = `var(--nota-${nota})`;
    document.body.append(ponto);
    const meio = { x: (x0 + x1) / 2 + (x1 < x0 ? -40 : 40), y: Math.min(y0, y1) - 60 };
    const anim = ponto.animate(
      [
        { transform: `translate(${x0}px, ${y0}px) scale(1)`, opacity: 0.95 },
        { transform: `translate(${meio.x}px, ${meio.y}px) scale(0.8)`, opacity: 1, offset: 0.45 },
        { transform: `translate(${x1}px, ${y1}px) scale(0.45)`, opacity: 1 },
      ],
      { duration: 260, easing: "cubic-bezier(.3,.7,.4,1)" },
    );
    // some no fim da animação, ou por tempo (abas fora da tela congelam animações)
    const remover = () => ponto.remove();
    anim.finished.then(remover, remover);
    setTimeout(remover, 500);
  }

  const NOMES = ["De novo", "Difícil", "Bom", "Fácil"] as const;
  const SIGNIFICA = ["Não lembrei", "Lembrei, com esforço", "Lembrei", "Lembrei sem pensar"] as const;
  // botões à mostra (Dados > Preferências): os quatro, ou um "não lembrei" e um "lembrei";
  // as teclas 1 a 4 continuam valendo todas
  let botoes = $state(prefLocal());
  const notasVisiveis = $derived(visiveis(botoes));

  // leitor de tela: a data em que o cartão volta, por extenso ("quinta-feira, 19 de dezembro")
  const diaLongo = new Intl.DateTimeFormat("pt-BR", { weekday: "long", day: "numeric", month: "long" });
  const diaComAno = new Intl.DateTimeFormat("pt-BR", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
  function quandoVolta(rotulo: string, voltaMs: number | null): string {
    const falado = rotulo.replace(/^</, "menos de ").replace(/\u00a0/g, " ");
    if (voltaMs === null || voltaMs - Date.now() < 20 * 3600_000) return `em ${falado}`;
    const d = new Date(voltaMs);
    const data = d.getFullYear() === new Date().getFullYear() ? diaLongo.format(d) : diaComAno.format(d);
    return `em ${falado}, ${data}`;
  }
  /** O texto da resposta (depois da linha), sem HTML, para o leitor de tela. */
  function textoDaResposta(html: string): string {
    const i = html.search(/<hr id=["']?answer["']?\s*\/?>/i);
    const doc = new DOMParser().parseFromString(i >= 0 ? html.slice(i) : html, "text/html");
    doc.querySelectorAll("style, script").forEach((e) => e.remove());
    const t = (doc.body.textContent ?? "").replace(/\s+/g, " ").trim();
    return t.length > 400 ? `${t.slice(0, 400)}…` : t;
  }
  const cartao = $derived(fila?.cartao ?? null);
  // resposta digitada: o texto e o verso com a comparação do Anki no lugar da marca
  let digitado = $state("");
  let versoComparado = $state<string | null>(null);
  // cartões de digitar: "digitar" (campo) ou "revelar" (estudo mental; Dados > Preferências)
  const digitarAtivo = (() => { try { return localStorage.getItem("ritfer:producao-modo") !== "revelar"; } catch { return true; } })();
  const comCampo = $derived(!!cartao?.digitar && digitarAtivo);
  // produção guiada: a explicação do quase-acerto ("builded", o auxiliar que faltou)
  let explicacao = $state("");
  // mnemônico: a dica pessoal aparece só quando o cartão já foi errado de novo (2+ lapsos,
  // ou um "De novo" nesta sessão); fica no arquivo de marcas do aparelho e sincroniza
  let dicas = $state(new Map<number, string>());
  const erradas = new Set<number>();
  let escrevendoDica = $state(false);
  let novaDica = $state("");
  const precisaDica = $derived(!!cartao && revelado && ((cartao.lapsos ?? 0) >= 2 || erradas.has(cartao.id)));
  const dicaAtual = $derived(cartao?.note_id ? dicas.get(cartao.note_id) ?? "" : "");
  async function guardarDica() {
    if (!cartao?.note_id || !novaDica.trim()) return;
    await nucleo.marcasGravar(aparelho(), [{ t: "dica", nid: cartao.note_id, texto: novaDica.trim(), em: Date.now() }]);
    dicas = new Map(dicas).set(cartao.note_id, novaDica.trim());
    novaDica = "";
    escrevendoDica = false;
  }
  const MARCA = /\[\[type:[^\]]*\]\]/g;
  const cartaoVisto = $derived(
    cartao && cartao.digitar
      ? { ...cartao, verso: versoComparado ?? cartao.verso.replace(MARCA, "") }
      : cartao,
  );
  const contagens = $derived<Contagens>(fila?.contagens ?? { novos: 0, aprendizado: 0, revisao: 0 });
  // A cota é do plano. No baralho, como no Anki, a sessão vai até a fila esvaziar: um "De novo"
  // devolve o cartão, e parar na contagem do começo deixaria cartões em aprendizado.
  const metaFeita = $derived(origem === "plano" && meta > 0 && batidas.length >= meta && !continuar);
  const acabou = $derived(!!fila && !cartao);
  // o "de quantos" do baralho cresce com o que volta: respondidas + o que a fila ainda tem
  const alvo = $derived(
    origem === "baralho" && fila
      ? Math.max(1, batidas.length + (cartao ? contagens.novos + contagens.aprendizado + contagens.revisao : 0))
      : meta,
  );
  const tipo = $derived(
    cartao ? { novo: "Novo", aprendizado: "Aprendendo", revisao: "Revisão" }[cartao.fila] : "",
  );

  // frase nova com a palavra do cartão (tecla F), a lista de atalhos (tecla ?)
  let fraseAberta = $state(false);
  let atalhosAbertos = $state(false);
  // quantos dos últimos 7 dias tiveram estudo (para o resumo, sem cobrar sequência)
  let diasNaSemana = $state<number | null>(null);
  $effect(() => {
    if (!(metaFeita || acabou) || diasNaSemana !== null) return;
    nucleo.historico(7).then((h) => (diasNaSemana = h.dias.filter((d) => d.revisoes > 0).length)).catch(() => {});
  });
  // resumo da sessão, para a tela de fim
  const porNota = $derived([1, 2, 3, 4].map((n) => batidas.filter((b) => b === n).length));
  const duracao = $derived.by(() => {
    const total = tempos.reduce((a, b) => a + b, 0) / 1000;
    if (total < 10) return `${total.toFixed(1).replace(".", ",")} s`;
    const s = Math.round(total);
    if (s < 60) return `${s} s`;
    const m = Math.round(s / 60);
    return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`;
  });
  // o que o leitor de tela ouve depois de cada resposta
  let anuncio = $state("");
  // "Desfazer Bom" logo depois de responder; depois de 5 s volta a "Desfazer"
  let ultimaNota = $state<number | null>(null);
  // o que o Ctrl+Z desfaz, na ordem: respostas e as ações de emergência
  // (reativa: o botão Desfazer acende também depois de adiar, suspender ou editar)
  let feitos = $state<("resposta" | "adiar" | "suspender" | "edicao" | "bandeira" | "marca")[]>([]);
  // edição da nota do cartão atual (tecla E); o tempo com a caixa aberta não conta na resposta
  let editando = $state(false);
  let abertoEm = 0;
  // o baralho já abriu sem nada para hoje (nenhuma resposta nesta sessão)
  const vazioDesdeOInicio = $derived(acabou && batidas.length === 0 && feitos.length === 0);
  let amanha = $state<number | null>(null);
  $effect(() => {
    if (!vazioDesdeOInicio || amanha !== null) return;
    nucleo.buscar("deck:current prop:due=1", 1)
      .then((r) => (amanha = r.por === "cartao" ? r.total : null))
      .catch(() => {});
  });
  // cartões adiados (à mão ou irmãos) deste baralho: no fim, como na tela de parabéns do Anki,
  // dá para trazê-los de volta para hoje
  let adiados = $state<number | null>(null);
  $effect(() => {
    if (!acabou || adiados !== null) return;
    nucleo.buscar("deck:current is:buried", 1).then((r) => (adiados = r.total)).catch(() => {});
  });
  async function trazerAdiados() {
    if (ocupado) return;
    ocupado = true;
    try {
      await nucleo.desenterrarBaralho(undefined, "todos");
      fimSessao = 0;
      amanha = null;
      await carregar();
      adiados = null;
      aviso = "Os adiados voltaram para hoje.";
    } catch (e) {
      aviso = `Não deu: ${e instanceof Error ? e.message : e}`;
    } finally {
      ocupado = false;
    }
  }
  $effect(() => {
    if (ultimaNota === null) return;
    const t = setTimeout(() => (ultimaNota = null), 5000);
    return () => clearTimeout(t);
  });
  const segMedio = $derived(tempos.length ? tempos.reduce((a, b) => a + b, 0) / tempos.length / 1000 : 0);
  $effect(() => {
    if ((metaFeita || acabou) && !fimSessao) fimSessao = performance.now();
  });

  function novoCartao(f: Fila) {
    fila = f;
    revelado = false;
    digitado = "";
    versoComparado = null;
    explicacao = "";
    escrevendoDica = false;
    fraseAberta = false;
    inicioCartao = performance.now();
    if (f.cartao && tocaSozinho(f.cartao)) tocar(audioDoLado(f.cartao, "frente"));
    // um minuto parado no mesmo cartão (a ideia do Speed Focus do Anki): um lembrete, sem decidir nada
    clearTimeout(lento);
    if (f.cartao) lento = setTimeout(() => {
      if (editando || document.hidden) return;
      aviso = revelado
        ? "Mais de um minuto neste cartão. Na dúvida entre duas notas, a mais baixa é a mais honesta."
        : "Mais de um minuto neste cartão. Se não vem, revele e marque De novo: ele volta logo, com a resposta fresca.";
    }, 60_000);
  }
  let lento: ReturnType<typeof setTimeout> | undefined;

  // No PWA a resposta vai primeiro para a memória e depois para o IndexedDB: o fim da sessão diz
  // quando tudo já está no aparelho, e o Voltar espera a gravação (até 3 s; ela segue sozinha depois).
  let gravando = $state(false);
  let saindo = $state(false);
  $effect(() => (emPwa ? acompanharGravacao((p) => (gravando = p)) : undefined));
  $effect(() => {
    if (emPwa && (metaFeita || acabou)) void persistir();
  });
  async function sair() {
    if (saindo) return;
    if (emPwa && gravando) {
      saindo = true;
      await Promise.race([persistir(), new Promise((ok) => setTimeout(ok, 3000))]);
    }
    onsair();
  }
  $effect(() => () => clearTimeout(lento));

  async function carregar() {
    novoCartao(await nucleo.fila());
  }

  /**
   * O que se ouve num lado do cartão, na ordem do HTML, como no Anki: os [sound:] e as
   * marcas {{tts}} misturados. Sem {{tts}} e com a leitura automática ligada, o texto daquele
   * lado na voz escolhida (só se o lado não tiver áudio próprio).
   * No verso, ao revelar: os sons que não vieram da pergunta e as falas da parte da resposta.
   * Ao repetir (Ouvir de novo, R, gravador): `repetir` "tudo" (o baralho repete a pergunta) toca todo o
   * áudio do verso; "resposta", só o que vem depois da linha da resposta, como o `answer_av_tags` do Anki.
   */
  function audioDoLado(c: NonNullable<typeof cartao>, lado: "frente" | "verso", verso = c.verso, repetir?: "tudo" | "resposta"): ItemAudio[] {
    const html = lado === "frente" ? c.frente : verso;
    let itens = sequenciaDeAudio(html);
    if (lado === "verso") {
      const i = html.search(/<hr id=["']?answer["']?\s*\/?>/i);
      const daFrente = new Set(sons(c.frente));
      itens = itens.filter((it) => repetir === "tudo" || (repetir === "resposta" && i >= 0 ? it.pos >= i
        : "som" in it ? !daFrente.has(it.som) : i < 0 || it.pos >= i));
    }
    if (itens.some((it) => "fala" in it)) return itens;
    const parte = lado === "frente" ? html : parteDaResposta(verso);
    const voz = lado === "frente" ? prefVoz.pergunta : prefVoz.resposta;
    if (!prefVoz.automatica || !voz || sons(parte).length) return itens;
    const texto = textoFalado(parte);
    return texto ? [...itens, { fala: { texto, voz }, pos: html.length }] : itens;
  }
  // As opções de áudio do baralho (Opções > Áudio, as do Anki). Sem elas (núcleo antigo), o padrão
  // do Anki: toca sozinho e, ao repetir no verso, repete também a pergunta.
  // "Não tocar sozinho" vale também para a leitura automática do app: no Anki, o {{tts}} segue a mesma opção.
  const tocaSozinho = (c: NonNullable<typeof cartao>) => c.audio?.tocar_sozinho ?? true;
  const repeticao = (c: NonNullable<typeof cartao>) => (c.audio?.repetir_pergunta ?? true ? "tudo" : "resposta") as "tudo" | "resposta";
  const ladoAtual = () => cartao ? audioDoLado(cartao, revelado ? "verso" : "frente", versoComparado ?? cartao.verso, repeticao(cartao)) : [];

  /** idiomas sem voz neste aparelho: na leitura automática, só uma nota ao lado do "Ouvir de novo" */
  let semVoz = $state<string[]>([]);
  // cada chamada de tocar() ganha um número; uma nova interrompe a anterior
  let vez = 0;
  let pararSom: (() => void) | null = null;

  /** Toca um arquivo e resolve no fim. Arquivo que falta ou não toca é pulado, como no Anki;
   *  sem permissão para tocar (o iPhone sem toque recente) a sequência para. */
  function tocarSom(nome: string): Promise<"seguir" | "parar"> {
    return new Promise((pronto) => {
      let feito = false;
      const fim = (r: "seguir" | "parar") => { if (!feito) { feito = true; pararSom = null; pronto(r); } };
      const a = new Audio(urlMidia(nome));
      tocando = a;
      pararSom = () => { a.pause(); fim("parar"); };
      a.onended = () => fim("seguir");
      a.onerror = () => fim("seguir");
      a.play().catch((e) => fim(e instanceof DOMException && e.name === "NotAllowedError" ? "parar" : "seguir"));
    });
  }

  async function tocar(itens: ItemAudio[], pedido = false) {
    const minha = ++vez;
    pararSom?.();
    tocando?.pause();
    calar();
    const faltam: string[] = [];
    for (const it of itens) {
      if (minha !== vez) return;
      if ("som" in it) {
        if ((await tocarSom(it.som)) === "parar") return;
      } else {
        faltam.push(...(await falar([it.fala], prefVoz.velocidade)));
      }
    }
    if (minha !== vez) return;
    // não lê com a voz errada; na leitura automática não interrompe: fica uma nota junto do
    // "Ouvir de novo". O aviso aparece quando a pessoa pede para ouvir (R ou o botão).
    if (faltam.length) semVoz = [...new Set([...semVoz, ...faltam])];
    const novos = faltam.filter((l) => !avisados.has(l));
    if (!pedido || !novos.length || metaFeita || acabou) return;
    novos.forEach((l) => avisados.add(l));
    aviso = `Este aparelho não tem voz para ${novos.join(", ")}. ${ondeInstalarVoz()}`;
  }

  async function mostrarVerso(c: NonNullable<typeof cartao>) {
    let conferencia = "";
    let verso = c.verso;
    if (c.digitar) {
      try {
        const r = await nucleo.comparar(c.id, digitado);
        versoComparado = r.verso;
        verso = r.verso;
        if (digitado) {
          const aceitas = aceitasDe(c.frente);
          const ex = aceitas.length
            ? explicar(digitado, aceitas, (c.frente.match(/<i>\(([^)<]+)\)<\/i>/) ?? [, ""])[1])
            : null;
          explicacao = ex?.mensagem ?? "";
          conferencia = r.certo || ex?.certo
            ? (ex?.variante ? "Também está certo." : "Você digitou a resposta certa.")
            : "A resposta digitada tem diferenças; a comparação está no cartão.";
        }
      } catch (e) {
        aviso = `A comparação não saiu: ${e instanceof Error ? e.message : e}`;
      }
    }
    revelado = true;
    anuncio = `${conferencia} Resposta: ${textoDaResposta(verso)}`.trim();
  }

  async function revelar() {
    if (!cartao || revelado || ocupado) return;
    const c = cartao;
    ocupado = true;
    try {
      await mostrarVerso(c);
    } finally {
      ocupado = false;
    }
    if (tocaSozinho(c)) tocar(audioDoLado(c, "verso", versoComparado ?? c.verso));
  }

  /** Treino de fala: grava (G), e ao parar toca a sua voz e logo depois o modelo do cartão. */
  async function alternarGravacao() {
    if (!gravadorVisivel || !cartao || abrindoMic) return;
    if (!gravacao) {
      pararSom?.();
      tocando?.pause();
      calar();
      // enquanto o navegador pede o microfone, um segundo toque não abre outro
      abrindoMic = true;
      try {
        const g = await gravar();
        // a tela fechou durante a espera: solta o microfone na hora
        if (!vivo) { void g.parar(); return; }
        gravacao = g;
        gravandoCartao = cartao;
        aviso = "Gravando. Fale e aperte G (ou o botão) para ouvir.";
      } catch {
        aviso = "O microfone não abriu. Confira a permissão do microfone para o Ritfer.";
      } finally {
        abrindoMic = false;
      }
      return;
    }
    const g = gravacao;
    // o modelo é o do cartão em que a gravação começou, mesmo que a tela já tenha passado dele
    const c = gravandoCartao ?? cartao;
    const ladoVerso = revelado && c.id === cartao.id;
    gravacao = null;
    gravandoCartao = null;
    const audio = await g.parar();
    aviso = "A sua voz, e depois o modelo.";
    await tocarGravacao(audio);
    if (!vivo) return;
    tocar(audioDoLado(c, ladoVerso ? "verso" : "frente", ladoVerso ? versoComparado ?? c.verso : c.verso, repeticao(c)));
  }

  /** Depois de editar ou desfazer uma edição: o mesmo cartão, no mesmo lado, sem tocar o áudio de novo. */
  async function redesenhar() {
    const lado = revelado;
    const antes = cartao?.id;
    const f = await nucleo.fila();
    if (f.cartao?.id !== antes) { novoCartao(f); return; }
    fila = f;
    versoComparado = null;
    // o cartão que tinha falhado ao abrir pode ter sido corrigido na edição: tenta de novo
    refazerPalco?.();
    refazerPalco = null;
    if (lado && f.cartao) await mostrarVerso(f.cartao);
  }

  /** Bandeira do Anki (Ctrl+1 a Ctrl+7); a mesma de novo tira (o app só sabe a que pôs nesta sessão). */
  const bandeiras = new Map<number, number>();
  const CORES = ["", "vermelha", "laranja", "verde", "azul", "rosa", "turquesa", "roxa"];
  async function porBandeira(n: number) {
    if (!cartao || ocupado) return;
    const id = cartao.id;
    const nova = bandeiras.get(id) === n ? 0 : n;
    ocupado = true;
    try {
      await nucleo.bandeira([id], nova);
      bandeiras.set(id, nova);
      feitos.push("bandeira");
      ultimaNota = null;
      aviso = nova ? `Bandeira ${CORES[nova]}.` : "Bandeira tirada.";
    } catch (e) {
      aviso = `Não deu: ${e instanceof Error ? e.message : e}`;
    } finally {
      ocupado = false;
    }
  }

  /** Marca a nota (a etiqueta "marked" do Anki, tecla *); de novo desmarca. Entra no desfazer. */
  async function marcar() {
    if (!cartao || ocupado) return;
    ocupado = true;
    try {
      const n = await nucleo.notaLer({ card_id: cartao.id });
      const tem = n.etiquetas.some((t) => t.toLowerCase() === "marked");
      const etiquetas = tem ? n.etiquetas.filter((t) => t.toLowerCase() !== "marked") : [...n.etiquetas, "marked"];
      await nucleo.notaGravar(n.note_id, n.campos.map((c) => c.valor), etiquetas);
      feitos.push("marca");
      ultimaNota = null;
      aviso = tem ? "Nota desmarcada." : "Nota marcada.";
    } catch (e) {
      aviso = `Não deu: ${e instanceof Error ? e.message : e}`;
    } finally {
      ocupado = false;
    }
  }

  function editar() {
    if (!cartao || ocupado || editando) return;
    editando = true;
    abertoEm = performance.now();
  }

  async function editou(mudou: boolean) {
    if (!mudou) return;
    feitos.push("edicao");
    ultimaNota = null;
    await redesenhar();
    aviso = "Nota salva. Ctrl+Z desfaz a edição.";
  }

  /** Foca o campo da resposta digitada quando o cartão aparece. */
  function focar(el: HTMLInputElement) {
    requestAnimationFrame(() => el.focus({ preventScroll: true }));
  }

  async function responder(nota: 1 | 2 | 3 | 4) {
    if (!cartao || !revelado || ocupado) return;
    if (nota === 1) erradas.add(cartao.id);
    ocupado = true;
    try {
      pressionado = nota;
      saidaY = SAIDA[nota];
      setTimeout(() => (pressionado = null), 180);
      const ms = Math.round(performance.now() - inicioCartao);
      const resposta = await nucleo.responder(cartao.id, nota, ms);
      // o voo lê as posições agora e segue sozinho; o próximo cartão não espera por ele
      voarBatida(nota);
      // o som (se ligado em Dados > Preferências) soa quando a batida pousa no compasso
      tique(nota, semMovimento ? 0 : 0.24);
      anuncio = `${NOMES[nota - 1]}. Volta ${quandoVolta(cartao.rotulos[nota - 1] ?? "", resposta.volta_ms)}.`;
      ultimaNota = nota;
      feitos.push("resposta");
      batidas = [...batidas, nota];
      tempos = [...tempos, Math.min(ms, 60_000)];
      novoCartao(await nucleo.fila());
    } catch (e) {
      aviso = `A resposta não foi gravada: ${e instanceof Error ? e.message : e}`;
    } finally {
      ocupado = false;
    }
  }

  async function tirar(acao: "adiar" | "suspender") {
    if (!cartao || ocupado) return;
    ocupado = true;
    try {
      saidaY = 18;
      await (acao === "adiar" ? nucleo.adiar(cartao.id) : nucleo.suspender(cartao.id));
      feitos.push(acao);
      ultimaNota = null;
      await carregar();
      aviso = acao === "adiar" ? "Cartão adiado para amanhã." : "Cartão suspenso: não volta até você reativar.";
    } catch (e) {
      aviso = `Não deu: ${e instanceof Error ? e.message : e}`;
    } finally {
      ocupado = false;
    }
  }

  async function desfazer() {
    if (ocupado || !feitos.length) return;
    ocupado = true;
    try {
      const r = await nucleo.desfazer();
      if (r.ok) {
        const ultimo = feitos.pop();
        ultimaNota = null;
        fimSessao = 0;
        if (ultimo === "resposta" || ultimo === "adiar" || ultimo === "suspender") await carregar();
        if (ultimo === "resposta") {
          batidas = batidas.slice(0, -1);
          tempos = tempos.slice(0, -1);
          if (cartao) await mostrarVerso(cartao);
          aviso = "Resposta desfeita. Responda de novo.";
        } else if (ultimo === "edicao" || ultimo === "marca") {
          await redesenhar();
          aviso = ultimo === "marca" ? "A marca foi desfeita." : "A edição foi desfeita.";
        } else if (ultimo === "bandeira") {
          aviso = "A bandeira foi desfeita.";
        } else {
          aviso = ultimo === "adiar" ? "O cartão voltou para hoje." : "O cartão foi reativado.";
        }
      } else {
        // a pilha do Anki foi limpa (uma sincronização, a virada do dia): não há como voltar
        feitos = [];
        ultimaNota = null;
        aviso = "Não há mais o que desfazer.";
      }
    } catch (e) {
      aviso = `O desfazer não deu: ${e instanceof Error ? e.message : e}`;
    } finally {
      ocupado = false;
    }
  }

  function tecla(e: KeyboardEvent) {
    if (e.repeat || e.altKey || e.metaKey || editando) return;
    // num campo de texto as teclas são do texto (o campo trata o próprio Enter e Esc)
    if ((e.target as HTMLElement | null)?.closest?.("input, textarea, select, [contenteditable]")) return;
    if (e.ctrlKey) {
      if (e.key.toLowerCase() === "z") { e.preventDefault(); desfazer(); }
      else if (/^[1-7]$/.test(e.key) && !(metaFeita || acabou)) { e.preventDefault(); porBandeira(Number(e.key)); }
      return;
    }
    if (e.key === "?") { e.preventDefault(); atalhosAbertos = !atalhosAbertos; return; }
    if (e.key === "Escape") { if (atalhosAbertos) { atalhosAbertos = false; return; } sair(); return; }
    if (metaFeita || acabou) {
      if (e.key === "Enter") { e.preventDefault(); sair(); }
      return;
    }
    if (e.key === "r" || e.key === "R") { if (cartao) tocar(ladoAtual(), true); return; }
    if ((e.key === "g" || e.key === "G") && gravadorVisivel) { e.preventDefault(); alternarGravacao(); return; }
    if (e.key === "-") { tirar("adiar"); return; }
    if (e.key === "s" || e.key === "S" || e.key === "@") { tirar("suspender"); return; }
    if (e.key === "*") { e.preventDefault(); marcar(); return; }
    if (e.key === "e" || e.key === "E") { e.preventDefault(); editar(); return; }
    if ((e.key === "f" || e.key === "F") && revelado) { e.preventDefault(); fraseAberta = true; return; }
    if (!revelado && (e.key === " " || e.key === "Enter")) { e.preventDefault(); revelar(); return; }
    if (revelado) {
      if (e.key === " " || e.key === "Enter") { e.preventDefault(); responder(notaDoEspaco(botoes)); return; }
      if (["1", "2", "3", "4"].includes(e.key)) responder(Number(e.key) as 1 | 2 | 3 | 4);
    }
  }

  $effect(() => {
    if (!aviso) return;
    const t = setTimeout(() => (aviso = ""), 3200);
    return () => clearTimeout(t);
  });

  onMount(() => {
    carregar();
    lerBotoes().then((p) => (botoes = p));
    prepararLemas();
    nucleo.marcasLer().then((ms) => {
      const m = new Map<number, string>();
      for (const x of [...ms].sort((a, b) => a.em - b.em)) if (x.t === "dica" && x.nid) { if (x.texto) m.set(x.nid, x.texto); else m.delete(x.nid); }
      dicas = m;
    }).catch(() => {});
    return () => { vivo = false; vez++; pararSom?.(); tocando?.pause(); calar(); gravacao?.parar(); };
  });
</script>

<svelte:window onkeydown={tecla} />

<div class="estudo">
  <header class="topo">
    <button class="voltar" onclick={sair} aria-label="Voltar para Hoje (Esc)">
      <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="M10 3 5 8l5 5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" /></svg>
      <span>Hoje</span>
    </button>
    <div class="onde">
      <strong>{baralho}</strong>
      {#if tipo && !metaFeita && !acabou}<span class="so-leitor">{tipo}</span>{/if}
    </div>
    <div class="contagens" role="group" aria-label="Restam {contagens.novos} novos, {contagens.aprendizado} aprendendo, {contagens.revisao} para revisar">
      <span class="c-novo">{contagens.novos} <small>{contagens.novos === 1 ? "novo" : "novos"}</small></span>
      <span class="c-aprendizado">{contagens.aprendizado} <small>aprendendo</small></span>
      <span class="c-revisao">{contagens.revisao} <small>revisar</small></span>
    </div>
  </header>

  {#if !vazioDesdeOInicio}
    <div class="progresso">
      <Compasso meta={alvo} {batidas} {antes} fechado={metaFeita || acabou} />
      <span class="placar"><strong>{antes + batidas.length}</strong> de {antes + alvo}</span>
    </div>
  {:else}
    <div></div>
  {/if}

  {#if metaFeita || acabou}
    {#if vazioDesdeOInicio}
    <section class="fim" in:fly={{ y: 16, duration: 420, easing: quintOut }}>
      <h1>Este baralho não tem nada para hoje.</h1>
      <p class="ritmo-fim">
        Os cartões dele já foram revistos, ou ainda não venceram.
        {#if amanha}Amanhã {amanha === 1 ? "vence 1 cartão" : `vencem ${amanha} cartões`} deste baralho.{:else if amanha === 0}Amanhã também não vence nenhum.{/if}
      </p>
      <p class="nota-fim">Estudar outro baralho não mexe neste.</p>
      <div class="acoes">
        <button class="primario" onclick={sair} disabled={saindo}>{saindo ? "Salvando…" : "Voltar para Hoje"} <kbd>Enter</kbd></button>
        {#if adiados}<button onclick={trazerAdiados} disabled={ocupado}>Trazer os adiados de volta ({adiados})</button>{/if}
        {#if onbaralhos}<button onclick={onbaralhos}>Escolher outro baralho</button>{/if}
      </div>
    </section>
    {:else}
    <section class="fim" in:fly={{ y: 16, duration: 420, easing: quintOut }}>
      <h1>
        {#if metaFeita && origem === "plano"}A cota de hoje está feita.
        {:else if metaFeita}Sessão concluída.
        {:else}Nada mais para hoje neste baralho.{/if}
      </h1>
      <dl class="resumo">
        <div><dt>Respostas</dt><dd>{batidas.length}</dd></div>
        <div><dt>Tempo</dt><dd>{duracao}</dd></div>
        {#if segMedio}<div><dt>Por cartão</dt><dd>{segMedio.toFixed(segMedio < 1 ? 2 : 1).replace(".", ",")} s</dd></div>{/if}
      </dl>
      {#if batidas.length}
        <ul class="por-nota" aria-label="Respostas por nota">
          {#each NOMES as nome, i (nome)}
            <li style:--cor="var(--nota-{i + 1})" style:--parte={porNota[i] / batidas.length}>
              <span class="barra"></span>
              <span class="rotulo">{nome}</span>
              <span class="valor">{porNota[i]}</span>
            </li>
          {/each}
        </ul>
      {/if}
      {#if batidas.length > 1}
        <p class="ritmo-fim">
          {#if porNota[0] === 0}Nenhum "De novo" nesta sessão.{:else if porNota[0] === 1}Um cartão voltou com "De novo".{:else}{porNota[0]} cartões voltaram com "De novo".{/if}
        </p>
      {/if}
      {#if metaFeita && origem === "plano"}
        <p class="nota-fim">O plano recalcula amanhã com o que sobrou.</p>
      {/if}
      {#if diasNaSemana !== null}
        <p class="nota-fim">Você estudou em {diasNaSemana} dos últimos 7 dias.</p>
      {/if}
      {#if emPwa && feitos.length}
        <p class="nota-fim gravacao" role="status">{gravando ? "Salvando…" : "Salvo no aparelho."}</p>
      {/if}
      <div class="acoes" bind:clientHeight={altBase}>
        <button class="primario" onclick={sair} disabled={saindo}>{saindo ? "Salvando…" : "Voltar para Hoje"} <kbd>Enter</kbd></button>
        {#if metaFeita && !acabou}
          <button onclick={() => { continuar = true; fimSessao = 0; }}>Continuar estudando</button>
        {/if}
        {#if acabou && adiados}<button onclick={trazerAdiados} disabled={ocupado}>Trazer os adiados de volta ({adiados})</button>{/if}
        {#if onouvir && batidas.length}<button onclick={onouvir}>Ouvir os cartões de hoje</button>{/if}
        <!-- no celular não há Ctrl+Z: um toque errado no último cartão ainda tem volta aqui -->
        {#if feitos.length}
          <button class="leve" onclick={desfazer} disabled={ocupado}>
            {feitos[feitos.length - 1] === "resposta" ? "Desfazer a última resposta" : "Desfazer"} <kbd>Ctrl Z</kbd>
          </button>
        {/if}
      </div>
    </section>
    {/if}
  {:else}
    <div class="miolo">
      <div class="cena">
        {#if cartao}
          {#key cartao.id}
            <div class="cartao" in:fly={{ y: 20, duration: 200, easing: quintOut, opacity: 0 }} out:fly={{ y: saidaY, duration: 120, easing: cubicOut, opacity: 0 }}>
              <!-- um cartão que quebra ao montar (HTML estranho de um deck antigo) não trava a
                   sessão: aparece um aviso no lugar dele, e os botões continuam valendo -->
              <svelte:boundary onerror={(e, refazer) => { console.error("cartão não abriu", e); refazerPalco = refazer; }}>
                <PalcoCartao cartao={cartaoVisto ?? cartao} {revelado}
                  ontocar={comCampo ? undefined : () => { if (!revelado) revelar(); }} />
                {#snippet failed()}
                  <div class="cartao-falhou" role="alert">
                    <p><strong>Este cartão não abriu.</strong> O HTML dele tem algo que o app não leu.</p>
                    <div class="clinica-acoes">
                      <button class="pedir-dica" onclick={editar} disabled={ocupado}>Editar</button>
                      <button class="pedir-dica" onclick={() => tirar("adiar")} disabled={ocupado}>Adiar para amanhã</button>
                    </div>
                  </div>
                {/snippet}
              </svelte:boundary>
            </div>
          {/key}
        {/if}
      </div>

      {#if cartao}
        <div class="controles" bind:clientHeight={altBase}>
          {#if comCampo && !revelado}
            <label class="digitar" in:fade={{ duration: 120 }}>
              <span class="so-leitor">Digite a resposta e aperte Enter para conferir</span>
              <input
                bind:value={digitado}
                use:focar
                placeholder="Digite a resposta"
                autocomplete="off"
                autocapitalize="off"
                spellcheck="false"
                enterkeyhint="done"
                disabled={ocupado}
                onkeydown={(e) => {
                  if (e.key === "Enter" && !e.isComposing) { e.preventDefault(); revelar(); }
                  // o campo vazio não tem o que desfazer: o Ctrl+Z volta a resposta anterior, como no Anki
                  else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z" && !digitado) { e.preventDefault(); desfazer(); }
                  else if (e.key === "Escape") { e.preventDefault(); e.currentTarget.blur(); }
                }}
              />
            </label>
          {/if}
          {#if !revelado}
            <button class="mostrar" onclick={revelar} in:fade={{ duration: 120 }}>
              {comCampo ? "Conferir resposta" : "Mostrar resposta"} <kbd>{comCampo ? "Enter" : "Espaço"}</kbd>
            </button>
          {:else}
            {#if explicacao}<p class="explicacao" role="status">{explicacao}</p>{/if}
            {#key cartao.id}<FraseAncora frente={cartao.frente} verso={cartao.verso} bind:abrir={fraseAberta} />{/key}
            {#if precisaDica && dicaAtual}
              <p class="explicacao dica" role="note"><strong>Sua dica:</strong> {dicaAtual}</p>
            {:else if precisaDica && cartao.note_id}
              {#if escrevendoDica}
                <form class="nova-dica" onsubmit={(e) => { e.preventDefault(); guardarDica(); }}>
                  <input bind:value={novaDica} use:focar placeholder="Uma associação, um som parecido, uma imagem mental" aria-label="Dica para lembrar este cartão" />
                  <button type="submit" disabled={!novaDica.trim()}>Guardar</button>
                </form>
              {:else if (cartao.lapsos ?? 0) >= 4}
                <!-- a clínica do cartão difícil: esquecido 4 vezes ou mais costuma ser o cartão, não a pessoa -->
                <div class="clinica" role="note">
                  <p>Esquecido {cartao.lapsos} vezes. Costuma ser o cartão, não você.</p>
                  <div class="clinica-acoes">
                    <button class="pedir-dica" onclick={editar} title="Uma pergunta só, mais contexto, ou dividir em dois cartões">Reescrever <kbd>E</kbd></button>
                    <button class="pedir-dica" onclick={() => (escrevendoDica = true)}>Criar uma dica</button>
                    <button class="pedir-dica" onclick={() => tirar("suspender")} title="Sai das revisões até você reativar (Baralhos, Suspensos)">Deixar de lado</button>
                  </div>
                </div>
              {:else}
                <button class="pedir-dica" onclick={() => (escrevendoDica = true)}>Este cartão está difícil: criar uma dica para lembrar</button>
              {/if}
            {/if}
            <div class="notas" class:duas={notasVisiveis.length === 2} role="group" aria-label="Quão bem você lembrou">
              {#each notasVisiveis as n, j (n)}
                {@const i = n - 1}
                {@const nome = NOMES[i]}
                <button
                  class="nota"
                  class:pressionado={pressionado === i + 1}
                  data-nota={i + 1}
                  style:--cor="var(--nota-{i + 1})"
                  style:--cor-texto="var(--nota-{i + 1}-texto)"
                  style:--i={j}
                  disabled={ocupado}
                  onclick={() => responder((i + 1) as 1 | 2 | 3 | 4)}
                  title="{SIGNIFICA[i]}. Volta em {cartao.rotulos[i] ?? ''}."
                >
                  <span class="nome">{nome}</span>
                  <span class="intervalo">{cartao.rotulos[i] ?? ""}</span>
                  <kbd>{i + 1}</kbd>
                </button>
              {/each}
            </div>
          {/if}
          <div class="secundarios">
            <button onclick={desfazer} disabled={!feitos.length || ocupado}
              title={ultimaNota ? `Desfazer a resposta anterior (${NOMES[ultimaNota - 1]})` : "Desfazer a última ação"}
              aria-label={ultimaNota ? `Desfazer a resposta anterior, ${NOMES[ultimaNota - 1]}` : "Desfazer"}>
              Desfazer <kbd>Ctrl Z</kbd>
            </button>
            {#if sequenciaDeAudio(cartao.frente).length || sequenciaDeAudio(cartao.verso).length || ladoAtual().length}
              <button onclick={() => tocar(ladoAtual(), true)}
                title={semVoz.length ? `Este aparelho não tem voz para ${semVoz.join(", ")}` : undefined}>Ouvir de novo{#if semVoz.length}<span class="sem-voz"> (sem voz {semVoz.join(", ")})</span>{/if} <kbd>R</kbd></button>
            {/if}
            {#if gravadorVisivel}
              <button class:gravando={!!gravacao} onclick={alternarGravacao} aria-pressed={!!gravacao}
                title="Grave a sua pronúncia; ao parar, você ouve a sua voz e depois o modelo">
                {#if gravacao}<span class="rec" aria-hidden="true"></span>Parar e comparar{:else}Gravar minha voz{/if} <kbd>G</kbd>
              </button>
            {/if}
            <button onclick={editar} disabled={ocupado} title="Corrigir a nota deste cartão">Editar <kbd>E</kbd></button>
            <button onclick={() => tirar("adiar")} disabled={ocupado} title="O cartão sai da fila de hoje e volta amanhã">Adiar <kbd>-</kbd></button>
            <button onclick={() => tirar("suspender")} disabled={ocupado} title="O cartão sai das revisões até você reativar">Suspender <kbd>S</kbd></button>
          </div>
        </div>
      {/if}
    </div>
  {/if}

  {#if atalhosAbertos}
    <div class="atalhos-caixa" role="dialog" aria-label="Atalhos de teclado">
      <div class="atalhos-cab"><strong>Atalhos</strong><button onclick={() => (atalhosAbertos = false)}>Fechar <kbd>Esc</kbd></button></div>
      <Atalhos so="Estudo" />
    </div>
  {/if}

  {#if editando && cartao}
    <EditarNota
      alvo={{ card_id: cartao.id }}
      onfechar={() => { editando = false; inicioCartao += performance.now() - abertoEm; }}
      onsalvou={editou}
    />
  {/if}

  <p class="so-leitor" aria-live="polite">{anuncio}</p>
  {#if aviso}
    <div class="aviso" role="status" style:--acima="{altBase}px" transition:fly={{ y: celular ? 8 : -8, duration: 200 }}>{aviso}</div>
  {/if}
</div>

<style>
  .estudo {
    max-width: 860px;
    margin: 0 auto;
    padding: var(--e4) var(--e5) var(--e5);
    min-height: 100dvh;
    display: grid;
    grid-template-rows: auto auto 1fr;
    gap: var(--e4);
  }
  .estudo > * { min-width: 0; }
  .topo {
    display: grid;
    grid-template-columns: auto 1fr auto;
    align-items: center;
    gap: var(--e4);
    min-height: 44px;
  }
  .voltar {
    border: 0;
    background: none;
    padding: 6px 10px 6px 4px;
    margin-left: -4px;
    border-radius: 999px;
    color: var(--grafite);
    cursor: pointer;
    display: inline-flex;
    gap: 2px;
    align-items: center;
    font-weight: 520;
    transition: color var(--d-rapida), background var(--d-rapida);
  }
  .voltar:hover { color: var(--tinta); background: var(--superficie-2); }
  .onde { display: flex; align-items: baseline; gap: var(--e3); min-width: 0; }
  .onde strong { font-weight: 580; color: var(--grafite); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .contagens { display: flex; gap: var(--e3); font-weight: 650; font-stretch: var(--largura-titulo); font-size: var(--t0); }
  .contagens small { font-size: var(--t-1); font-weight: 500; font-stretch: 100%; color: var(--grafite); }
  .c-novo { color: var(--c-novo); }
  .c-aprendizado { color: var(--c-aprendizado); }
  .c-revisao { color: var(--c-revisao); }

  .progresso { display: flex; align-items: center; gap: var(--e4); }
  .progresso :global(.compasso) { flex: 1; }
  .placar { margin-left: auto; color: var(--grafite); font-size: var(--t-1); white-space: nowrap; line-height: 1; }
  .placar strong { color: var(--tinta); font-weight: 680; font-size: var(--t0); }

  /* o cartão e os controles andam juntos, no meio da tela */
  .miolo {
    display: grid;
    align-content: start;
    gap: var(--e5);
    padding-top: clamp(var(--e4), 9vh, 104px);
    padding-bottom: var(--e6);
  }
  .cena { display: grid; }
  .cartao { grid-area: 1 / 1; }

  .controles { display: grid; gap: var(--e3); }
  .nova-dica { display: flex; gap: var(--e2); margin: 0 0 var(--e2); }
  .nova-dica input { flex: 1; font: inherit; color: var(--tinta); background: var(--superficie); border: 1px solid var(--linha); border-radius: var(--r-controle); padding: 8px 10px; }
  .nova-dica button, .pedir-dica { font: inherit; border: 1px solid var(--linha); background: var(--superficie); color: var(--tinta); border-radius: var(--r-controle); padding: 6px 12px; cursor: pointer; }
  .pedir-dica { display: block; margin: 0 auto var(--e2); color: var(--grafite); font-size: var(--t-1); }
  .clinica { display: grid; justify-items: center; gap: var(--e1); margin: 0 auto var(--e2); text-align: center; }
  .clinica p { margin: 0; color: var(--quase-texto); font-size: var(--t-1); font-weight: 600; }
  .clinica-acoes { display: flex; flex-wrap: wrap; gap: var(--e2); justify-content: center; }
  .clinica-acoes .pedir-dica { margin: 0; }
  .explicacao { margin: 0 0 var(--e2); padding: 8px 12px; border-left: 3px solid var(--marca); background: var(--superficie); border-radius: 0 var(--r-controle) var(--r-controle) 0; }
  .digitar { display: grid; }
  .digitar input {
    font: inherit;
    /* 16 px no mínimo: o iPhone não amplia a tela ao focar */
    font-size: max(1rem, var(--t1));
    color: var(--tinta);
    background: var(--superficie);
    border: 1px solid var(--linha-forte);
    border-radius: var(--r-controle);
    padding: 14px 16px;
    min-height: 52px;
    box-sizing: border-box;
    width: 100%;
  }
  .digitar input::placeholder { color: var(--grafite); }
  .digitar input:focus-visible { outline: 2px solid var(--foco); outline-offset: 0; border-color: transparent; }
  .mostrar {
    width: 100%;
    border: 0;
    border-radius: var(--r-controle);
    padding: 16px;
    background: var(--tinta);
    color: var(--papel);
    font-weight: 620;
    display: inline-flex;
    justify-content: center;
    align-items: center;
    gap: var(--e3);
    cursor: pointer;
    transition: transform var(--d-rapida) var(--mola);
  }
  .mostrar:active { transform: scale(0.99); }
  .mostrar kbd, .primario kbd { color: inherit; border-color: color-mix(in srgb, var(--papel) 30%, transparent); }
  .notas { display: grid; grid-template-columns: repeat(4, 1fr); gap: var(--e2); }
  /* dois botões: mais largos e mais altos, centrados sob o cartão */
  .notas.duas { grid-template-columns: repeat(2, 1fr); max-width: 520px; margin-inline: auto; width: 100%; }
  .notas.duas .nota { min-height: 64px; }
  .nota {
    position: relative;
    border: 1px solid var(--linha);
    background: var(--superficie);
    border-radius: var(--r-controle);
    padding: 12px 12px 10px;
    display: grid;
    grid-template-columns: 1fr auto;
    grid-template-areas: "nome tecla" "intervalo tecla";
    text-align: left;
    gap: 2px var(--e2);
    cursor: pointer;
    overflow: hidden;
    animation: entra 180ms var(--mola) both;
    animation-delay: calc(var(--i) * 25ms);
    transition: border-color var(--d-rapida), transform var(--d-rapida) var(--mola);
  }
  .nota::before {
    content: "";
    position: absolute;
    inset: 0;
    background: var(--cor);
    opacity: 0;
    transition: opacity var(--d-rapida);
  }
  @media (hover: hover) {
    .nota:hover { border-color: var(--cor); }
    .nota:hover::before { opacity: 0.07; }
  }
  .nota:active, .nota.pressionado { transform: scale(0.97); border-color: var(--cor); }
  .nota.pressionado::before { opacity: 0.14; }
  .nota:disabled { cursor: progress; }
  /* o intervalo é a informação de ritmo: ele lidera, o nome da nota acompanha */
  .nome { grid-area: nome; font-weight: 560; font-size: var(--t-1); color: var(--grafite); position: relative; }
  .intervalo { grid-area: intervalo; color: var(--cor-texto); font-weight: 680; font-stretch: var(--largura-titulo); font-size: var(--t1); letter-spacing: 0.005em; line-height: 1.2; position: relative; }
  .nota kbd { grid-area: tecla; align-self: center; position: relative; }
  /* botão estreito (fonte grande, zoom): a tecla sai e o nome não quebra no meio */
  .nota { container-type: inline-size; }
  @container (max-width: 7.5rem) { .nota kbd { display: none; } }
  @keyframes entra { from { opacity: 0; transform: translateY(6px); } to { opacity: 1; transform: none; } }
  :global(.batida-voando) {
    position: fixed;
    left: -5px;
    top: -5px;
    width: 10px;
    height: 10px;
    border-radius: 50%;
    pointer-events: none;
    z-index: 50;
  }

  .secundarios { display: flex; flex-wrap: wrap; gap: var(--e1); justify-content: center; }
  .secundarios button {
    border: 0;
    background: none;
    color: var(--grafite);
    font-size: 0.8125rem;
    font-weight: 520;
    display: inline-flex;
    gap: var(--e2);
    align-items: center;
    cursor: pointer;
    min-height: 44px;
    padding: 0 var(--e3);
    border-radius: var(--r-controle);
  }
  .secundarios button:hover:not(:disabled) { color: var(--tinta); background: var(--superficie-2); }
  .secundarios button:disabled { opacity: 0.55; cursor: default; }
  .secundarios button.gravando { color: var(--nota-1-texto); background: color-mix(in srgb, var(--nota-1) 10%, transparent); }
  .rec { width: 8px; height: 8px; border-radius: 50%; background: var(--nota-1); }
  @media (prefers-reduced-motion: no-preference) { .rec { animation: rec 1s ease-in-out infinite alternate; } }
  @keyframes rec { to { opacity: 0.35; } }

  .atalhos-caixa { position: fixed; right: var(--e5); bottom: var(--e5); z-index: 30; width: min(460px, calc(100vw - 2 * var(--e4))); max-height: 80vh; overflow: auto; background: var(--superficie); border-radius: var(--r-palco); padding: var(--e4) var(--e5); box-shadow: 0 16px 48px rgb(0 0 0 / 0.35), 0 0 0 1px var(--linha-forte); }
  .atalhos-cab { display: flex; justify-content: space-between; align-items: center; margin-bottom: var(--e3); }
  .atalhos-cab button { font: inherit; border: 0; background: none; color: var(--grafite); cursor: pointer; }
  .fim { align-self: center; max-width: 520px; width: 100%; padding-bottom: var(--e7); display: grid; gap: var(--e5); }
  .fim h1 { margin: 0; font-size: var(--t4); font-weight: var(--peso-titulo); font-stretch: var(--largura-titulo); letter-spacing: -0.012em; line-height: 1.08; text-wrap: balance; }
  .resumo { margin: 0; display: flex; gap: var(--e6); }
  .resumo div { display: grid; gap: 2px; }
  .resumo dt { font-size: var(--t-1); color: var(--grafite); }
  .resumo dd { margin: 0; font-size: var(--t2); font-weight: 660; font-stretch: var(--largura-titulo); }
  .por-nota { list-style: none; margin: 0; padding: 0; display: grid; gap: var(--e2); }
  .por-nota li { display: grid; grid-template-columns: 6.5em 1fr 2.5em; align-items: center; gap: var(--e3); font-size: var(--t-1); }
  .por-nota .barra {
    grid-column: 2;
    grid-row: 1;
    height: 5px;
    border-radius: 999px;
    background: linear-gradient(90deg, var(--cor) calc(var(--parte) * 100%), var(--superficie-2) 0);
    transform-origin: left;
    animation: enche var(--d-lenta) var(--mola) both;
  }
  .por-nota .rotulo { grid-column: 1; grid-row: 1; color: var(--grafite); }
  .por-nota .valor { grid-column: 3; grid-row: 1; text-align: right; font-weight: 620; }
  @keyframes enche { from { transform: scaleX(0); } to { transform: none; } }
  .nota-fim { margin: 0; color: var(--grafite); }
  .ritmo-fim { margin: 0; color: var(--tinta); max-width: 46ch; }
  .acoes { display: flex; gap: var(--e3); flex-wrap: wrap; }
  .acoes button {
    border: 1px solid var(--linha-forte);
    background: none;
    border-radius: var(--r-controle);
    padding: 11px 16px;
    font-weight: 600;
    cursor: pointer;
    display: inline-flex;
    gap: var(--e3);
    align-items: center;
  }
  /* a ação que fecha a sessão vai no acento, como o Começar do Hoje */
  .acoes .primario { background: var(--marca); color: var(--marca-tinta); box-shadow: 0 3px 0 var(--marca-sombra); border-color: transparent; font-weight: 700; }
  .acoes .primario:active { transform: translateY(3px); box-shadow: none; }
  .acoes .primario kbd { border-color: color-mix(in srgb, var(--marca-tinta) 45%, transparent); }

  .acoes .leve { border-color: transparent; color: var(--grafite); font-weight: 560; }
  .acoes .leve:hover:not(:disabled) { color: var(--tinta); background: var(--superficie-2); }
  .cartao-falhou { background: var(--superficie); border-radius: var(--r-palco); box-shadow: var(--sombra-palco); padding: var(--e5); display: grid; gap: var(--e3); justify-items: center; text-align: center; }
  .cartao-falhou p { margin: 0; color: var(--grafite); max-width: 40ch; }
  .cartao-falhou strong { color: var(--tinta); }

  .sem-voz { color: var(--grafite); font-weight: 400; }
  .aviso {
    position: fixed;
    left: 50%;
    top: calc(var(--e5) + env(safe-area-inset-top));
    transform: translateX(-50%);
    background: var(--tinta);
    color: var(--papel);
    padding: 10px 16px;
    border-radius: 999px;
    font-size: var(--t-1);
    box-shadow: 0 10px 30px -10px rgb(0 0 0 / 0.4);
  }

  @media (max-width: 35em) {
    .estudo {
      padding: var(--e2) var(--e3) calc(var(--e3) + env(safe-area-inset-bottom));
      gap: var(--e3);
      grid-template-rows: auto auto 1fr;
    }
    /* no celular o cartão fica no alto e os botões embaixo, ao alcance do polegar */
    /* no celular o cartão fica no meio do espaço livre e os botões embaixo, ao alcance do polegar */
    .miolo { grid-template-rows: 1fr auto; align-content: stretch; padding: 0; gap: var(--e4); }
    .cena { align-content: center; padding-bottom: var(--e6); }
    .fim { align-self: stretch; padding: var(--e6) 0 0; display: flex; flex-direction: column; }
    /* a ação do fim fica embaixo, ao alcance do polegar */
    /* um botão por linha, o principal em cima e na largura toda: nada quebra em 3 linhas */
    .fim .acoes { margin-top: auto; flex-direction: column; gap: var(--e2); }
    .fim .acoes button { justify-content: center; min-height: 52px; width: 100%; }
    .fim .acoes .leve { min-height: 44px; }
    .aviso {
      top: auto;
      bottom: calc(var(--acima, 0px) + var(--e3) + env(safe-area-inset-bottom));
      max-width: calc(100vw - 2 * var(--e4));
      width: max-content;
      text-align: center;
      border-radius: 18px;
    }
    .notas { gap: 6px; }
    .nota { min-height: 56px; padding: 12px 6px 10px; grid-template-columns: 1fr; grid-template-areas: "nome" "intervalo"; text-align: center; }
    .nota kbd { display: none; }
    /* o compasso e o "x de y" já dizem o que falta: as contagens saem no celular */
    .contagens { display: none; }
    .nome { font-size: var(--t-1); }
    .intervalo { font-size: var(--t0); }
    .secundarios kbd, .mostrar kbd, .primario kbd { display: none; }
    .mostrar { padding: 18px; }
    .resumo { gap: var(--e5); }
  }
</style>
