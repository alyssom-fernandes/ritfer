<!--
  As opções de um baralho que mudam o dia a dia: novos, revisões e quanto lembrar. Valem na hora.
  O resto (passos, ordem, FSRS, simulador) continua na tela do próprio Anki, a um toque daqui.
-->
<script lang="ts">
  import { onMount } from "svelte";
  import Icone from "./Icone.svelte";
  import TelaAnki from "./TelaAnki.svelte";
  import { navegador, nucleo, type LimitesHoje, type Opcoes } from "./nucleo";

  let { id, nome, de = "Matérias", onsair }: { id: number; nome: string; /** para onde o voltar leva */ de?: string; onsair: () => void } = $props();

  let o = $state<Opcoes | null>(null);
  let erro = $state("");
  let salvo = $state("");
  let noAnki = $state(false);

  async function ler() {
    erro = "";
    try { o = await navegador.opcoes(id); } catch (e) { erro = `As opções não abriram: ${e instanceof Error ? e.message : e}`; }
  }
  onMount(ler);
  // "só hoje": um limite de novos que vale até o dia virar
  let hoje = $state<LimitesHoje | null>(null);
  onMount(() => { nucleo.limiteHojeLer(id).then((x) => (hoje = x), () => {}); });
  async function soHoje(novos: number | null) {
    try { hoje = await nucleo.limiteHoje(id, { novos }); erro = ""; } catch (e) { erro = `Não foi guardado: ${e instanceof Error ? e.message : e}`; }
  }
  const lido = (e: Event) => { const v = (e.currentTarget as HTMLInputElement).value, n = Math.round(Number(v)); return v !== "" && Number.isFinite(n) ? Math.min(9999, Math.max(0, n)) : null; };
  function digitar(campo: "novos" | "revisoes", e: Event) { const n = lido(e); if (n !== null) mudar(campo, n); }
  /** campo deixado vazio: volta o número que vale */
  const repor = (e: Event, v: number) => { (e.currentTarget as HTMLInputElement).value = String(v); };

  // grava um instante depois do último toque: o "+" apertado várias vezes é uma gravação só
  let espera: ReturnType<typeof setTimeout> | undefined;
  let pendente: { novos?: number; revisoes?: number; retencao?: number } = {};
  function mudar(campo: "novos" | "revisoes" | "retencao", valor: number) {
    if (!o) return;
    o = { ...o, [campo]: valor };
    pendente[campo] = valor;
    clearTimeout(espera);
    espera = setTimeout(() => void gravar(), 500);
  }
  async function gravar() {
    clearTimeout(espera);
    if (!Object.keys(pendente).length) return;
    const vai = pendente;
    pendente = {};
    try {
      const r = await navegador.gravarOpcoes(id, vai);
      if (!Object.keys(pendente).length) o = r;
      erro = "";
      salvo = "Guardado. Vale a partir do próximo cartão.";
    } catch (e) {
      erro = `Não foi guardado: ${e instanceof Error ? e.message : e}`;
      await navegador.opcoes(id).then((r) => (o = r)).catch(() => {});
    }
  }
  // sair logo depois de um toque não perde a mudança
  async function sair() { await gravar(); if (!erro) onsair(); }
  onMount(() => () => { void gravar(); });

  const passo = (campo: "novos" | "revisoes", d: number) => {
    const p = campo === "novos" ? 5 : 20;
    const v = o![campo];
    // de 7 para 10 ou 5: os passos caem em números redondos
    mudar(campo, Math.min(9999, Math.max(0, d > 0 ? (Math.floor(v / p) + 1) * p : (Math.ceil(v / p) - 1) * p)));
  };
  const diz = $derived.by(() => {
    const r = o?.retencao ?? 0;
    if (r >= 95) return "Você revisaria bem mais para esquecer só um pouco menos.";
    if (r >= 85) return "É a faixa indicada para a maioria.";
    return "Menos revisões por dia, e mais cartões esquecidos.";
  });
</script>

