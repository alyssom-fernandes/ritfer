<!--
  Novo cartão, de qualquer tela: frente, verso e o baralho. "Pedir para digitar a resposta"
  usa o tipo do Anki com {{type:Verso}}. Depois de criar, a caixa fica aberta e limpa, para o
  próximo; o último baralho escolhido fica lembrado neste aparelho.
  Teclas: Ctrl+Enter cria; Esc fecha.
-->
<script lang="ts">
  import { onMount } from "svelte";
  import { nucleo, type Baralho } from "./nucleo";
  import Dica from "./Dica.svelte";

  let { onfechar }: { onfechar: (criou: boolean) => void } = $props();

  let caixa: HTMLDialogElement;
  let frente = $state("");
  let verso = $state("");
  // informação mínima (as 20 regras de formular conhecimento, do SuperMemo): avisos, nunca bloqueio
  const limpo = (t: string) => t.replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").trim();
  const avisos = $derived.by(() => {
    const f = limpo(frente), v = limpo(verso);
    const l: string[] = [];
    const nv = v ? v.split(/\s+/).length : 0;
    if ((f.match(/\?/g) ?? []).length > 1) l.push("A frente tem mais de uma pergunta: um cartão, uma pergunta.");
    if (nv > 15) l.push(`A resposta tem ${nv} palavras. Respostas curtas lembram-se melhor; dá para dividir em dois cartões ou usar uma lacuna?`);
    else if ((v.match(/[,;]/g) ?? []).length >= 3) l.push("A resposta parece uma lista. Listas viram cartões difíceis: um item por cartão, ou uma lacuna por item.");
    if (f && v && f.toLowerCase() === v.toLowerCase()) l.push("Frente e verso estão iguais.");
    return l;
  });
  let digitar = $state(false);
  let baralho = $state((() => { try { return localStorage.getItem("ritfer:ultimo-baralho") ?? ""; } catch { return ""; } })());
  let nomes = $state<string[]>([]);
  let erro = $state("");
  let criados = $state(0);
  let ultimo = $state("");
  let ocupado = $state(false);
  let campoFrente: HTMLTextAreaElement;

  onMount(() => {
    caixa.showModal();
    campoFrente.focus();
    nucleo.baralhos().then((r) => {
      const lista: string[] = [];
      const andar = (bs: Baralho[], pai: string) => {
        for (const b of bs) {
          const nome = pai ? `${pai}::${b.nome}` : b.nome;
          if (!b.filtrado) lista.push(nome);
          andar(b.filhos, nome);
        }
      };
      andar(r.baralhos, "");
      nomes = lista;
      if (!baralho || !lista.includes(baralho)) baralho = lista.find((n) => n !== "Default" && n !== "Padrão") ?? lista[0] ?? "Padrão";
    }).catch(() => { if (!baralho) baralho = "Padrão"; });
  });

  async function criar(e?: Event) {
    e?.preventDefault();
    if (ocupado) return;
    if (!frente.trim()) { erro = "Escreva a frente: é a pergunta que aparece primeiro."; campoFrente.focus(); return; }
    if (!baralho.trim()) { erro = "Escolha ou escreva o nome de um baralho."; return; }
    ocupado = true;
    erro = "";
    try {
      await nucleo.notaCriar(baralho.trim(), frente.trim(), verso.trim(), [], digitar ? "digitar" : "basico");
      try { localStorage.setItem("ritfer:ultimo-baralho", baralho.trim()); } catch { /* vale só agora */ }
      criados++;
      ultimo = frente.trim().replace(/<[^>]+>/g, "").slice(0, 60);
      frente = "";
      verso = "";
      campoFrente.focus();
    } catch (x) {
      erro = `O cartão não foi criado: ${x instanceof Error ? x.message : x}`;
    } finally {
      ocupado = false;
    }
  }

  function fechar() {
    caixa.close();
    onfechar(criados > 0);
  }
  function tecla(e: KeyboardEvent) {
    if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) criar(e);
  }
</script>

