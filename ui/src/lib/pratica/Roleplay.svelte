<!--
  Situações roteirizadas (roleplay offline): a outra pessoa fala, você escolhe o que dizer ou
  escreve com as suas palavras. As opções que funcionam, mas soam estranhas, seguem a conversa
  e mostram o jeito comum e o porquê. Nada vai para a internet. Conteúdo próprio (CC0).
  Copyright (C) 2026 Alyssom Fernandes
  Licença: GNU AGPL-3.0-or-later
-->
<script lang="ts">
  import { lingua } from "../lingua/atual.svelte";
  import NaLingua from "../lingua/NaLingua.svelte";
  import Fim from "./Fim.svelte";
  import { onMount, tick } from "svelte";
  import Exercicio from "./Exercicio.svelte";
  import { ouvirFala } from "../lingua/tocador";
  import { paraHiragana } from "../lingua/texto";
  import { embaralhar, situacoes, type NoSituacao, type Situacao } from "./conteudo";
  import { eventos, registrar } from "./armazem";
  import { parar } from "./audio";
  import { revisar, type Achado } from "./regras";

  let { id, onvoltar, aoTerminar }: { id?: string; onvoltar: () => void; /** na lição pronta: a conversa fica à vista e o botão segue */ aoTerminar?: () => void } = $props();

  type OpcaoRp = NonNullable<NoSituacao["opcoes"]>[number];
  let lista = $state<Situacao[]>([]);
  let feitos = $state(new Set<string>());
  let r = $state<Situacao | null>(null);
  interface Linha { quem: "eles" | "voce"; t: string; pt?: string; nota?: { quase: string; motivo: string }; marcas?: Achado[] }
  let conversa = $state<Linha[]>([]);
  let no = $state("");
  let opcoes = $state<OpcaoRp[]>([]);
  let escrito = $state("");
  let semPalavras = $state(false);
  let mostrarPt = $state(false);
  let boas = $state(0);
  let vezes = $state(0);
  let fim = $state(false);
  let campo = $state<HTMLInputElement>();

  onMount(async () => {
    lista = await situacoes();
    feitos = new Set((await eventos({ tipo: "roleplay" })).filter((e) => e.ok).map((e) => e.item));
    if (id) { const x = lista.find((y) => y.id === id); if (x) comecar(x); }
  });

  function comecar(x: Situacao) {
    r = x; conversa = []; boas = 0; vezes = 0; fim = false;
    void ir(x.inicio);
  }
  async function ir(chave: string) {
    if (!r) return;
    no = chave;
    const n = r.nos[chave];
    conversa = [...conversa, { quem: "eles", t: n.t, pt: n.pt }];
    opcoes = n.opcoes ? embaralhar(n.opcoes) : [];
    escrito = ""; semPalavras = false;
    await tick();
    // a fala nova fica logo acima das opções, que são o fim da página: "nearest" a deixava atrás delas
    scrollTo({ top: document.documentElement.scrollHeight, behavior: "instant" });
    await tocarNo(chave);
    if (n.fim || (!n.opcoes && !n.livre)) await terminar();
    else if (n.livre) { await tick(); campo?.focus(); }
  }
  async function tocarNo(ch: string) {
    const n = r!.nos[ch];
    await ouvirFala(n.a, n.t);
  }
  function escolher(o: OpcaoRp) {
    vezes++;
    if (!o.quase) boas++;
    conversa = [...conversa, { quem: "voce", t: o.t, nota: o.quase ? { quase: o.quase, motivo: o.motivo ?? "" } : undefined }];
    void ir(o.vai);
  }
  // palavras que aparecem em quase qualquer resposta: sozinhas não mostram que a pessoa respondeu
  const GENERICAS = new Set(["like", "how", "what", "people", "good", "work", "know", "want", "think"]);
  /** a palavra-chave no começo de uma palavra ("how" não casa com "show"; "problem" casa com
   *  "problems"); a de várias palavras, em sequência */
  // sem acento dos dois lados: "que es" é a resposta de quem quis dizer "qué es"
  const soPalavras = (x: string) => ` ${x.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").replace(/[^\p{L}\p{N}']+/gu, " ").trim()} `;
  // o japonês não separa as palavras: compara tudo junto, com katakana e hiragana valendo o mesmo
  const japones = $derived(lingua.id === "ja");
  const soLetras = (x: string) => paraHiragana(x.normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ""));
  const tem = (t: string, a: string) => t.includes(japones ? soLetras(a) : soPalavras(a).trimEnd());
  function enviarLivre() {
    const l = r?.nos[no]?.livre;
    if (!l || !escrito.trim()) return;
    const t = japones ? soLetras(escrito) : soPalavras(escrito);
    const achadas = l.aceita.filter((a) => tem(t, a));
    // "I don't want to move" tem a palavra-chave e diz o contrário
    const contra = (l.recusa ?? []).some((a) => tem(t, a));
    const ok = !contra && (japones ? t.length : escrito.trim().split(/\s+/).length) >= 2 && (achadas.some((a) => !GENERICAS.has(a.toLowerCase())) || achadas.length >= 2);
    if (!ok) { semPalavras = true; return; }
    vezes++;
    // as regras de correção são do inglês
    const marcas = lingua.id === "en" ? revisar(escrito).filter((a) => a.grau === "erro") : [];
    if (!marcas.length) boas++;
    conversa = [...conversa, { quem: "voce", t: escrito.trim(), marcas, nota: { quase: l.modelo, motivo: marcas.length ? "" : "Um jeito comum de dizer:" } }];
    void ir(l.vai);
  }
  async function terminar() {
    fim = true;
    const ok = vezes > 0 && boas / vezes >= 0.8;
    await registrar({ tipo: "roleplay", item: r!.id, ok, detalhe: { boas, vezes } });
    if (ok) feitos = new Set([...feitos, r!.id]);
  }
  const livre = $derived(r && no ? r.nos[no]?.livre : undefined);
