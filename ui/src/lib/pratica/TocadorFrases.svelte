<!--
  O tocador de um texto frase a frase: ouvir tudo, ouvir uma frase (para no fim dela),
  voltar uma frase e mudar a velocidade sem mudar o tom. Sem áudio gravado, usa a voz do
  sistema em inglês, se houver. Conta o tempo de escuta.
  Copyright (C) 2026 Alyssom Fernandes
  Licença: GNU AGPL-3.0-or-later
-->
<script lang="ts">
  import { lingua } from "../lingua/atual.svelte";
  import NaLingua from "../lingua/NaLingua.svelte";
  import { onDestroy, onMount, untrack } from "svelte";
  import { guardarCandidato } from "./armazem";
  import { semSom } from "./semSom.svelte";
  import { glosas, verbete } from "../idioma/fabrica";
  import { lema } from "../idioma/conhecidas";
  import Icone from "../Icone.svelte";
  import { ouvirFala } from "../lingua/tocador";
  import { parar, esperar, temVozNaLingua } from "./audio";
  import { somarTempo } from "./armazem";
  import type { FraseTexto } from "./leitura";

  let { frases, atual = $bindable(-1), mostrarTexto = true, onfim, comecar = false }: {
    frases: FraseTexto[]; atual?: number; mostrarTexto?: boolean; onfim?: () => void; comecar?: boolean;
  } = $props();
  let velocidade = $state(1);
  let tocandoTudo = $state(false);
  let semAudio = $state(false);
  /** o arquivo existe, mas não chegou (sem rede): não é o mesmo que não ter sido gravado */
  let semRede = $state(false);
  let porRede = $state(true);
  /** tocava tudo quando a rede caiu: volta de onde parou */
  let retomar = false;
  function faltou(k: number, seguia: boolean) {
    // este tocador tem o aviso dele
    const m = semSom.motivo;
    semSom.limpar();
    // interrompida (a pessoa tocou uma palavra no meio): é pausa, não falta de áudio
    if (!m) return;
    if (m !== "voz" && frases[k]?.a) { semRede = true; porRede = m === "rede"; retomar = seguia; } else semAudio = true;
  }
  function tentar() { semRede = false; if (retomar) void tudo(Math.max(0, atual)); else void uma(Math.max(0, atual)); }
  onMount(() => {
    const voltou = () => { if (semRede) tentar(); };
    addEventListener("online", voltou);
    return () => removeEventListener("online", voltou);
  });
  const temArquivo = $derived(frases.some((f) => f.a));
  $effect(() => { if (!temArquivo) void temVozNaLingua().then((v) => (semAudio = !v)); });

  let geracao = 0;
  async function tocarUma(k: number): Promise<boolean> {
    const f = frases[k];
    if (!f) return false;
    atual = k;
    const t0 = Date.now();
    const ok = await ouvirFala(f.a, f.t, velocidade);
    void somarTempo("escuta", Date.now() - t0);
    return ok;
  }
  async function tudo(desde = Math.max(0, atual)) {
    const g = ++geracao;
    tocandoTudo = true;
    for (let k = desde; k < frases.length; k++) {
      if (g !== geracao) return;
      const ok = await tocarUma(k);
      if (g !== geracao) return;
      if (!ok) {
        // parou no meio: quem espera o fim (o rádio) não pode achar que a história acabou
        faltou(k, true);
        tocandoTudo = false;
        return;
      }
      semRede = false;
      await esperar(frases[k + 1]?.p !== frases[k].p ? 450 : 150);
    }
    if (g === geracao) { tocandoTudo = false; onfim?.(); }
  }
  function pausar() { geracao++; tocandoTudo = false; parar(); }
  async function uma(k: number) {
    const g = ++geracao;
    tocandoTudo = false;
    const ok = await tocarUma(k);
    if (g !== geracao) return;
    if (ok) semRede = false; else faltou(k, false);
  }
  // ------------------------------------------------ a palavra tocada, com o sentido
  /** `pt` nulo: o dicionário ainda está abrindo; a palavra já aparece, para o toque responder na hora */
  let sentido = $state<{ k: number; forma: string; pt: string[] | null; guardada: boolean } | null>(null);
  $effect(() => { void frases; untrack(() => (sentido = null)); });
  /** a palavra debaixo do dedo, pelo ponto do toque no texto da frase */
  function palavraNoPonto(e: MouseEvent): string | null {
    if (!e.detail) return null; // pelo teclado não há ponto
    // no japonês cada palavra já vem cortada
    if (lingua.id === "ja") return document.elementsFromPoint(e.clientX, e.clientY).find((x) => x.hasAttribute("data-t"))?.getAttribute("data-t") ?? null;
    const d = document as Document & { caretPositionFromPoint?: (x: number, y: number) => { offsetNode: Node; offset: number } | null; caretRangeFromPoint?: (x: number, y: number) => Range | null };
    const c = d.caretPositionFromPoint?.(e.clientX, e.clientY);
    const r = c ? null : d.caretRangeFromPoint?.(e.clientX, e.clientY);
    const no = c?.offsetNode ?? r?.startContainer, em = c?.offset ?? r?.startOffset ?? 0;
    if (!no || no.nodeType !== 3 || !(e.currentTarget as Node).contains(no)) return null;
    const t = no.textContent ?? "";
    const antes = /\p{L}[\p{L}\p{M}'’-]*$/u.exec(t.slice(0, em))?.[0] ?? "", depois = /^[\p{L}\p{M}'’-]*/u.exec(t.slice(em))![0];
    return (antes + depois).replace(/['’-]+$/, "").replace(/['’]s$/, "") || null;
  }
  async function tocarFrase(e: MouseEvent, k: number) {
    const w = palavraNoPonto(e);
    void uma(k);
    if (!w) { sentido = null; return; }
    sentido = { k, forma: w, pt: null, guardada: false };
    const pt = glosas(await verbete(w).catch(() => null), 3, 2);
    if (sentido?.k === k && sentido.forma === w) sentido = { ...sentido, pt };
  }
  async function guardarPalavra() {
    const s = sentido;
    if (!s) return;
    if (await guardarCandidato({ lema: lema(s.forma), forma: s.forma, frase: frases[s.k].t, fonte: "Texto" })) sentido = { ...s, guardada: true };
  }
  onDestroy(pausar);
  onMount(() => { if (comecar) void tudo(0); });
  const paragrafos = $derived.by(() => {
    const ps: { f: FraseTexto; k: number }[][] = [];
    frases.forEach((f, k) => { (ps[f.p] ??= []).push({ f, k }); });
    return ps.filter(Boolean);
  });
