<!--
  Conversar com a IA (com a chave do próprio usuário, configurada em Ajustes): diálogo livre
  numa situação e num nível escolhidos, com a correção das suas frases em português;
  perguntar sobre uma frase; reescrever um texto em três registros; e montar um diálogo
  sobre um assunto para estudar. Só vai para a IA o que você escreve aqui.
  Copyright (C) 2026 Alyssom Fernandes
  Licença: GNU AGPL-3.0-or-later
-->
<script lang="ts">
  import { tick } from "svelte";
  import Exercicio from "./Exercicio.svelte";
  import { respostaIa, temChaveIa } from "../idioma/ia";
  import { falarIngles, temVozIngles } from "./audio";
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
  void temVozIngles().then((v) => (voz = v));

  // conversa
  const CENAS = ["um café", "a recepção de um hotel", "uma entrevista de emprego", "uma conversa com um colega de trabalho", "pedir informação na rua", "conhecer alguém numa festa", "uma loja de roupas", "o médico"];
  let cena = $state(CENAS[0]);
  let nivel = $state("A2");
  let msgs = $state<{ quem: "ia" | "eu"; en: string; correcao?: string }[]>([]);
  let entrada = $state("");
  async function pedir(sistema: string, usuario: string, json = false): Promise<string | null> {
    pensando = true; erro = "";
    try { return await respostaIa(sistema, usuario, json, 0.6); }
    catch (e) { erro = (e as Error).message; return null; }
    finally { pensando = false; }
  }
  async function comecarConversa() {
    msgs = [];
    const r = await pedir(`You are a friendly native English speaker role-playing ${cena}. The learner is Brazilian, CEFR ${nivel}. Speak only English at that level, 1-2 short sentences per turn, and always end with a question or prompt that keeps the conversation going.`, "Start the conversation.");
    if (r) { msgs = [{ quem: "ia", en: r }]; if (voz) void falarIngles(r); }
  }
  async function enviar() {
    const t = entrada.trim();
    if (!t || pensando) return;
    entrada = "";
    msgs = [...msgs, { quem: "eu", en: t }];
    for (const a of revisar(t).filter((x) => x.grau === "erro")) await registrarErro(a.padrao, ROTULOS_PADRAO[a.padrao] ?? a.rotulo, { errado: a.trecho, certo: a.sugestao });
    const historico = msgs.map((m) => `${m.quem === "ia" ? "Partner" : "Learner"}: ${m.en}`).join("\n");
    const r = await pedir(
      `You are a friendly native English speaker role-playing ${cena}. The learner is Brazilian, CEFR ${nivel}. Reply as JSON: {"reply": "your next turn in English at the learner's level, 1-2 short sentences, ending with a question", "correcao": "if the learner's LAST message has a real error or is very unnatural, explain the fix in Brazilian Portuguese in one short sentence, quoting the corrected English; otherwise empty string"}.`,
      historico, true);
    if (!r) return;
    try {
      const j = JSON.parse(r) as { reply?: string; correcao?: string };
      if (j.correcao) msgs[msgs.length - 1].correcao = j.correcao;
      msgs = [...msgs, { quem: "ia", en: j.reply ?? "" }];
      await registrar({ tipo: "fala", item: `ia:${cena}`, ok: !j.correcao, detalhe: { modo: "ia" } });
      if (voz && j.reply) void falarIngles(j.reply);
    } catch { msgs = [...msgs, { quem: "ia", en: r }]; }
    await tick();
    document.querySelector(".chat li:last-child")?.scrollIntoView({ block: "nearest" });
  }

  // pergunta, reescrever, diálogo
  let frase = $state("");
  let duvida = $state("");
  let resposta = $state("");
  async function perguntar() {
    const r = await pedir("Você é um professor de inglês para brasileiros. Responda em português do Brasil, com exemplos curtos em inglês, em no máximo 6 frases. Se não tiver certeza, diga.", `Frase: ${frase}\nPergunta: ${duvida || "O que esta frase significa e como ela funciona?"}`);
    if (r) resposta = r;
  }
  async function reescrever() {
    const r = await pedir("Rewrite the learner's English text in three versions. Use exactly these headings, each on its own line: 'Mais simples:', 'Mais natural:', 'Mais formal:'. After the three versions, add 'Notas:' with up to 3 short bullet points in Brazilian Portuguese about the main changes.", frase);
    if (r) resposta = r;
  }
  let dialogo = $state<{ a: string; en: string; pt: string }[]>([]);
  let guardadas = $state(new Set<string>());
  async function montarDialogo() {
    const r = await pedir(`Write a short natural dialogue for a Brazilian learner at CEFR ${nivel} about the topic given. Return JSON: {"linhas": [{"a": "A" or "B", "en": "English line", "pt": "tradução em português do Brasil"}]} with 8 to 10 lines.`, duvida || "everyday small talk", true);
    if (!r) return;
    try { dialogo = (JSON.parse(r) as { linhas: { a: string; en: string; pt: string }[] }).linhas ?? []; } catch { erro = "A IA não devolveu o diálogo no formato esperado. Tente de novo."; }
  }
  async function guardarPalavra(w: string, linha: string) {
    await guardarCandidato({ lema: lema(w), forma: w, frase: linha, fonte: "Diálogo da IA" });
    guardadas = new Set([...guardadas, lema(w)]);
  }
  const MODOS: { id: Modo; t: string; d: string }[] = [
    { id: "conversa", t: "Conversar", d: "Uma conversa numa situação, no seu nível, com a correção das suas frases." },
    { id: "pergunta", t: "Perguntar sobre uma frase", d: "Cole uma frase e pergunte o que quiser sobre ela." },
    { id: "reescrever", t: "Reescrever um texto seu", d: "Três versões: mais simples, mais natural e mais formal." },
    { id: "dialogo", t: "Montar um diálogo", d: "Um diálogo sobre um assunto seu, com tradução, para estudar." },
  ];
