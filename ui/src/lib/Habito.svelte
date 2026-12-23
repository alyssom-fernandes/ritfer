<!--
  Ajustes: o que é do hábito, em três páginas curtas (rodada 13, 22/12/2026), cada uma pela sua
  parte: "objetivo" (o motivo e o "quando e onde", junto do objetivo da língua); "metas" (a meta
  mínima do dia, a meta da semana, a sequência, os dias de descanso com os dias leves do FSRS e o
  plano por data); "lembretes" (o do app no Windows, o da noite por push, o número no ícone e o do
  calendário). Tudo vale na hora. Os atalhos de teclado ficam na Ajuda.
  Copyright (C) 2026 Alyssom Fernandes
  Licença: GNU AGPL-3.0-or-later
-->
<script lang="ts">
  import { onMount } from "svelte";
  import Dica from "./Dica.svelte";
  import { avisar, contaDoPlano, dataLocal, descansoAtual, ehApp, gravarHabito, gravarLembrete, HABITO_PADRAO, lerHabito, lerLembrete, mudarDescanso, type Habito } from "./habito";
  import { emblemaLigado, ligarEmblema, temEmblema } from "./emblema";
  import { navegador, nucleo } from "./nucleo";
  import { desligarLembretePush, lerLembretePush, ligarLembretePush, pushDisponivel, pushPrecisaInstalar, testarLembretePush } from "./lembrete";
  import { INTERVALO_VOLTA, MAX_FOLGAS } from "./sequencia";

  let { parte }: { parte: "objetivo" | "metas" | "lembretes" } = $props();
  let h = $state<Habito>({ ...HABITO_PADRAO });

  // ---- dias de descanso: valem de hoje em diante (o passado fica); opcionalmente, também nos
  // dias leves do FSRS, para as revisões não se acumularem nesses dias
  const SEMANA: [number, string][] = [[1, "seg"], [2, "ter"], [3, "qua"], [4, "qui"], [5, "sex"], [6, "sáb"], [0, "dom"]];
  /** dia da semana do JS (0 = domingo) para o índice do Anki (0 = segunda) */
  const doAnki = (d: number) => (d + 6) % 7;
  let hojeAnki = $state<number | null>(null);
  let avisoLeves = $state("");
  let mexendoLeves = $state(false);
  const descanso = $derived(descansoAtual(h));
  async function alternarDescanso(dia: number) {
    if (hojeAnki === null) return;
    const novos = descanso.includes(dia) ? descanso.filter((x) => x !== dia) : [...descanso, dia];
    h.descanso = mudarDescanso(h, hojeAnki, novos);
    if ((h.leves ?? []).length) await aplicarLeves(novos);
  }
  /** põe os dias de `dias` como "mínimo" nos dias leves e devolve ao normal os que saíram */
  async function aplicarLeves(dias: number[]) {
    mexendoLeves = true;
    avisoLeves = "";
    try {
      const saem = (h.leves ?? []).filter((d) => !dias.includes(d));
      await navegador.diasLeves(dias.map(doAnki), saem.map(doAnki));
      h.leves = [...dias];
      avisoLeves = dias.length ? "Feito: as próximas revisões evitam esses dias." : "Feito: esses dias voltaram ao normal.";
    } catch (e) {
      avisoLeves = `As revisões não mudaram: ${e instanceof Error ? e.message : e}`;
    } finally {
      mexendoLeves = false;
    }
  }
  async function mudarLeves(e: Event) {
    const quer = (e.currentTarget as HTMLInputElement).checked;
    await aplicarLeves(quer ? descanso : []);
  }

  // ---- o lembrete à noite por push (iPhone instalado, Android, navegador do computador)
  const podePush = pushDisponivel();
  const precisaInstalar = pushPrecisaInstalar();
  let push = $state(lerLembretePush());
  let avisoPush = $state("");
  let mexendoPush = $state(false);
  async function mudarPush(e: Event) {
    const quer = (e.currentTarget as HTMLInputElement).checked;
    mexendoPush = true;
    avisoPush = "";
    if (quer) {
      const r = await ligarLembretePush(push.hora);
      avisoPush = r.ok ? `Ligado: às ${push.hora}, só nos dias sem estudo.` : (r.motivo ?? "");
    } else {
      await desligarLembretePush();
      avisoPush = "Desligado. O servidor apagou o registro deste aparelho.";
    }
    push = lerLembretePush();
    mexendoPush = false;
  }
  async function mudarHoraPush(e: Event) {
    const hora = (e.currentTarget as HTMLInputElement).value;
    if (!/^\d{2}:\d{2}$/.test(hora)) return;
    push = { ...push, hora };
    if (!push.ligado) return;
    const r = await ligarLembretePush(hora);
    avisoPush = r.ok ? `Agora às ${hora}.` : (r.motivo ?? "");
    push = lerLembretePush();
  }
  async function testarPush() {
    avisoPush = "";
    const r = await testarLembretePush();
    avisoPush = r.ok ? "Pedido enviado: o aviso deve chegar em alguns segundos." : (r.motivo ?? "");
  }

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
    nucleo.resumo().then((r) => (hojeAnki = r.dia_do_anki)).catch(() => {});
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

