<!--
  A lição pronta: uns cinco minutos já montados, que misturam ouvir, entender, montar, notar e falar sobre uma
  capacidade da trilha. Os itens são escolhidos em licao.ts; aqui eles viram tela, um de cada vez, e cada resposta
  fica gravada no exercício de origem. Fechar no meio não perde nada: a lição de hoje volta no mesmo passo.
  Copyright (C) 2026 Alyssom Fernandes
  Licença: GNU AGPL-3.0-or-later
-->
<script lang="ts">
  import { onMount, setContext, tick } from "svelte";
  import { lingua } from "../lingua/atual.svelte";
  import { apoio, textos, tokensDe, type ApoioLingua } from "../lingua/conteudo";
  import { apoioDoItem } from "../lingua/exercicios/apoio";
  import Duplo from "../lingua/exercicios/Duplo.svelte";
  import Escolha from "../lingua/exercicios/Escolha.svelte";
  import Kana from "../lingua/exercicios/Kana.svelte";
  import Kanji from "../lingua/exercicios/Kanji.svelte";
  import Letras from "../lingua/exercicios/Letras.svelte";
  import Montar from "../lingua/exercicios/Montar.svelte";
  import type { RespostaTela } from "../lingua/exercicios/tela";
  import Tocar from "../lingua/exercicios/Tocar.svelte";
  import { letrasJa } from "../lingua/letrasJa.svelte";
  import { ouvirFala } from "../lingua/tocador";
  import { acertoNoPadrao, dia, registrar, somarTempo } from "./armazem";
  import { parar } from "./audio";
  import { capacidades, contrastes, dialogos, perguntas, proprios, situacoes } from "./conteudo";
  import { destacar } from "./destaques";
  import { lerFiltros } from "./catalogo";
  import Exercicio from "./Exercicio.svelte";
  import { avancarLicao, comecarLicao, montarLicao, passoDe, progressoLicao, responderLicao, resultadoDe, semFalar, semPecasAMais, type Andamento, type Material } from "./licao";
  import Escrever from "./licao/Escrever.svelte";
  import Fecho, { type FraseDaLicao } from "./licao/Fecho.svelte";
  import Ouvir from "./licao/Ouvir.svelte";
  import Repetir from "./licao/Repetir.svelte";
  import Responder from "./licao/Responder.svelte";
  import { guardarLicao, largarLicao, licaoPelaMetade, passadoDe } from "./licaoDeAgora";
  import Roleplay from "./Roleplay.svelte";
  import { semSom } from "./semSom.svelte";

  let { capacidade, onvoltar, onabrir }: { /** a que a pessoa escolheu; sem ela, a da vez */ capacidade?: string; onvoltar: () => void; onabrir?: (ex: string, arg?: string) => void } = $props();
  setContext("ritfer:licao", true);

  let m = $state.raw<Material | null>(null);
  let a = $state.raw<Andamento | null>(null), ap = $state.raw<ApoioLingua | null>(null), erro = $state(""), mudo = $state(false), aberta = $state(true), perguntando = $state(false);
  let guardadas = $state<Set<string>>(new Set());
  const p = $derived(a && semPecasAMais(a, passoDe(a) ?? a.licao.passos[0])), acabou = $derived(!!a && !passoDe(a));
  const fim = $derived(a && acabou ? resultadoDe(a) : null);

  // o tempo com a lição à vista: fechar a tela ou trocar de app não conta
  let desde = 0;
  const conta = () => { const n = desde ? performance.now() - desde : 0; desde = document.visibilityState === "visible" ? performance.now() : 0; return n; };
  onMount(() => {
    void abrir();
    const mudou = () => { const n = conta(); if (a && n) a = { ...a, gasto: a.gasto + n }; };
    document.addEventListener("visibilitychange", mudou);
    return () => { document.removeEventListener("visibilitychange", mudou); parar(); };
  });
  async function abrir() {
    try {
      const [cs, ct, dl, st, pg, pr, tx, x, meia] = await Promise.all([capacidades(), contrastes(), dialogos(), situacoes(), perguntas(), proprios(), textos(lingua.id), apoio(lingua.id), licaoPelaMetade()]);
      m = { capacidades: cs, contrastes: ct, dialogos: dl, situacoes: st, perguntas: pg, proprios: pr, textos: tx }; ap = x;
      if (meia && (!capacidade || meia.licao.capacidade === capacidade)) { a = meia; conta(); } else if (lingua.id === "ja" && (await letrasJa.carregar(), letrasJa.perguntar)) perguntando = true;
      else await nova(capacidade);
    } catch (e) { erro = (e as Error).message; }
  }
  async function nova(qual?: string) {
    const licao = montarLicao(m!, await passadoDe(m!.capacidades), {
      lingua: lingua.id, dia: dia(), capacidade: qual,
      // no japonês, a pontuação fica com a palavra de antes
      cortar: lingua.id === "ja" ? (t) => tokensDe(ap!, t).reduce<string[]>((l, k) => { if (k.palavra || !l.length) l.push(k.t); else l[l.length - 1] += k.t; return l; }, []) : undefined,
    });
    if (!licao) { erro = "Esta capacidade ainda não tem lição pronta."; return; }
    guardadas = new Set(); conta();
    a = comecarLicao(licao); mudo = lerFiltros().has("semMic");
    if (mudo) a = semFalar(a);
    void guardarLicao(a);
    scrollTo(0, 0);
  }

  function respondeu(r: RespostaTela) {
    if (!a || !p) return;
    const primeira = !a.fila[a.i].volta;
    aberta = false;
    if (p.tela === "letra" && primeira) letrasJa.respondeu(p.x.id, r.ok);
    if (p.reg && !r.semSom) void registrar({ tipo: p.reg.tipo, item: p.reg.item, ok: r.ok, detalhe: { ...r.detalhe, licao: a.licao.id, ...(p.reg.nivel ? { nivel: p.reg.nivel } : {}), ...(primeira ? {} : { volta: true }), ...(r.ok ? {} : { escolhida: r.escolhida, certa: r.certa }) } });
    if (r.ok && p.reg?.tipo === "contraste") void acertoNoPadrao(p.reg.item.slice(0, p.reg.item.indexOf(":")));
    a = responderLicao(a, r.ok);
    void guardarLicao(a);
  }
  async function seguir() {
    if (!a) return;
    parar(); semSom.limpar();
    const gasto = conta(), bloco = p?.bloco;
    if (bloco === "falar") void somarTempo("fala", gasto);
    a = avancarLicao(a, a.gasto + gasto); aberta = true;
    if (passoDe(a)) {
      void guardarLicao(a);
      // a pergunta nova recebe o foco: o leitor de tela a lê, e o Tab parte dela
      await tick();
      if (!(document.activeElement instanceof HTMLInputElement)) document.querySelector<HTMLElement>(".v-ex .px-frente")?.focus({ preventScroll: true });
      return;
    }
    const { licao } = a, r = resultadoDe(a), detalhe = { licao: licao.id };
    void largarLicao();
    // o diálogo ouvido, entendido e montado conta na trilha; o texto, só quando entrou quase inteiro
    if (licao.fonte.tipo === "dialogo") void registrar({ tipo: "dialogo", item: licao.fonte.id, ok: r.trecho >= 0.8, detalhe });
    else if (licao.fonte.parte >= 0.6) void registrar({ tipo: "historia", item: licao.fonte.id, ok: r.trecho >= 0.7, detalhe });
    void registrar({ tipo: "licao-pronta", item: licao.capacidade, ok: r.total > 0 && r.certas / r.total >= 0.8, detalhe: { ...detalhe, fonte: `${licao.fonte.tipo}:${licao.fonte.id}`, certas: r.certas, total: r.total, ms: Math.round(a.gasto) } });
    scrollTo(0, 0);
  }
  async function ouvir(chave: string | undefined, texto: string, sozinho = false) {
    const ok = await ouvirFala(chave, texto, 1, lingua.id).catch(() => false);
    // tocou sem ninguém pedir: se não há som, a lição segue sem aviso
    if (!ok && sozinho) semSom.limpar();
    return ok;
  }
  function calado() { if (!a) return; mudo = true; parar(); a = semFalar(a); void guardarLicao(a); }

  const base = $derived({ ap: ap!, rotulo: "Continuar", ouvir, aoResponder: respondeu, seguir: () => void seguir() });
  const pergunta = $derived(p?.tela === "responder" ? m?.perguntas.find((x) => x.id === p.pergunta) : undefined);
  /** a pergunta de agora só existe com o som */
  const soOuvindo = $derived(p?.tela === "item" && p.x.motor === "escolha" && !!p.x.ouvido);
  /** as frases da lição, para levar: primeiro as que escaparam */
  const paraLevar = $derived.by(() => {
    if (!a || !fim) return [];
    const de = (x: Andamento["licao"]["passos"][number]) => (x.tela === "item" && x.x.motor === "montar" ? { t: x.x.r[0], pt: x.x.pt, a: x.x.a } : x.tela === "escrever" && x.x.modo === "ditado" ? { t: x.x.t, pt: x.x.pt, a: x.x.a } : null);
    const l = [...fim.escaparam, ...a.licao.passos.filter((x) => x.bloco === "montar")].map(de).filter((x) => !!x);
    return l.filter((x, k) => l.findIndex((y) => y.t === x.t) === k).slice(0, 3);
  });
  async function levar(x: FraseDaLicao) { if (!guardadas.has(x.t)) { guardadas = new Set([...guardadas, x.t]); await destacar(x.t, `Lição: ${a!.licao.titulo}`, x.a); } }