</script>

<Exercicio titulo={modo ? MODOS.find((m) => m.id === modo)!.t : "Conversar com a IA"} onvoltar={modo ? () => { modo = null; resposta = ""; erro = ""; } : onvoltar} voltar={modo ? "Conversar com a IA" : "Praticar"}
  dica="Usa a IA da Groq com a sua chave (em Ajustes). Só vai o que você escreve nesta tela, nada da sua coleção. A IA pode errar, principalmente em gramática sutil.">
  {#if !temChave}
    <section class="bloco"><p>Para usar, cole a sua chave da Groq em Ajustes, na seção IA. A chave fica só neste aparelho.</p></section>
  {:else if !modo}
    <div class="modos">{#each MODOS as m (m.id)}<button class="modo" onclick={() => { modo = m.id; if (m.id === "conversa") msgs = []; }}><strong>{m.t}</strong><span>{m.d}</span></button>{/each}</div>
  {:else if modo === "conversa"}
    <section class="bloco">
      <div class="linha">
        <label>Situação <select bind:value={cena}>{#each CENAS as c (c)}<option value={c}>{c}</option>{/each}</select></label>
        <label>Nível <select bind:value={nivel}>{#each ["A1", "A2", "B1", "B2"] as n (n)}<option>{n}</option>{/each}</select></label>
        <button class="botao principal" onclick={comecarConversa} disabled={pensando}>{msgs.length ? "Recomeçar" : "Começar"}</button>
      </div>
      <ol class="chat" aria-live="polite">
        {#each msgs as m, k (k)}
          <li class={m.quem}>
            <span class="balao" lang="en">{m.en}</span>
            {#if m.quem === "ia" && voz}<button class="mini" onclick={() => falarIngles(m.en)}>Ouvir</button>{/if}
            {#if m.correcao}<span class="corr">{m.correcao}</span>{/if}
          </li>
        {/each}
      </ol>
      {#if msgs.length}
        <div class="linha">
          <input class="campo" bind:value={entrada} lang="en" placeholder="Responda em inglês" aria-label="Sua resposta" onkeydown={(e) => e.key === "Enter" && enviar()} />
          <button class="botao principal" onclick={enviar} disabled={!entrada.trim() || pensando} aria-busy={pensando}>Enviar</button>
        </div>
      {/if}
    </section>
  {:else if modo === "pergunta" || modo === "reescrever"}
    <section class="bloco">
      <label for="ia-frase">{modo === "pergunta" ? "A frase" : "O seu texto em inglês"}</label>
      <textarea id="ia-frase" bind:value={frase} rows={modo === "pergunta" ? 2 : 6} lang="en"></textarea>
      {#if modo === "pergunta"}<label for="ia-duvida">Sua pergunta (opcional)</label><input id="ia-duvida" class="campo" bind:value={duvida} placeholder="Por que aqui é have been e não was?" />{/if}
      <button class="botao principal" onclick={modo === "pergunta" ? perguntar : reescrever} disabled={!frase.trim() || pensando} aria-busy={pensando}>{pensando ? "Perguntando…" : modo === "pergunta" ? "Perguntar" : "Reescrever"}</button>
      {#if resposta}<div class="ia"><p class="rotulo">Sugestão da IA (pode errar)</p><p class="pre">{resposta}</p></div>{/if}
    </section>
  {:else}
    <section class="bloco">
      <div class="linha">
        <input class="campo" bind:value={duvida} placeholder="Assunto: alugar um carro, reclamar do barulho..." aria-label="Assunto do diálogo" />
        <select bind:value={nivel} aria-label="Nível">{#each ["A1", "A2", "B1", "B2"] as n (n)}<option>{n}</option>{/each}</select>
        <button class="botao principal" onclick={montarDialogo} disabled={pensando} aria-busy={pensando}>{pensando ? "Montando…" : "Montar"}</button>
      </div>
      {#if dialogo.length}
        <p>Toque numa palavra para guardá-la com a frase.</p>
        <ol class="dl">
          {#each dialogo as l, k (k)}
            <li>
              <span class="quem">{l.a}</span>
              <span lang="en">{#each l.en.split(/(\s+)/) as w, n (n)}{#if /[A-Za-z]/.test(w)}<button class="w" class:guardada={guardadas.has(lema(w.replace(/[^A-Za-z'-]/g, "")))} onclick={() => guardarPalavra(w.replace(/[^A-Za-z'-]/g, ""), l.en)}>{w}</button>{:else}{w}{/if}{/each}</span>
              {#if voz}<button class="mini" onclick={() => falarIngles(l.en)}>Ouvir</button>{/if}
              <span class="pt">{l.pt}</span>
            </li>
          {/each}
        </ol>
      {/if}
    </section>
  {/if}
  {#if erro}<p role="alert">{erro}</p>{/if}
</Exercicio>

<style>
  .modos { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 260px), 1fr)); gap: var(--e2); }
  .modo { font: inherit; text-align: left; border: 0; border-radius: var(--r-controle); background: var(--superficie); box-shadow: var(--sombra-palco); padding: var(--e3) var(--e4); color: var(--tinta); cursor: pointer; display: grid; gap: 2px; }
  .modo span { color: var(--grafite); font-size: var(--t-1); }
  .modo:hover { background: var(--superficie-2); }
  .linha { display: flex; gap: var(--e2); flex-wrap: wrap; align-items: center; }
  .linha label { display: inline-flex; gap: 6px; align-items: center; color: var(--grafite); }
  select { font: inherit; padding: 6px 10px; border-radius: var(--r-controle); border: 1px solid var(--linha-forte); background: var(--superficie); color: var(--tinta); }
  .campo { flex: 1; min-width: 200px; font: inherit; font-size: var(--t0); padding: 10px 14px; border-radius: var(--r-controle); border: 1px solid var(--linha-forte); background: var(--papel); color: var(--tinta); }
  textarea { font: inherit; font-size: var(--t0); padding: 10px 14px; border-radius: var(--r-controle); border: 1px solid var(--linha-forte); background: var(--papel); color: var(--tinta); width: 100%; box-sizing: border-box; }
  .chat { list-style: none; padding: 0; margin: var(--e2) 0; display: grid; gap: var(--e2); max-height: 55vh; overflow-y: auto; }
  .chat li { display: grid; gap: 4px; max-width: 80%; justify-items: start; }
  .chat li.eu { justify-self: end; justify-items: end; }
  .balao { padding: 10px 14px; border-radius: 16px; background: var(--papel); font-size: var(--t1); }
  .eu .balao { background: var(--marca); color: var(--marca-tinta); }
  .corr { font-size: var(--t-1); padding: 6px 10px; border-radius: var(--r-controle); box-shadow: inset 3px 0 0 var(--nota-2); background: var(--papel); }
  .mini { font: inherit; font-size: var(--t-1); border: 0; background: none; color: var(--grafite); cursor: pointer; text-decoration: underline; padding: 0; }
  .ia { border-left: 3px solid var(--marca); padding: var(--e2) var(--e3); background: var(--papel); }
  .ia p { margin: 0; }
  .rotulo { color: var(--grafite); font-size: var(--t-1); font-weight: 600; }
  .pre { white-space: pre-wrap; }
  .dl { list-style: none; padding: 0; margin: 0; display: grid; gap: var(--e2); }
  .dl li { display: grid; grid-template-columns: 1.6em 1fr auto; gap: 2px 8px; font-size: var(--t1); }
  .dl .pt { grid-column: 2 / 4; color: var(--grafite); font-size: var(--t-1); }
  .quem { font-weight: 700; color: var(--grafite); }
  .w { font: inherit; color: inherit; background: none; border: 0; padding: 0; cursor: pointer; }
  .w:hover, .w.guardada { text-decoration: underline; }
  .bloco > .botao { justify-self: start; }
</style>
