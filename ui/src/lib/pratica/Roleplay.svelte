<!--
  Situações roteirizadas (roleplay offline): a outra pessoa fala, você escolhe o que dizer ou
  escreve com as suas palavras. As opções que funcionam, mas soam estranhas, seguem a conversa
  e mostram o jeito comum e o porquê. Nada vai para a internet. Conteúdo próprio (CC0).
  Copyright (C) 2026 Alyssom Fernandes
  Licença: GNU AGPL-3.0-or-later
-->
<script lang="ts">
  import { onMount, tick } from "svelte";
  import Exercicio from "./Exercicio.svelte";
  import { audio, embaralhar, roleplays, type OpcaoRp, type Roleplay } from "./conteudo";
  import { eventos, registrar } from "./armazem";
  import { parar, tocar } from "./audio";
  import { revisar, type Achado } from "./regras";

  let { id, onvoltar }: { id?: string; onvoltar: () => void } = $props();

  let lista = $state<Roleplay[]>([]);
  let feitos = $state(new Set<string>());
  let r = $state<Roleplay | null>(null);
  interface Linha { quem: "eles" | "voce"; en: string; pt?: string; nota?: { quase: string; motivo: string }; marcas?: Achado[] }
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
    lista = await roleplays();
    feitos = new Set((await eventos({ tipo: "roleplay" })).filter((e) => e.ok).map((e) => e.item));
    if (id) { const x = lista.find((y) => y.id === id); if (x) comecar(x); }
  });

  function comecar(x: Roleplay) {
    r = x; conversa = []; boas = 0; vezes = 0; fim = false;
    void ir(x.inicio);
  }
  async function ir(chave: string) {
    if (!r) return;
    no = chave;
    const n = r.nos[chave];
    conversa = [...conversa, { quem: "eles", en: n.en, pt: n.pt }];
    opcoes = n.opcoes ? embaralhar(n.opcoes) : [];
    escrito = ""; semPalavras = false;
    await tick();
    document.querySelector(".conversa li:last-child")?.scrollIntoView({ block: "nearest", behavior: "smooth" });
    await tocar(audio.roleplay(r.id, chave));
    if (n.fim || (!n.opcoes && !n.livre)) await terminar();
    else if (n.livre) { await tick(); campo?.focus(); }
  }
  function escolher(o: OpcaoRp) {
    vezes++;
    if (!o.quase) boas++;
    conversa = [...conversa, { quem: "voce", en: o.en, nota: o.quase ? { quase: o.quase, motivo: o.motivo ?? "" } : undefined }];
    void ir(o.vai);
  }
  // palavras que aparecem em quase qualquer resposta: sozinhas não mostram que a pessoa respondeu
  const GENERICAS = new Set(["like", "how", "what", "people", "good", "work", "know", "want", "think"]);
  /** a palavra-chave no começo de uma palavra ("how" não casa com "show"; "problem" casa com
   *  "problems"); a de várias palavras, em sequência */
  const soPalavras = (x: string) => ` ${x.toLowerCase().replace(/[^a-z']+/g, " ").trim()} `;
  const tem = (t: string, a: string) => t.includes(soPalavras(a).trimEnd());
  function enviarLivre() {
    const l = r?.nos[no]?.livre;
    if (!l || !escrito.trim()) return;
    const t = soPalavras(escrito);
    const achadas = l.aceita.filter((a) => tem(t, a));
    const ok = escrito.trim().split(/\s+/).length >= 2 && (achadas.some((a) => !GENERICAS.has(a.toLowerCase())) || achadas.length >= 2);
    if (!ok) { semPalavras = true; return; }
    vezes++;
    const marcas = revisar(escrito).filter((a) => a.grau === "erro");
    if (!marcas.length) boas++;
    conversa = [...conversa, { quem: "voce", en: escrito.trim(), marcas, nota: { quase: l.modelo, motivo: marcas.length ? "" : "Um jeito comum de dizer:" } }];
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
    <ul class="lista">
      {#each lista as x (x.id)}
        <li><button class="item" onclick={() => comecar(x)}><strong>{x.titulo}</strong><span>{x.nivel}{feitos.has(x.id) ? " · feito ✓" : ""}</span></button></li>
      {/each}
    </ul>
  {:else}
    <p class="papel">{r.papel}</p>
    <label class="troca"><input type="checkbox" bind:checked={mostrarPt} /> Mostrar o português</label>
    <ol class="conversa" aria-live="polite">
      {#each conversa as l, k (k)}
        <li class={l.quem}>
          <button class="balao" lang="en" disabled={l.quem === "voce"} onclick={() => { const ch = Object.entries(r!.nos).find(([, n]) => n.en === l.en)?.[0]; if (ch) void tocar(audio.roleplay(r!.id, ch)); }}>{l.en}</button>
          {#if l.quem === "eles" && mostrarPt}<span class="pt">{l.pt}</span>{/if}
          {#if l.marcas?.length}{#each l.marcas as m (m.inicio)}<span class="nota">“{m.trecho}”: {m.explica}</span>{/each}{/if}
          {#if l.nota && (l.nota.motivo || l.marcas?.length)}<span class="nota">{l.nota.motivo} <span lang="en">{l.nota.quase}</span></span>{/if}
        </li>
      {/each}
    </ol>
    {#if fim}
      <section class="bloco">
        <h2>{boas} de {vezes} respostas no jeito comum</h2>
        <div class="acoes"><button class="botao principal" onclick={() => comecar(r!)}>Fazer de novo</button><button class="botao" onclick={() => (r = null)}>Outra situação</button></div>
      </section>
    {:else if opcoes.length}
      <div class="opcoes" role="group" aria-label="O que você diz?">
        {#each opcoes as o (o.en)}<button class="botao op" lang="en" onclick={() => escolher(o)}>{o.en}</button>{/each}
      </div>
    {:else if livre}
      <div class="livre">
        <label for="rp-campo">{livre.pede}</label>
        <div class="linha">
          <input id="rp-campo" bind:this={campo} bind:value={escrito} class="campo" lang="en" autocomplete="off" onkeydown={(e) => e.key === "Enter" && enviarLivre()} />
          <button class="botao principal" onclick={enviarLivre} disabled={!escrito.trim()}>Dizer</button>
        </div>
        {#if semPalavras}<p class="aviso" role="alert">Ainda não respondeu o que foi pedido. Se travar, um jeito: <span lang="en">{livre.modelo}</span></p>{/if}
      </div>
    {/if}
  {/if}
</Exercicio>

<style>
  .lista { list-style: none; padding: 0; margin: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 260px), 1fr)); gap: var(--e2); }
  .item { width: 100%; text-align: left; font: inherit; color: var(--tinta); background: var(--superficie); border: 0; border-radius: var(--r-controle); box-shadow: var(--sombra-palco); padding: var(--e3) var(--e4); cursor: pointer; display: grid; gap: 2px; }
  .item span { color: var(--grafite); font-size: var(--t-1); }
  .item:hover { background: var(--superficie-2); }
  .papel { color: var(--grafite); margin: 0; }
  .troca { display: inline-flex; gap: 6px; align-items: center; color: var(--grafite); }
  .conversa { list-style: none; padding: 0; margin: 0; display: grid; gap: var(--e2); }
  .conversa li { display: grid; gap: 4px; max-width: 80%; }
  .conversa li.voce { justify-self: end; justify-items: end; text-align: right; }
  .balao { font: inherit; font-size: var(--t1); border: 0; text-align: inherit; padding: 10px 14px; border-radius: 16px; background: var(--superficie); color: var(--tinta); box-shadow: var(--sombra-palco); cursor: pointer; }
  .voce .balao { background: var(--marca); color: var(--marca-tinta); cursor: default; opacity: 1; }
  .pt { color: var(--grafite); font-size: var(--t-1); }
  .nota { color: var(--tinta); font-size: var(--t-1); background: var(--papel); padding: 6px 10px; border-radius: var(--r-controle); box-shadow: inset 3px 0 0 var(--nota-2); text-align: left; }
  .opcoes { display: grid; gap: var(--e2); }
  .op { justify-content: flex-start; text-align: left; font-size: var(--t1); }
  .livre { display: grid; gap: var(--e2); }
  .livre label { font-weight: 600; }
  .linha { display: flex; gap: var(--e2); }
  .campo { flex: 1; min-width: 0; font: inherit; font-size: var(--t1); padding: 10px 14px; border-radius: var(--r-controle); border: 1px solid var(--linha-forte); background: var(--papel); color: var(--tinta); }
  .aviso { color: var(--tinta); margin: 0; }
  .acoes { display: flex; gap: var(--e2); flex-wrap: wrap; }
  @media (max-width: 44.9375em) { .conversa li { max-width: 92%; } }
</style>