</script>

<Exercicio raiz titulo={a?.licao.titulo ?? (perguntando ? "Antes de começar" : "")} {onvoltar} progresso={a && !acabou ? progressoLicao(a) : ""} pular={soOuvindo ? () => void seguir() : undefined}
  dica="Uma lição de uns cinco minutos: ouvir, entender, montar, notar e falar. O que você errar volta depois de três passos, e só a primeira resposta conta. Dá para sair no meio: hoje, ela volta no mesmo passo.">
  {#if erro}
    <p class="v-explica" role="alert">{erro}</p>
    <button class="v-grande" onclick={onvoltar}>Voltar</button>
  {:else if perguntando}<Letras seguir={() => { perguntando = false; void nova(capacidade); }} />
  {:else if !a || !ap || !p}
    <p class="v-traducao" aria-busy="true">Preparando a lição…</p>
  {:else if fim}
    <Fecho {ap} dizer={fim.certas / Math.max(1, fim.total) >= 0.8 ? a.licao.consigo : a.licao.titulo} certas={fim.certas} total={fim.total} feitas={fim.feitas} frases={paraLevar} {guardadas}
      onouvir={(x) => void ouvir(x.a, x.t)} onguardar={(x) => void levar(x)}>
      {#snippet acoes()}
        <button class="v-grande" onclick={() => void nova()}>Outra lição <kbd>Enter</kbd></button>
        {#if a?.licao.fonte.tipo === "texto" && a.licao.fonte.parte < 1 && onabrir}<button class="v-contorno" onclick={() => onabrir("historias", a!.licao.fonte.id)}>Ler o texto inteiro</button>{/if}
        <button class="v-quieto" onclick={onvoltar}>Terminar</button>
      {/snippet}
    </Fecho>
  {:else}
    {#key `${a.licao.id}/${a.i}/${p.tela}`}
      {#if p.tela === "ouvir"}<Ouvir {ap} fonte={a.licao.fonte} falas={p.falas} seguir={() => void seguir()} />
      {:else if p.tela === "letra"}
        {@const deste = { ...base, ap: apoioDoItem(ap, p.x, aberta), como: "" }}
        {#if p.x.leituras}<Kanji {...deste} x={p.x} nova={p.nova} />{:else}<Kana {...deste} x={p.x} nova={p.nova} volta={a.fila[a.i].volta} />{/if}
      {:else if p.tela === "item"}
        {@const comum = { ...base, ap: apoioDoItem(ap, p.x, aberta) }}
        {#if p.x.motor === "escolha"}<Escolha {...comum} x={p.x} como={p.como ?? ""} />
        {:else if p.x.motor === "duplo"}<Duplo {...comum} x={p.x} como={p.como ?? ""} />
        {:else if p.x.motor === "tocar"}<Tocar {...comum} x={p.x} como={p.como ?? ""} />
        {:else}<Montar {...comum} x={p.x} como={p.como ?? ""} />{/if}
      {:else if p.tela === "escrever"}<Escrever {...base} x={p.x} como={p.como ?? ""} />
      {:else if p.tela === "repetir"}
        <Repetir {ap} x={p.x} chave={p.reg!.item} semFalar={calado} seguir={() => void seguir()} aoDizer={(gravou) => void registrar({ tipo: "shadowing", item: p.reg!.item, ok: true, detalhe: { licao: a!.licao.id, gravou } })} />
      {:else if p.tela === "responder"}
        <Responder {ap} p={pergunta!} escrever={mudo} seguir={() => void seguir()} aoResponder={(ok, gravou) => void registrar({ tipo: "fala", item: pergunta!.id, ok, detalhe: { modo: "pergunta", licao: a!.licao.id, gravou, ...(mudo ? { escrito: true } : {}) } })} />
      {:else if p.tela === "situacao"}<Roleplay id={p.situacao} {onvoltar} aoTerminar={() => void seguir()} />
      {/if}
    {/key}
  {/if}
</Exercicio>
