<!--
  Ajustes: hábito e metas. A meta mínima do dia, o plano por data (prova ou entrevista), o
  lembrete do app no Windows e a lista de atalhos de teclado.
  Copyright (C) 2026 Alyssom Fernandes
  Licença: GNU AGPL-3.0-or-later
-->
<script lang="ts">
  import { onMount } from "svelte";
  import Dica from "./Dica.svelte";
  import Atalhos from "./Atalhos.svelte";
  import { avisar, contaDoPlano, dataLocal, ehApp, gravarHabito, gravarLembrete, HABITO_PADRAO, lerHabito, lerLembrete, type Habito } from "./habito";
  import { emblemaLigado, ligarEmblema, temEmblema } from "./emblema";
  import { nucleo } from "./nucleo";

  let h = $state<Habito>({ ...HABITO_PADRAO });
  let carregado = false;
  // o texto do que está na coleção: só grava quando ele muda. Abrir a seção não regrava (cada
  // gravação carimba um mtime novo, e na sincronização o mais novo vence: o valor velho deste
  // aparelho apagaria a meta mudada no outro)
  let gravado = "";
  let baralhos = $state<string[]>([]);
  let conta = $state<{ dias: number; novos: number; porDia: number } | null>(null);
  let lembrete = $state(lerLembrete());
  let testeErro = $state("");
  let testeOk = $state(false);
  let erroGravar = $state("");
  // o número no ícone: só onde o aparelho sabe fazer
  const podeEmblema = temEmblema();
  let emblema = $state(podeEmblema && emblemaLigado());
  let avisoEmblema = $state("");
  async function mudarEmblema(e: Event) {
    const quer = (e.currentTarget as HTMLInputElement).checked;
    avisoEmblema = "";
    const r = await ligarEmblema(quer);
    emblema = r.ligado;
    if (r.motivo) avisoEmblema = r.motivo;
  }

  onMount(async () => {
    h = await lerHabito();
    gravado = JSON.stringify(h);
    carregado = true;
    const b = await nucleo.baralhos().catch(() => null);
    const nomes: string[] = [];
    // o caminho inteiro ("Frases::Casa"): a busca deck:"Casa" só acharia um baralho de primeiro nível
    const andar = (xs: { nome: string; filtrado: boolean; filhos: typeof xs }[], pai: string) => xs.forEach((x) => {
      const nome = pai ? `${pai}::${x.nome}` : x.nome;
      if (!x.filtrado) nomes.push(nome);
      andar(x.filhos, nome);
    });
    if (b) andar(b.baralhos, "");
    baralhos = nomes;
  });
  let tempo: ReturnType<typeof setTimeout> | undefined;
  $effect(() => {
    const v = $state.snapshot(h);
    if (!carregado) return;
    const texto = JSON.stringify(v);
    clearTimeout(tempo);
    if (texto === gravado) { void contaDoPlano(v).then((c) => (conta = c)).catch(() => {}); return; }
    tempo = setTimeout(async () => {
      try { await gravarHabito(v); gravado = texto; erroGravar = ""; }
      catch (e) { erroGravar = `A meta não foi salva: ${e instanceof Error ? e.message : e}`; }
      conta = await contaDoPlano(v).catch(() => null);
    }, 400);
  });
  $effect(() => gravarLembrete($state.snapshot(lembrete)));
  async function testar() {
    testeErro = ""; testeOk = false;
    try { await avisar("Ritfer", "Assim aparece o lembrete."); testeOk = true; } catch (e) { testeErro = String(e); }
  }
  // o dia daqui (o toISOString daria o dia em UTC: depois das 21h em Brasília, já é amanhã)
  const hoje = dataLocal(new Date());
  // lembrete pelo calendário (.ics): um evento diário que repete, para o celular e para quem não
  // usa o app de computador (o PWA do iPhone não notifica sem servidor). O arquivo não sai daqui.
  let horaIcs = $state(lembrete.hora || "20:00");
  function baixarIcs() {
    const [hh, mm] = horaIcs.split(":");
    const d = new Date(); const dia = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, "0")}${String(d.getDate()).padStart(2, "0")}`;
    const quando = h.gatilho?.trim() ? ` (${h.gatilho.trim().replace(/[,;\\]/g, " ")})` : "";
    const linhas = [
      "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Ritfer//Lembrete//PT", "BEGIN:VEVENT",
      `UID:ritfer-lembrete-${dia}@ritfer`, `DTSTAMP:${dia}T000000`, `DTSTART:${dia}T${hh}${mm}00`, "DURATION:PT10M",
      "RRULE:FREQ=DAILY", `SUMMARY:Ritfer: ${h.meta} cartões${quando}`,
      `DESCRIPTION:${(h.porque?.trim() || "A meta mínima de hoje").replace(/[,;\\]/g, " ")}`,
      "BEGIN:VALARM", "TRIGGER:PT0M", "ACTION:DISPLAY", "DESCRIPTION:Ritfer", "END:VALARM",
      "END:VEVENT", "END:VCALENDAR",
    ];
    const url = URL.createObjectURL(new Blob([linhas.join("\r\n")], { type: "text/calendar" }));
    const a = document.createElement("a"); a.href = url; a.download = "ritfer-lembrete.ics";
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  }
</script>

<section class="bloco" aria-labelledby="t-habito">
  <h2 id="t-habito" class="com-dica">Hábito e metas <Dica rotulo="Sobre as metas" texto="A meta mínima é pequena de propósito: num dia corrido, ela já faz o dia contar na semana. A meta e o plano por data vão com a coleção e sincronizam." /></h2>
  <label class="campo">Meta mínima do dia
    <span class="linha"><input type="number" min="1" max="500" bind:value={h.meta} /> cartões</span>
  </label>
  <label class="campo">Meta da semana <span class="nota">dias com estudo, em qualquer ordem; cartões e prática de inglês contam; meta não cumprida não vira dívida</span>
    <span class="linha"><input type="number" min="1" max="7" bind:value={h.semana} /> dias por semana</span>
  </label>
  <label class="campo">Por que você está estudando <span class="nota">aparece no alto do Hoje, nas suas palavras</span>
    <input bind:value={h.porque} maxlength="120" placeholder="Ex.: passar na entrevista sem travar" />
  </label>
  <label class="campo">Quando e onde <span class="nota">um plano se-então: "depois de X, eu estudo"; planos assim saem do papel mais que "vou estudar mais"</span>
    <input bind:value={h.gatilho} maxlength="120" placeholder="Ex.: depois do café, 10 minutos na mesa da cozinha" />
  </label>

  <h3 class="titulo-lista">Plano por data</h3>
  <p class="nota">Uma prova, entrevista ou viagem: o app diz quantos cartões novos por dia terminam o baralho a tempo.</p>
  {#if h.data}
    <div class="grade-data">
      <label class="campo">O que é <input bind:value={h.data.oque} placeholder="Entrevista" /></label>
      <label class="campo">Quando <input type="date" min={hoje} bind:value={h.data.quando} /></label>
      <label class="campo">Baralho
        <select bind:value={h.data.baralho}><option value="">Todos</option>{#each baralhos as b (b)}<option value={b}>{b}</option>{/each}</select>
      </label>
    </div>
    {#if conta}
      <p class="conta">{conta.dias === 0 ? "É hoje." : `Faltam ${conta.dias} ${conta.dias === 1 ? "dia" : "dias"}`}{conta.novos ? `: ${conta.porDia} novos por dia terminam os ${conta.novos} que faltam, com folga para revisar no fim.` : ": não há novos para começar nesse baralho."}</p>
    {/if}
    <button class="botao" onclick={() => (h.data = null)}>Tirar o plano por data</button>
  {:else}
    <button class="botao" onclick={() => (h.data = { quando: hoje, oque: "", baralho: "" })}>Marcar uma data</button>
  {/if}

  {#if ehApp()}
    <h3 class="titulo-lista com-dica">Lembrete <Dica rotulo="Como o lembrete funciona" texto="Uma notificação do Windows na hora escolhida, só nos dias em que você ainda não estudou. Funciona com o app aberto, mesmo minimizado. Vale só neste aparelho." /></h3>
    <div class="linha">
      <label class="linha"><input type="checkbox" bind:checked={lembrete.ligado} /> Lembrar às</label>
      <input type="time" bind:value={lembrete.hora} disabled={!lembrete.ligado} aria-label="Hora do lembrete" />
      <button class="botao" onclick={testar}>Testar</button>
    </div>
    {#if testeOk}<p class="nota" role="status">Notificação enviada.</p>{/if}
    {#if testeErro}<p class="nota" role="alert">A notificação não saiu: {testeErro}</p>{/if}
  {/if}

  {#if podeEmblema}
    <h3 class="titulo-lista">No ícone do app</h3>
    <label class="linha marcar"><input type="checkbox" checked={emblema} onchange={mudarEmblema} /> Mostrar no ícone quantos cartões faltam</label>
    {#if avisoEmblema}<p class="nota" role="alert">{avisoEmblema}</p>{/if}
  {/if}

  <h3 class="titulo-lista com-dica">Lembrete no calendário <Dica rotulo="Para que serve" texto="Um evento que se repete todo dia na hora escolhida, no calendário do celular ou do computador (iPhone, Android, Outlook, Google). Serve onde o app não manda notificação, como o PWA do iPhone. Abra o arquivo baixado para adicionar ao calendário." /></h3>
  <div class="linha">
    <input type="time" bind:value={horaIcs} aria-label="Hora do lembrete no calendário" />
    <button class="botao" onclick={baixarIcs}>Baixar o lembrete (.ics)</button>
  </div>

  {#if erroGravar}<p class="nota" role="alert">{erroGravar}</p>{/if}

  <details class="atalhos">
    <summary>Atalhos de teclado</summary>
    <Atalhos />
  </details>
</section>

<style>
  .campo { display: grid; gap: 4px; color: var(--grafite); font-size: var(--t-1); }
  .linha { display: flex; gap: var(--e2); align-items: center; flex-wrap: wrap; color: var(--tinta); font-size: var(--t0); }
  input, select { font: inherit; color: var(--tinta); background: var(--papel); border: 1px solid var(--linha-forte); border-radius: var(--r-controle); padding: 6px 10px; }
  input[type="number"] { width: 6em; }
  .titulo-lista { margin: var(--e3) 0 0; font-size: var(--t0); }
  .nota { margin: 0; color: var(--grafite); font-size: var(--t-1); }
  .grade-data { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 180px), 1fr)); gap: var(--e2); }
  .conta { margin: 0; color: var(--tinta); }
  .bloco > .botao { justify-self: start; }
  .atalhos { margin-top: var(--e3); }
  .atalhos summary { cursor: pointer; font-weight: 650; margin-bottom: var(--e3); }
  .marcar { cursor: pointer; flex-wrap: nowrap; }
  .marcar input { width: 20px; height: 20px; flex: none; margin: 0; accent-color: var(--marca); }
  /* no toque não há teclado: a lista de atalhos só alonga a página */
  @media (hover: none) and (pointer: coarse) { .atalhos { display: none; } }
</style>