<dialog bind:this={caixa} class="novo" aria-labelledby="t-novo" onclose={() => onfechar(criados > 0)} onkeydown={tecla}>
  <form onsubmit={criar}>
    <header>
      <h2 id="t-novo">Novo cartão</h2>
    </header>

    <label>
      <span class="nome">Frente (pergunta)</span>
      <textarea bind:this={campoFrente} bind:value={frente} rows="2" placeholder="Ex.: Como se diz “cesta” em inglês?"></textarea>
    </label>
    <label>
      <span class="nome">Verso (resposta)</span>
      <textarea bind:value={verso} rows="2" placeholder="Ex.: basket"></textarea>
    </label>
    {#if avisos.length}<ul class="avisos-cartao" aria-live="polite">{#each avisos as a (a)}<li>{a}</li>{/each}</ul>{/if}

    <div class="linha">
      <div class="baralho campo">
        <span class="nome"><label for="campo-baralho">Baralho</label> <Dica rotulo="Sobre o baralho" texto="Escolha um da lista ou escreva um nome novo para criar o baralho. Use :: para um subbaralho, como em Inglês::Verbos." /></span>
        <input id="campo-baralho" bind:value={baralho} list="lista-baralhos" autocomplete="off" />
        <datalist id="lista-baralhos">
          {#each nomes as n (n)}<option value={n}></option>{/each}
        </datalist>
      </div>
      <label class="marcar">
        <input type="checkbox" bind:checked={digitar} />
        <span>Pedir para digitar a resposta</span>
      </label>
    </div>

    {#if erro}<p class="erro" role="alert">{erro}</p>{/if}
    {#if criados}
      <p class="feito" role="status">{criados === 1 ? "Cartão criado" : `${criados} cartões criados`}: “{ultimo}”. Escreva o próximo ou feche.</p>
    {/if}

    <footer>
      <button type="button" class="discreto" onclick={fechar}>{criados ? "Fechar" : "Cancelar"}</button>
      <button type="submit" class="primario" disabled={ocupado}>{ocupado ? "Criando…" : "Criar cartão"} <kbd>Ctrl Enter</kbd></button>
    </footer>
  </form>
</dialog>

<style>
  .novo {
    width: min(620px, calc(100vw - 24px));
    max-height: calc(100dvh - 24px);
    padding: 0;
    border: 0;
    border-radius: var(--r-palco);
    background: var(--superficie);
    color: var(--tinta);
    box-shadow: var(--sombra-palco), 0 0 0 1px var(--linha);
  }
  .novo::backdrop { background: rgb(12 11 30 / 0.5); backdrop-filter: blur(3px); }
  @media (prefers-reduced-motion: no-preference) {
    .novo[open] { animation: abre var(--d-media) var(--mola); }
    @keyframes abre { from { opacity: 0; transform: translateY(10px) scale(0.985); } }
  }
  form { display: grid; gap: var(--e4); padding: var(--e5); }
  h2 { margin: 0; font-size: var(--t2); letter-spacing: -0.015em; }
  label, .campo { display: grid; gap: 6px; }
  .nome label { display: inline; }
  .nome { font-size: var(--t-1); font-weight: 650; color: var(--grafite); display: flex; align-items: center; gap: 4px; }
  textarea, input:not([type="checkbox"]) {
    font: inherit;
    font-size: max(1rem, var(--t0));
    color: var(--tinta);
    background: var(--papel);
    border: 1px solid var(--linha-forte);
    border-radius: var(--r-controle);
    padding: 10px 12px;
    width: 100%;
    resize: vertical;
    line-height: 1.45;
  }
  textarea::placeholder, input::placeholder { color: var(--grafite); opacity: 0.85; }
  textarea:focus-visible, input:focus-visible { outline: 2px solid var(--foco); outline-offset: 0; border-color: transparent; }
  .linha { display: grid; grid-template-columns: 1fr 1fr; gap: var(--e4); align-items: end; }
  .marcar { display: flex; gap: var(--e2); align-items: flex-start; cursor: pointer; padding-bottom: 8px; }
  .marcar input { width: 18px; height: 18px; margin: 2px 0 0; accent-color: var(--marca); flex: none; }
  .erro, .feito { margin: 0; padding: 10px 14px; border-radius: var(--r-controle); }
  .erro { box-shadow: inset 3px 0 0 var(--nota-1), inset 0 0 0 1px var(--linha); }
  .feito { box-shadow: inset 3px 0 0 var(--nota-3), inset 0 0 0 1px var(--linha); }
  footer { display: flex; justify-content: flex-end; gap: var(--e2); flex-wrap: wrap; }
  footer button {
    border: 0;
    border-radius: var(--r-controle);
    padding: 11px 18px;
    font-weight: 650;
    cursor: pointer;
    display: inline-flex;
    gap: var(--e2);
    align-items: center;
  }
  .discreto { background: none; box-shadow: inset 0 0 0 1px var(--linha-forte); }
  .primario { background: var(--marca); color: var(--marca-tinta); box-shadow: 0 3px 0 var(--marca-sombra); }
  .primario kbd { color: inherit; border-color: currentColor; opacity: 0.85; }
  @media (max-width: 560px) {
    .linha { grid-template-columns: 1fr; }
    form { padding: var(--e4); }
  }
  .avisos-cartao { margin: 0; padding-left: 1.1em; color: var(--quase-texto); font-size: var(--t-1); display: grid; gap: 2px; }
</style>
