<!--
  Conversar com a IA (com a chave do próprio usuário, configurada em Ajustes): diálogo livre
  numa situação e num nível escolhidos, com a correção das suas frases em português;
  perguntar sobre uma frase; reescrever um texto em três registros; e montar um diálogo
  sobre um assunto para estudar. Só vai para a IA o que você escreve aqui.
  Copyright (C) 2026 Alyssom Fernandes
  Licença: GNU AGPL-3.0-or-later
-->
<script lang="ts">
  import Icone from "../Icone.svelte";
  import { tick } from "svelte";
  import Exercicio from "./Exercicio.svelte";
  import { EM_INGLES, respostaIa, temChaveIa } from "../idioma/ia";
  import { lingua } from "../lingua/atual.svelte";
  import TextoLingua from "../lingua/TextoLingua.svelte";
  import { apoioDaTela } from "../lingua/apoio.svelte";
  import { falarEm, temVozNaLingua } from "./audio";
  import { guardarCandidato, registrar, registrarErro } from "./armazem";
  import { revisar, ROTULOS_PADRAO } from "./regras";
  import { lema } from "../idioma/conhecidas";

  let { onvoltar }: { onvoltar: () => void } = $props();
  type Modo = "conversa" | "pergunta" | "reescrever" | "dialogo";
  let modo = $state<Modo | null>(null);
  const temChave = temChaveIa();
  let pensando = $state(false);
  let erro = $state("");
  let voz = $state(false);
  void temVozNaLingua().then((v) => (voz = v));

  // conversa
  const CENAS = ["um café", "a recepção de um hotel", "uma entrevista de emprego", "uma conversa com um colega de trabalho", "pedir informação na rua", "conhecer alguém numa festa", "uma loja de roupas", "o médico"];
  let cena = $state(CENAS[0]);
  let nivel = $state("A2");
  let msgs = $state<{ quem: "ia" | "eu"; t: string; correcao?: string }[]>([]);
  let entrada = $state("");
  async function pedir(sistema: string, usuario: string, json = false): Promise<string | null> {
    pensando = true; erro = "";
    try { return await respostaIa(sistema, usuario, json, 0.6); }
    catch (e) { erro = (e as Error).message; return null; }
    finally { pensando = false; }
  }
  const L = EM_INGLES[lingua.id];
  /** a frase curta do nível: no japonês, também a formalidade pedida pela cena */
  const JEITO = `Speak only ${L} at that level, 1-2 short sentences per turn${lingua.id === "ja" ? ", in polite です/ます style, with no romaji" : ""}`;
  async function comecarConversa() {
    msgs = [];
    const r = await pedir(`You are a friendly native ${L} speaker role-playing ${cena}. The learner is Brazilian, CEFR ${nivel}. ${JEITO}, and always end with a question or prompt that keeps the conversation going.`, "Start the conversation.");
    if (r) { msgs = [{ quem: "ia", t: r }]; if (voz) void falarEm(lingua.id, r); }
  }
  async function enviar() {
    const t = entrada.trim();
    if (!t || pensando) return;
    entrada = "";
    msgs = [...msgs, { quem: "eu", t }];
    // as regras do revisor são do inglês
    if (lingua.id === "en") for (const a of revisar(t).filter((x) => x.grau === "erro")) await registrarErro(a.padrao, ROTULOS_PADRAO[a.padrao] ?? a.rotulo, { errado: a.trecho, certo: a.sugestao });
    const historico = msgs.map((m) => `${m.quem === "ia" ? "Partner" : "Learner"}: ${m.t}`).join("\n");
    const r = await pedir(
      `You are a friendly native ${L} speaker role-playing ${cena}. The learner is Brazilian, CEFR ${nivel}. Reply as JSON: {"reply": "your next turn in ${L} at the learner's level, 1-2 short sentences, ending with a question", "correcao": "if the learner's LAST message has a real error or is very unnatural, explain the fix in Brazilian Portuguese in one short sentence, quoting the corrected ${L}; otherwise empty string"}.`,
      historico, true);
    if (!r) return;
    try {
      const j = JSON.parse(r) as { reply?: string; correcao?: string };
      if (j.correcao) msgs[msgs.length - 1].correcao = j.correcao;
      msgs = [...msgs, { quem: "ia", t: j.reply ?? "" }];
      await registrar({ tipo: "fala", item: `ia:${cena}`, ok: !j.correcao, detalhe: { modo: "ia" } });
      if (voz && j.reply) void falarEm(lingua.id, j.reply);
    } catch { msgs = [...msgs, { quem: "ia", t: r }]; }
    await tick();
    document.querySelector(".chat li:last-child")?.scrollIntoView({ block: "nearest" });
  }

  // pergunta, reescrever, diálogo
  let frase = $state("");
  let duvida = $state("");
  let resposta = $state("");
  async function perguntar() {
    const r = await pedir(`Você é um professor de ${lingua.nome} para brasileiros. Responda em português do Brasil, com exemplos curtos em ${lingua.nome}, em no máximo 6 frases. Se não tiver certeza, diga.`, `Frase: ${frase}\nPergunta: ${duvida || "O que esta frase significa e como ela funciona?"}`);
    if (r) resposta = r;
  }
  async function reescrever() {
    const r = await pedir(`Rewrite the learner's ${L} text in three versions, always in ${L}. Use exactly these headings, each on its own line: 'Mais simples:', 'Mais natural:', 'Mais formal:'. After the three versions, add 'Notas:' with up to 3 short bullet points in Brazilian Portuguese about the main changes.`, frase);
    if (r) resposta = r;
  }
  let dialogo = $state<{ a: string; t: string; pt: string }[]>([]);
  let guardadas = $state(new Set<string>());
  async function montarDialogo() {
    const r = await pedir(`Write a short natural dialogue in ${L} for a Brazilian learner at CEFR ${nivel} about the topic given. Return JSON: {"linhas": [{"a": "A" or "B", "t": "${L} line", "pt": "tradução em português do Brasil"}]} with 8 to 10 lines.`, duvida || "everyday small talk", true);
    if (!r) return;
    try { dialogo = (JSON.parse(r) as { linhas: { a: string; t: string; pt: string }[] }).linhas ?? []; } catch { erro = "A IA não devolveu o diálogo no formato esperado. Tente de novo."; }
  }
  async function guardarPalavra(w: string, linha: string) {
    await guardarCandidato({ lema: lema(w), forma: w, frase: linha, fonte: "Diálogo da IA" });
    guardadas = new Set([...guardadas, lema(w)]);
  }
  /** o App ouve "ritfer:ajustes" e abre a seção; sem quem ouça, vale o botão Ajustes da barra */
  function abrirAjustes() {
    const e = new CustomEvent("ritfer:ajustes", { detail: { secao: "ia" }, cancelable: true });
    if (window.dispatchEvent(e)) document.querySelector<HTMLElement>("[data-tela=dados]")?.click();
  }
  const MODOS: { id: Modo; t: string; d: string }[] = [
    { id: "conversa", t: "Conversar", d: "Uma conversa numa situação, no seu nível, com a correção das suas frases." },
    { id: "pergunta", t: "Perguntar sobre uma frase", d: "Cole uma frase e pergunte o que quiser sobre ela." },
    { id: "reescrever", t: "Reescrever um texto seu", d: "Três versões: mais simples, mais natural e mais formal." },
    { id: "dialogo", t: "Montar um diálogo", d: "Um diálogo sobre um assunto seu, com tradução, para estudar." },
  ];