{#if noAnki}
  <div class="v-pagina anki">
    <button class="v-voltar" onclick={() => { noAnki = false; void ler(); }}><Icone nome="voltar" tamanho={20} />Opções de {nome}</button>
    <h1 class="v-titulo" tabindex="-1">Todas as opções do Anki</h1>
    <p class="v-intro">É a tela do próprio Anki. Salve no botão do alto dela.</p>
    {#if salvo}<p class="v-apoio" role="status">{salvo}</p>{/if}
    <TelaAnki rota="deck-options/{id}" titulo="Opções do baralho" carregando="Abrindo as opções…" onsalvo={() => (salvo = "Guardado. Vale a partir do próximo cartão.")} />
  </div>
{:else}
  <div class="v-pagina">
    <button class="v-voltar" onclick={sair}><Icone nome="voltar" tamanho={20} />{de}</button>
    <h1 tabindex="-1">Opções de {nome}</h1>
    {#if erro}<p class="v-erro" role="alert">{erro}</p>{/if}
    {#if o}
      <div class="v-op"><span>Cartões novos por dia</span>
        <span class="v-numero"><button onclick={() => passo("novos", -1)} disabled={o.novos === 0} aria-label="Menos cartões novos">−</button><input type="number" inputmode="numeric" min="0" max="9999" value={o.novos} aria-label="Cartões novos por dia" onfocus={(e) => e.currentTarget.select()} oninput={(e) => digitar("novos", e)} onblur={(e) => repor(e, o!.novos)} /><button onclick={() => passo("novos", 1)} aria-label="Mais cartões novos">+</button></span></div>
      {#if hoje}
        <div class="v-op"><span>Novos só hoje<em>{hoje.novos_so_hoje ? "Amanhã volta ao normal" : "Muda o limite até o fim do dia"}</em></span>
          <span class="v-numero">{#if hoje.novos_so_hoje}<button class="normal" onclick={() => soHoje(null)}>Voltar</button>{/if}<input type="number" inputmode="numeric" min="0" max="9999" value={hoje.novos} aria-label="Cartões novos só hoje" onfocus={(e) => e.currentTarget.select()} onchange={(e) => { const n = lido(e); if (n !== null) void soHoje(n); else repor(e, hoje!.novos); }} /></span></div>
      {/if}
      <div class="v-op"><span>Revisões por dia<em>No máximo. O que passar fica para amanhã</em></span>
        <span class="v-numero"><button onclick={() => passo("revisoes", -1)} disabled={o.revisoes === 0} aria-label="Menos revisões">−</button><input type="number" inputmode="numeric" min="0" max="9999" value={o.revisoes} aria-label="Revisões por dia" onfocus={(e) => e.currentTarget.select()} oninput={(e) => digitar("revisoes", e)} onblur={(e) => repor(e, o!.revisoes)} /><button onclick={() => passo("revisoes", 1)} aria-label="Mais revisões">+</button></span></div>

      {#if o.retencao !== null}
        <h2 class="solto">Quanto você quer lembrar</h2>
        <label class="v-faixa-valor" for="retencao"><span>Retenção desejada</span><output>{o.retencao}%</output></label>
        <input id="retencao" class="v-faixa" type="range" min={Math.min(80, o.retencao)} max={Math.max(97, o.retencao)} step="1" value={o.retencao}
          style:--p="{((o.retencao - Math.min(80, o.retencao)) / (Math.max(97, o.retencao) - Math.min(80, o.retencao))) * 100}%"
          oninput={(e) => mudar("retencao", Number(e.currentTarget.value))} />
        <p class="v-pontas" aria-hidden="true"><span>Menos revisões</span><span>Lembrar mais</span></p>
        <p class="v-apoio diz" aria-live="polite">Você lembraria de cerca de <b>{o.retencao} em cada 100</b> cartões na hora da revisão. {diz}</p>
      {/if}

      <ul class="v-linhas resto">
        <li><button onclick={() => { salvo = ""; void gravar(); noAnki = true; scrollTo(0, 0); }}><span>Todas as opções do Anki<em>{o.dias_sem_otimizar ? `Ajustar o FSRS ao seu histórico (faz ${o.dias_sem_otimizar} ${o.dias_sem_otimizar === 1 ? "dia" : "dias"}), passos e ordem` : "Ajustar o FSRS ao seu histórico, passos e ordem"}</em></span><Icone nome="seta" tamanho={18} /></button></li>
      </ul>
      <p class="v-apoio">Vale também no Anki, depois de sincronizar.{#if o.baralhos > 1}{" "}Estas opções servem a {o.baralhos} baralhos: a mudança vale para todos eles.{/if}</p>
      {#if salvo}<p class="v-apoio salvo" role="status">{salvo}</p>{/if}
    {:else if !erro}
      <p class="v-apoio" aria-busy="true">Abrindo…</p>
    {/if}
  </div>
{/if}

<style>
  .v-numero input { width: 66px; min-height: 46px; padding: 0; border: 1.5px solid var(--campo); border-radius: 10px; background: var(--superficie); color: var(--tinta); font: inherit; font-weight: 700; text-align: center; appearance: textfield; -moz-appearance: textfield; }
  .v-numero input::-webkit-inner-spin-button { display: none; }
  .v-numero .normal { width: auto; padding: 0 12px; font-size: 0.90625rem; }
  .diz { margin-top: 14px; }
  .diz b { color: var(--tinta); font-weight: 680; }
  .resto { margin: 26px 0 14px; }
  .salvo { margin-top: 10px; color: var(--certo-texto); font-weight: 600; }
  .anki > :global(*) { max-width: none; }
  div.v-op { cursor: default; }
</style>