</script>

<Exercicio titulo={r ? r.titulo : "Situações"} onvoltar={r && !id ? () => { parar(); r = null; } : onvoltar} voltar={r && !id ? "Situações" : "Praticar"}
  dica="Uma conversa com caminhos. Escolha o que diria ou escreva com as suas palavras. Opções que soam estranhas seguem a conversa, mas mostram o jeito comum.">
  {#if !r}
    <div>
      <h2 class="v-pergunta">Onde você está?</h2>
      <p class="v-explica">Escolha o que dizer; a conversa segue o seu caminho.</p>
    </div>
    <ul class="v-linhas">
      {#each lista as x (x.id)}
        <li><button onclick={() => comecar(x)}><span>{x.titulo}</span><small>{feitos.has(x.id) ? "Feito" : x.nivel}</small></button></li>
      {/each}
    </ul>
  {:else if fim && !aoTerminar}
    <Fim numero="{boas} de {vezes}" titulo="respostas no jeito comum" certas={boas} total={vezes}>
      {#snippet acoes()}
        <button class="v-grande" onclick={() => comecar(r!)}>Fazer de novo</button>
        <button class="v-quieto" onclick={() => (r = null)}>Escolher outra situação</button>
      {/snippet}
    </Fim>
  {:else}
    <div class="cena">
      <p class="v-traducao">{r.papel}</p>
      <ol class="conversa" aria-live="polite">
        {#each conversa as l, k (k)}
          <li class:meu={l.quem === "voce"}>
            {#if l.quem === "eles"}
              <button class="v-fala" lang={lingua.id} title="Ouvir de novo" onclick={() => { const ch = Object.entries(r!.nos).find(([, n]) => n.t === l.t)?.[0]; if (ch) void tocarNo(ch); }}>{l.t}</button>
              {#if mostrarPt}<span class="v-credito">{l.pt}</span>{/if}
            {:else}<span class="v-fala minha" lang={lingua.id}><NaLingua t={l.t} /></span>{/if}
            {#if l.marcas?.length || l.nota?.motivo}
              <div class="correcao">
                {#each l.marcas ?? [] as m (m.inicio)}<p>“{m.trecho}”: {m.explica}</p>{/each}
                {#if l.nota?.motivo && !l.marcas?.length}<p>{l.nota.motivo}</p>{/if}
                {#if l.nota?.quase}<p class="diga"><span>{l.nota.motivo.startsWith("Um jeito") ? "" : "Diga"}</span> <b lang={lingua.id}><NaLingua t={l.nota.quase} /></b></p>{/if}
              </div>
            {/if}
          </li>
        {/each}
      </ol>
      <div class="fixo">
        {#if fim}<button class="v-grande" onclick={aoTerminar}>Continuar</button>
        {:else if opcoes.length}
          <div class="v-ops" role="group" aria-label="O que você diz?">
            {#each opcoes as o (o.t)}<button lang={lingua.id} onclick={() => escolher(o)}>{o.t}</button>{/each}
          </div>
        {:else if livre}
          <label class="v-campo"><span>{livre.pede}</span>
            <input bind:this={campo} bind:value={escrito} lang={lingua.id} autocomplete="off" autocapitalize="off" enterkeyhint="send" onkeydown={(e) => e.key === "Enter" && enviarLivre()} /></label>
          {#if semPalavras}<p class="v-traducao" role="alert">Ainda não respondeu ao que foi pedido. Um jeito: <b lang={lingua.id}><NaLingua t={livre.modelo} /></b></p>{/if}
          <button class="v-grande" onclick={enviarLivre} disabled={!escrito.trim()}>Dizer</button>
        {/if}
        <button class="v-quieto" aria-pressed={mostrarPt} onclick={() => (mostrarPt = !mostrarPt)}>{mostrarPt ? "Esconder o português" : "Mostrar o português"}</button>
      </div>
    </div>
  {/if}
</Exercicio>

<style>
  /* a conversa cresce de baixo para cima, e o que dizer fica no polegar */
  .cena { min-height: calc(var(--alto, 100dvh) - 110px); display: flex; flex-direction: column; gap: 18px; }
  .conversa { flex: 1; list-style: none; padding: 0; margin: 0; display: flex; flex-direction: column; justify-content: flex-end; gap: 12px; }
  .conversa li { display: grid; gap: 6px; justify-items: start; max-width: 88%; }
  .conversa .meu { align-self: flex-end; justify-items: end; }
  .fixo { position: sticky; bottom: 0; z-index: 2; margin: 0 -22px; padding: 14px 22px calc(4px + env(safe-area-inset-bottom)); display: grid; gap: 8px; background: var(--papel); }
  .correcao { display: grid; gap: 6px; padding: 12px 16px 13px; border-left: 0; border-radius: 15px; background: var(--superficie); text-align: left; }
  .correcao p { margin: 0; font-size: 16px; line-height: 1.45; color: var(--grafite); }
  .correcao .diga { font-size: 18px; line-height: 1.35; }
  .diga span { margin-right: 4px; }
  b { color: var(--tinta); font-weight: 680; }
  @media (min-width: 45em) { .cena { min-height: 0; max-width: 620px; width: 100%; margin: 0 auto; } }
</style>