</script>

<Exercicio titulo={modo ? MODOS.find((m) => m.id === modo)!.t : "Conversar com a IA"} onvoltar={modo ? () => { modo = null; resposta = ""; erro = ""; } : onvoltar} voltar={modo ? "Opções" : "Praticar"}
  dica="Usa a IA da Groq com a sua chave (em Ajustes). Só vai o que você escreve nesta tela, nada da sua coleção. A IA pode errar, principalmente em gramática sutil.">
  {#if !temChave}
    <div>
      <h2 class="v-pergunta">Falta a chave da IA</h2>
      <p class="v-explica">Este exercício usa a Groq, com uma chave sua. Cole-a em Ajustes, na seção IA. Ela fica só neste aparelho.</p>
    </div>
    <button class="v-grande" onclick={abrirAjustes}>Abrir Ajustes</button>
    <button class="v-quieto" onclick={onvoltar}>Voltar</button>
  {:else if !modo}
    <div>
      <h2 class="v-pergunta">O que você quer fazer?</h2>
      <ul class="v-linhas">{#each MODOS as m (m.id)}<li><button onclick={() => { modo = m.id; if (m.id === "conversa") msgs = []; }}><span>{m.t}<em>{m.d}</em></span></button></li>{/each}</ul>
    </div>
  {:else if modo === "conversa"}
    {#if !msgs.length}
      <h2 class="v-pergunta">Onde é a conversa?</h2>
      <label class="v-campo"><span>Situação</span><select bind:value={cena}>{#each CENAS as c (c)}<option value={c}>{c[0].toUpperCase() + c.slice(1)}</option>{/each}</select></label>
      <div class="v-seg" role="radiogroup" aria-label="Seu nível">{#each ["A1", "A2", "B1", "B2"] as n (n)}<button role="radio" aria-checked={nivel === n} onclick={() => (nivel = n)}>{n}</button>{/each}</div>
      <button class="v-grande" onclick={comecarConversa} disabled={pensando} aria-busy={pensando}>{#if pensando}<i class="v-vira"></i>Começando…{:else}Começar{/if}</button>
    {:else}
      <ol class="chat" aria-live="polite">
        {#each msgs as m, k (k)}
          <li class={m.quem}>
            {#if m.quem === "ia" && voz}<button class="v-fala" lang={lingua.id} title="Ouvir de novo" onclick={() => falarEm(lingua.id, m.t)}>{m.t}</button>{:else}<span class="v-fala" class:minha={m.quem === "eu"} lang={lingua.id}>{m.t}</span>{/if}
            {#if m.correcao}<span class="nota">{m.correcao}</span>{/if}
          </li>
        {/each}
      </ol>
      <label class="v-campo"><span>Sua resposta, em {lingua.nome}</span>
        <input bind:value={entrada} lang={lingua.id} autocomplete="off" enterkeyhint="send" onkeydown={(e) => e.key === "Enter" && enviar()} /></label>
      <div class="fazer">
        <button class="v-grande" onclick={enviar} disabled={!entrada.trim() || pensando} aria-busy={pensando}>{#if pensando}<i class="v-vira"></i>Esperando…{:else}Enviar{/if}</button>
        <button class="v-quieto" onclick={() => (msgs = [])} disabled={pensando}>Começar outra conversa</button>
      </div>
    {/if}
  {:else if modo === "pergunta" || modo === "reescrever"}
    <label class="v-campo"><span>{modo === "pergunta" ? `A frase em ${lingua.nome}` : `O seu texto em ${lingua.nome}`}</span>
      <textarea class:curto={modo === "pergunta"} bind:value={frase} rows={modo === "pergunta" ? 2 : 6} lang={lingua.id}></textarea></label>
    {#if modo === "pergunta"}<label class="v-campo"><span>Sua pergunta, se tiver uma</span><input bind:value={duvida} placeholder={lingua.id === "en" ? "Por que have been e não was?" : "Por que esta palavra e não outra?"} /></label>{/if}
    <button class="v-grande" onclick={modo === "pergunta" ? perguntar : reescrever} disabled={!frase.trim() || pensando} aria-busy={pensando}>{#if pensando}<i class="v-vira"></i>Perguntando…{:else}{modo === "pergunta" ? "Perguntar" : "Reescrever"}{/if}</button>
    {#if resposta}<div class="v-ia"><p class="v-rot">Resposta da IA, que pode errar</p><p class="pre">{resposta}</p></div>{/if}
  {:else}
    <label class="v-campo"><span>Assunto</span><input bind:value={duvida} placeholder="Alugar um carro" /></label>
    <div class="v-seg" role="radiogroup" aria-label="Nível">{#each ["A1", "A2", "B1", "B2"] as n (n)}<button role="radio" aria-checked={nivel === n} onclick={() => (nivel = n)}>{n}</button>{/each}</div>
    <button class={dialogo.length ? "v-contorno" : "v-grande"} onclick={montarDialogo} disabled={pensando} aria-busy={pensando}>{#if pensando}<i class="v-vira"></i>Montando…{:else}Montar o diálogo{/if}</button>
    {#if dialogo.length}
      <p class="v-traducao">Toque numa palavra para guardá-la com a frase.</p>
      <ol class="dl">
        {#each dialogo as l, k (k)}
          <li>
            <span class="quem">{l.a}</span>
            <span class="dito" lang={lingua.id}><TextoLingua a={apoioDaTela()} t={l.t} classe={(w) => (guardadas.has(lema(w.t)) ? "guardada" : "")} tocar={(w) => void guardarPalavra(w.t, l.t)} /></span>
            {#if voz}<button class="ouve" onclick={() => falarEm(lingua.id, l.t)} aria-label="Ouvir a fala {k + 1}"><Icone nome="som" tamanho={20} /></button>{/if}
            <span class="pt">{l.pt}</span>
          </li>
        {/each}
      </ol>
    {/if}
  {/if}
  {#if erro}<p class="v-erro" role="alert">{erro}</p>{/if}
</Exercicio>

<style>
  .chat { list-style: none; padding: 0; margin: 0; display: grid; gap: 14px; }
  .chat li { display: grid; gap: 6px; justify-items: start; max-width: 88%; }
  .chat .eu { justify-self: end; justify-items: end; }
  .nota { padding: 11px 16px 12px; border-radius: 15px; background: var(--superficie); font-size: 0.96875rem; line-height: 1.45; text-align: left; }
  .fazer { display: grid; gap: 4px; }
  .v-campo .curto { min-height: 84px; }
  .pre { white-space: pre-wrap; }
  .dl { list-style: none; padding: 0; margin: 0; }
  .dl li { padding: 12px 0; display: grid; grid-template-columns: 22px 1fr auto; gap: 3px 8px; align-items: baseline; border-bottom: 1px solid var(--linha); }
  .quem { font-size: 0.9375rem; font-weight: 700; color: var(--grafite); }
  .dito { font-size: 1.15625rem; line-height: 1.5; font-weight: 560; }
  .pt { grid-column: 2; font-size: 0.9375rem; color: var(--grafite); }
  .ouve { width: 44px; height: 44px; display: grid; place-items: center; align-self: start; border: 0; background: none; color: var(--grafite); cursor: pointer; }
  .dito :global(.guardada) { text-decoration: underline; text-decoration-color: var(--marca); text-decoration-thickness: 2.5px; text-underline-offset: 5px; }
</style>