{#if parte === "objetivo"}
  <!-- o motivo e o "quando e onde" moram com o objetivo: são da pessoa, nas palavras dela -->
  <section class="bloco" aria-label="Seu motivo" id="aj-motivo">
    <label class="campo">Por que você está estudando
      <input bind:value={h.porque} maxlength="120" placeholder="Ex.: passar na entrevista sem travar" />
    </label>
    <label class="campo">Quando e onde
      <input bind:value={h.gatilho} maxlength="120" placeholder="Ex.: depois do café, na cozinha" />
    </label>
    {#if erroGravar}<p class="nota" role="alert">{erroGravar}</p>{/if}
  </section>
{:else if parte === "metas"}
  <!-- nota embaixo de um controle só quando a consequência não é óbvia, em até seis palavras; o
       resto fica nas dicas e na Ajuda (rodada 12, 22/12/2026) -->
  <section class="bloco" aria-labelledby="t-metas">
    <h2 id="t-metas" class="repete">Metas e sequência</h2>
    <h3 class="titulo-lista com-dica primeiro" id="aj-metas">Metas <Dica rotulo="Sobre as metas" texto="A meta mínima é pequena de propósito: num dia corrido, é o pouco que já vale a pena. A da semana conta dias com estudo, em qualquer ordem, e o que faltar não passa para a semana seguinte. As metas e o plano por data vão com a coleção e sincronizam." /></h3>
    <label class="campo">Meta mínima do dia
      <span class="linha"><input type="number" min="1" max="500" bind:value={h.meta} /> cartões</span>
    </label>
    <label class="campo">Meta da semana
      <span class="linha"><input type="number" min="1" max="7" bind:value={h.semana} /> dias por semana</span>
    </label>

    <!-- ligar e desligar é a chave dos outros Ajustes: o nome, a explicação embaixo e a peça à direita -->
    <h3 class="titulo-lista com-dica" id="aj-sequencia">Sequência de dias <Dica rotulo="Como a sequência funciona" texto="Um cartão ou um exercício de língua já faz o dia contar. A cada 7 dias estudados, você ganha uma folga e guarda até {MAX_FOLGAS}; sem folga, estudar no dia seguinte mantém a sequência, uma vez a cada {INTERVALO_VOLTA} dias. O recorde e o total nunca zeram." /></h3>
    <div class="preferencia">
      <label class="chave">
        <input type="checkbox" role="switch" checked={h.sequencia !== false} onchange={(e) => (h.sequencia = e.currentTarget.checked)} />
        <span class="trilho" aria-hidden="true"><span></span></span>
        <span class="texto"><strong>Mostrar a sequência no Hoje</strong></span>
      </label>
    </div>
    <label class="campo">Quero chegar a
      <span class="linha"><select bind:value={h.alvo}>
        <option value={0}>Sem meta</option>
        {#each [7, 14, 30, 50, 100, 180, 365, 500, 1000] as n (n)}<option value={n}>{n.toLocaleString("pt-BR")} dias seguidos</option>{/each}
      </select></span>
    </label>

    <h3 class="titulo-lista" id="aj-descanso">Dias de descanso</h3>
    <p class="nota">Não quebram a sequência.</p>
    <div class="dias-semana" role="group" aria-label="Dias de descanso">
      {#each SEMANA as [dia, nome] (dia)}
        <button class="dia" aria-pressed={descanso.includes(dia)} disabled={hojeAnki === null || mexendoLeves} onclick={() => alternarDescanso(dia)}>{nome}</button>
      {/each}
    </div>
    {#if descanso.length || (h.leves ?? []).length}
      <div class="preferencia">
        <label class="chave">
          <input type="checkbox" role="switch" checked={(h.leves ?? []).length > 0} disabled={mexendoLeves} onchange={mudarLeves} />
          <span class="trilho" aria-hidden="true"><span></span></span>
          <span class="texto"><strong>Menos revisões nesses dias</strong><span>Vale para as próximas revisões.</span></span>
        </label>
      </div>
    {/if}
    {#if avisoLeves}<p class="nota" role="status">{avisoLeves}</p>{/if}

    <h3 class="titulo-lista" id="aj-data">Plano por data</h3>
    <p class="nota">Para uma prova ou viagem.</p>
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

    {#if erroGravar}<p class="nota" role="alert">{erroGravar}</p>{/if}
  </section>
{:else}
  <section class="bloco" aria-labelledby="t-lembretes">
    <h2 id="t-lembretes" class="repete">Lembretes</h2>
    {#if ehApp()}
      <h3 class="titulo-lista com-dica">Lembrete <Dica rotulo="Como o lembrete funciona" texto="Uma notificação do Windows na hora escolhida, só nos dias em que você ainda não estudou. Funciona com o app aberto, mesmo minimizado. Vale só neste aparelho." /></h3>
      <div class="preferencia">
        <label class="chave">
          <input type="checkbox" role="switch" bind:checked={lembrete.ligado} />
          <span class="trilho" aria-hidden="true"><span></span></span>
          <span class="texto"><strong>Avisar neste aparelho</strong><span>Só nos dias sem estudo.</span></span>
        </label>
      </div>
      <div class="linha">
        <input type="time" bind:value={lembrete.hora} disabled={!lembrete.ligado} aria-label="Hora do lembrete" />
        <button class="botao" onclick={testar}>Testar</button>
      </div>
      {#if testeOk}<p class="nota" role="status">Notificação enviada.</p>{/if}
      {#if testeErro}<p class="nota" role="alert">A notificação não saiu: {testeErro}</p>{/if}
    {/if}

    {#if podePush}
      <h3 class="titulo-lista com-dica">Lembrete à noite <Dica rotulo="Como o lembrete funciona" texto="Na hora escolhida, só nos dias que ainda não tiveram estudo, um aviso neste aparelho; ele para depois de 7 dias seguidos sem estudo. Para avisar, um servidor do Ritfer guarda o endereço de aviso deste aparelho (dado pela Apple ou pelo Google), a hora, o fuso e a data do último dia com estudo; nada dos cartões. Desligar apaga o registro." /></h3>
      <div class="preferencia">
        <label class="chave">
          <input type="checkbox" role="switch" checked={push.ligado} disabled={mexendoPush} onchange={mudarPush} />
          <span class="trilho" aria-hidden="true"><span></span></span>
          <span class="texto"><strong>Avisar neste aparelho</strong><span>Só nos dias sem estudo.</span></span>
        </label>
      </div>
      <!-- a hora e o teste na mesma linha: o Testar só aparece com o aviso ligado -->
      <div class="linha">
        <input type="time" value={push.hora} onchange={mudarHoraPush} aria-label="Hora do lembrete à noite" />
        {#if push.ligado}<button class="botao" onclick={testarPush}>Testar</button>{/if}
      </div>
      {#if avisoPush}<p class="nota" role="status">{avisoPush}</p>{/if}
    {:else if precisaInstalar}
      <h3 class="titulo-lista">Lembrete à noite</h3>
      <p class="nota">Instale o Ritfer para receber. No iPhone: Safari, Compartilhar, Adicionar à Tela de Início.</p>
    {/if}

    {#if podeEmblema}
      <div class="preferencia" id="aj-icone">
        <label class="chave">
          <input type="checkbox" role="switch" checked={emblema} onchange={mudarEmblema} />
          <span class="trilho" aria-hidden="true"><span></span></span>
          <span class="texto"><strong>No ícone do app</strong><span>Quantos cartões faltam hoje.</span></span>
        </label>
      </div>
      {#if avisoEmblema}<p class="nota" role="alert">{avisoEmblema}</p>{/if}
    {/if}

    <h3 class="titulo-lista com-dica" id="aj-calendario">Lembrete no calendário <Dica rotulo="Para que serve" texto="Um evento que se repete todo dia na hora escolhida, no calendário do celular ou do computador (iPhone, Android, Outlook, Google). Serve onde o lembrete à noite não chega. Abra o arquivo baixado para adicionar ao calendário." /></h3>
    <div class="linha">
      <input type="time" bind:value={horaIcs} aria-label="Hora do lembrete no calendário" />
      <button class="botao" onclick={baixarIcs}>Baixar o lembrete (.ics)</button>
    </div>
  </section>
{/if}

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
  /* os sete dias numa linha a partir de 375 px, com alvo de 44 px; no celular menor, duas linhas.
     São as fichas de Praticar (Sem som, Sem microfone): cinza cheio, sem contorno; a marcada enche */
  .dias-semana { display: flex; flex-wrap: wrap; gap: 4px; max-width: 460px; }
  .dia { flex: 1 0 44px; max-width: 64px; min-height: 44px; padding: 0; border: 0; border-radius: 12px; background: var(--superficie-2); color: var(--tinta); font: inherit; font-size: 15px; font-weight: 620; cursor: pointer; }
  .dia[aria-pressed="true"] { background: var(--marca); color: var(--marca-tinta); }
  .dia:disabled { cursor: progress; opacity: 0.7; }
</style>