</script>

<div class="tocador" role="group" aria-label="Ouvir o texto">
  {#if !semAudio}
  <div class="controles">
    <button class="play" onclick={() => (tocandoTudo ? pausar() : tudo())} aria-label={tocandoTudo ? "Pausar" : atual > 0 ? "Continuar a ouvir" : "Ouvir o texto"}><Icone nome={tocandoTudo ? "pausar" : "tocar"} tamanho={24} /></button>
    <span class="onde">{atual < 0 ? "Ouvir o texto" : `Frase ${atual + 1} de ${frases.length}`}</span>
    <button onclick={() => uma(Math.max(0, atual - (tocandoTudo ? 1 : 0)))} disabled={atual < 0} aria-label="Repetir a frase" title="Repetir a frase"><Icone nome="desfazer" tamanho={22} /></button>
    <button onclick={() => uma(Math.min(frases.length - 1, atual + 1))} aria-label="Próxima frase" title="Próxima frase"><Icone nome="seta" tamanho={22} /></button>
    <button class="vel" onclick={() => (velocidade = [1, 1.15, 0.75, 0.9][([1, 1.15, 0.75, 0.9].indexOf(velocidade) + 1) % 4])} aria-label="Velocidade {velocidade.toLocaleString('pt-BR')} vezes. Trocar">{velocidade.toLocaleString("pt-BR")}×</button>
  </div>
  {:else}<p class="aviso">Este texto não tem áudio gravado, e este aparelho não tem voz em {lingua.nome} para lê-lo.</p>{/if}
  {#if semRede}<p class="aviso" role="status">{porRede ? "Sem internet: o áudio parou aqui e continua quando ela voltar." : "O áudio desta frase não chegou."} <button class="v-elo" onclick={tentar}>Tentar de novo</button></p>{/if}
  {#if mostrarTexto}
    <div class="texto" lang={lingua.id}>
      {#each paragrafos as par, n (n)}
        <p>{#if par[0].f.q}<span class="quem">{par[0].f.q}</span>{/if}{#each par as { f, k } (k)}<button class="frase" class:agora={atual === k} onclick={(e) => tocarFrase(e, k)}><NaLingua t={f.t} /></button>{" "}{/each}</p>
        {#if sentido && par.some((x) => x.k === sentido!.k)}
          <div class="sentido" role="status"><span><b lang={lingua.id}><NaLingua t={sentido.forma} /></b>{sentido.pt === null ? "" : sentido.pt.length ? `: ${sentido.pt.join(", ")}` : ": não está no dicionário do app"}</span>
            <button class="v-elo" disabled={sentido.guardada} onclick={guardarPalavra}>{sentido.guardada ? "Guardada" : "Guardar"}</button></div>
        {/if}
      {/each}
    </div>
  {/if}
</div>

<style>
  .quem { display: block; color: var(--texto-2); font-size: var(--t-1); }
  .tocador { display: grid; gap: var(--e3); }
  .controles { display: flex; align-items: center; gap: 6px; }
  .controles button { min-width: 44px; height: 44px; display: grid; place-items: center; padding: 0 6px; border: 0; border-radius: var(--r-controle); background: none; color: var(--grafite); font: inherit; font-weight: 640; cursor: pointer; }
  .controles button:disabled { color: var(--linha-forte); cursor: default; }
  .controles .play { width: 52px; height: 52px; border-radius: 13px; background: var(--marca); color: var(--marca-tinta); }
  .onde { flex: 1; padding-left: 6px; font-size: 0.9375rem; color: var(--grafite); }
  .aviso { color: var(--grafite); margin: 0; font-size: var(--t-1); }
  .texto { font-size: var(--t1); line-height: 1.75; max-width: 70ch; }
  .texto p { margin: 0 0 var(--e3); }
  .sentido { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 2px 14px; margin: 0 0 var(--e3); padding: 6px 16px; border-radius: 13px; background: var(--superficie); font-size: 1.0625rem; line-height: 1.4; }
  .frase { font: inherit; color: inherit; background: none; border: 0; padding: 1px 2px; margin: 0 -2px; border-radius: 4px; cursor: pointer; text-align: left; display: inline; }
  .frase:hover { background: var(--ritmo-suave); }
  .frase.agora { background: var(--marca-suave); box-shadow: 0 0 0 2px var(--marca-suave); }
</style>
