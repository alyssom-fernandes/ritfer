<!-- Hoje: onde o usuário está no ritmo, o plano para retomar e os baralhos com algo para hoje.
     A árvore inteira, com as contagens e a busca, fica na tela Baralhos. -->
<script lang="ts">
  import { onMount } from "svelte";
  import LinhaDoRitmo from "../lib/LinhaDoRitmo.svelte";
  import CalendarioDoRitmo from "../lib/CalendarioDoRitmo.svelte";
  import Plano from "../lib/Plano.svelte";
  import { nucleo, type Baralho, type DiaHistorico, type Plano as TPlano, type Resumo, type Saude } from "../lib/nucleo";
  import { calcularSequencia, MAX_FOLGAS } from "../lib/sequencia";

  let { onestudar, onbaralhos, ondados, onouvir }: {
    onestudar: (meta: number, baralho: string, origem: "plano" | "baralho") => void;
    onbaralhos: () => void;
    ondados: () => void;
    onouvir?: () => void;
  } = $props();

  let resumo = $state<Resumo | null>(null);
  let dias = $state<DiaHistorico[]>([]);
  let baralhos = $state<Baralho[]>([]);
  let atual = $state<number | null>(null);
  let plano = $state<TPlano>({ modo: "prazo", dias: 14, minutos: 15 });
  let erro = $state("");
  let saude = $state<Saude | null>(null);
  let avisoPlano = $state("");
  let planoCarregado = false;
  let planoGravado = "";

  const numero = new Intl.NumberFormat("pt-BR");

  // o ano aparece como calendário (grade de dias) ou como linha; a escolha fica neste aparelho
  type Vista = "calendario" | "linha";
  let vista = $state<Vista>((() => {
    try { return localStorage.getItem("ritfer:vista-ritmo") === "linha" ? "linha" : "calendario"; } catch { return "calendario"; }
  })());
  function mudarVista(v: Vista) {
    vista = v;
    try { localStorage.setItem("ritfer:vista-ritmo", v); } catch { /* sem localStorage: vale só agora */ }
  }

  onMount(async () => {
    try {
      const [r, h, b, p] = await Promise.all([
        nucleo.resumo(), nucleo.historico(365), nucleo.baralhos(), nucleo.lerPlano(),
      ]);
      resumo = r;
      dias = h.dias;
      baralhos = b.baralhos;
      atual = b.atual;
      if (p) plano = { ...plano, ...p };
      planoGravado = JSON.stringify({ modo: plano.modo, dias: plano.dias, minutos: plano.minutos });
      planoCarregado = true;
      nucleo.saude().then((x) => (saude = x)).catch(() => {});
    } catch (e) {
      erro = String(e instanceof Error ? e.message : e);
    }
  });

  // grava o plano na coleção só quando ele muda de fato: cada gravação marca a
  // coleção como modificada, e na sincronização a tabela config vai inteira (docs/SYNC.md)
  let temporizador: ReturnType<typeof setTimeout> | undefined;
  $effect(() => {
    const p = { modo: plano.modo, dias: plano.dias, minutos: plano.minutos };
    const texto = JSON.stringify(p);
    if (!planoCarregado || texto === planoGravado) return;
    clearTimeout(temporizador);
    temporizador = setTimeout(() => {
      planoGravado = texto;
      nucleo.gravarPlano(p).catch(() => {});
    }, 400);
  });

  // só os baralhos com algo para hoje, os maiores primeiro; o resto fica na tela Baralhos
  const paraHoje = $derived(
    baralhos
      .map((b) => ({ b, n: b.novos + b.aprendizado + b.revisao }))
      .filter((x) => x.n > 0 && !(x.b.filtrado && x.b.nome === "Recuperação"))
      .sort((a, b) => b.n - a.n)
      .slice(0, 5),
  );
  const feitasHoje = $derived(dias.find((d) => d.dias_atras === 0)?.revisoes ?? 0);
  const seq = $derived(calcularSequencia(dias));
  const pct = (x: number | null) => (x === null ? "—" : `${Math.round(x * 100)}%`);

  const titulo = $derived.by(() => {
    const d = resumo?.dias_sem_estudar;
    if (d === null || d === undefined) return "Nenhuma revisão registrada ainda.";
    if (d <= 0) return "Você já estudou hoje.";
    if (d === 1) return "Sua última sessão foi ontem.";
    return `Você parou há ${numero.format(d)} dias.`;
  });

  async function estudarBaralho(b: Baralho, meta?: number) {
    await nucleo.escolherBaralho(b.id);
    onestudar(meta ?? b.novos + b.aprendizado + b.revisao, b.nome, "baralho");
  }

  // o plano monta o baralho filtrado "Recuperação" com a cota que falta hoje (escopo 17.2)
  async function comecar(meta: number) {
    avisoPlano = "";
    try {
      const r = await nucleo.planoAplicar(meta);
      if (r.encerrado) {
        avisoPlano = "Não há mais revisões atrasadas. O baralho Recuperação foi removido.";
        return;
      }
      if (r.em_outros_filtrados) {
        avisoPlano = `${r.em_outros_filtrados} cartões vencidos estão noutros baralhos filtrados e ficaram fora do plano.`;
      }
      onestudar(Math.min(meta, r.cartoes ?? meta), r.nome ?? "Recuperação", "plano");
    } catch (e) {
      avisoPlano = `O plano não foi montado: ${e instanceof Error ? e.message : e}`;
    }
  }

  function tecla(e: KeyboardEvent) {
    if (e.key === "Enter" && !e.repeat && document.activeElement === document.body) {
      e.preventDefault();
      (document.querySelector(".comecar") as HTMLButtonElement | null)?.click();
    }
  }
</script>

<svelte:window onkeydown={tecla} />

{#if erro}
  <div class="erro" role="alert">
    <h1>A coleção não abriu.</h1>
    <p>{erro}</p>
  </div>
{:else if resumo && resumo.cartoes === 0}
  <div class="vazia">
    <h1>A coleção está vazia.</h1>
    <p class="sub">Sem cartões, não há o que revisar nem plano para montar. Os seus cartões do Anki
      chegam por um backup (.colpkg) ou pelo servidor de sincronização.</p>
    <button class="primario" onclick={ondados}>Importar ou sincronizar em Dados</button>
  </div>
{:else if resumo}
  <div class="hoje">
    <header class="estado">
      <h1>{titulo}</h1>
      <p class="sub">
        {numero.format(resumo.vencidos)} {resumo.vencidos === 1 ? "revisão espera" : "revisões esperam"}
        em {numero.format(resumo.cartoes)} cartões.{#if (resumo.dias_sem_estudar ?? 0) >= 7}{" "}Dá para voltar sem atropelo.{/if}
      </p>
    </header>

    <section class="ritmo" aria-label="Seu ritmo no último ano">
      <div class="vistas" role="radiogroup" aria-label="Mostrar o ano como">
        <button role="radio" aria-checked={vista === "calendario"} class:ativa={vista === "calendario"} onclick={() => mudarVista("calendario")}>Calendário</button>
        <button role="radio" aria-checked={vista === "linha"} class:ativa={vista === "linha"} onclick={() => mudarVista("linha")}>Linha</button>
      </div>
      {#if vista === "calendario"}
        <CalendarioDoRitmo {dias} diasSemEstudar={resumo.dias_sem_estudar} />
      {:else}
        <LinhaDoRitmo {dias} diasSemEstudar={resumo.dias_sem_estudar} />
      {/if}
      <div class="sequencia" aria-label="Sequência de dias">
        {#if seq.dias > 0}
          <span><strong>{seq.dias}</strong> {seq.dias === 1 ? "dia seguido" : "dias seguidos"}</span>
          <span class="folgas" title="A cada 7 dias de estudo você guarda uma folga, até {MAX_FOLGAS}. Um dia sem estudo gasta uma folga e a sequência continua.">
            {#if seq.folgas > 0}{#each { length: MAX_FOLGAS } as _, i (i)}<span class="folga" class:guardada={i < seq.folgas}></span>{/each}{/if}
            {seq.folgas === 0 ? "nenhuma folga guardada ainda" : seq.folgas === 1 ? "1 folga guardada" : `${seq.folgas} folgas guardadas`}
          </span>
        {:else}
          <span>A sequência começa com a primeira revisão de hoje.</span>
        {/if}
      </div>
      {#if saude?.aviso}
        <aside class="saude">
          <strong>O "Difícil" parece estar fazendo o papel do "De novo".</strong>
          Depois de um "Difícil", a revisão seguinte passou em {pct(saude.passou_depois_dificil)} das vezes;
          depois de um "Bom", em {pct(saude.passou_depois_bom)}. "Difícil" quer dizer "lembrei, com esforço".
          Quando você não lembrou, "De novo" agenda melhor.
        </aside>
      {/if}
    </section>

    <Plano {resumo} bind:plano {feitasHoje} aviso={avisoPlano} oncomecar={comecar} />

    <section class="baralhos" aria-labelledby="titulo-baralhos">
      <h2 id="titulo-baralhos">Para hoje nos baralhos</h2>
      {#if paraHoje.length}
        <ul>
          {#each paraHoje as { b, n } (b.id)}
            <li class:atual={b.id === atual}>
              <button onclick={() => estudarBaralho(b)}>
                <span class="nome">{b.nome}</span>
                <span class="quanto" aria-label="{n} para hoje: {b.novos} novos, {b.aprendizado} aprendendo, {b.revisao} para revisar">
                  {#if b.novos}<span class="novo">{numero.format(b.novos)} <small>{b.novos === 1 ? "novo" : "novos"}</small></span>{/if}
                  {#if b.aprendizado}<span class="aprendizado">{numero.format(b.aprendizado)} <small>aprendendo</small></span>{/if}
                  {#if b.revisao}<span class="revisao">{numero.format(b.revisao)} <small>revisar</small></span>{/if}
                </span>
              </button>
            </li>
          {/each}
        </ul>
      {:else}
        <p class="nada">Nenhum baralho tem cartões para hoje. As revisões novas aparecem amanhã.</p>
      {/if}
      <button class="todos" onclick={onbaralhos}>Todos os baralhos e a busca <span aria-hidden="true">→</span></button>
      {#if onouvir}
        <button class="todos" onclick={onouvir}>Ouvir as revisões, mãos-livres <span aria-hidden="true">→</span></button>
      {/if}
    </section>
  </div>
{:else}
  <div class="carregando" aria-busy="true"><span class="so-leitor">Abrindo a coleção</span></div>
{/if}

<style>
  .hoje {
    max-width: 1120px;
    margin: 0 auto;
    padding: var(--e7) var(--e6) var(--e8);
    display: grid;
    grid-template-columns: minmax(0, 1fr) 360px;
    grid-template-areas: "estado plano" "ritmo plano" "baralhos plano";
    grid-template-rows: auto auto 1fr;
    gap: var(--e7) var(--e7);
    align-items: start;
  }
  .estado { grid-area: estado; min-width: 0; }
  .estado .sub { margin-bottom: 0; }
  .ritmo { grid-area: ritmo; min-width: 0; margin-top: calc(var(--e7) * -1 + var(--e6)); }
  :global(.plano) { grid-area: plano; position: sticky; top: 84px; }
  .baralhos { grid-area: baralhos; min-width: 0; }

  h1 {
    margin: 0;
    font-size: var(--t6);
    font-weight: var(--peso-titulo);
    font-stretch: var(--largura-titulo);
    letter-spacing: -0.012em;
    line-height: 0.98;
    max-width: 14ch;
    text-wrap: balance;
  }
  .sub {
    margin: var(--e4) 0 var(--e7);
    color: var(--grafite);
    font-size: var(--t1);
    max-width: 46ch;
    text-wrap: pretty;
  }
  h2 {
    margin: 0 0 var(--e3);
    font-size: var(--t1);
    font-weight: 640;
    font-stretch: var(--largura-titulo);
  }
  .baralhos ul { list-style: none; margin: 0; padding: 0; border-top: 1px solid var(--linha); }
  .baralhos li { border-bottom: 1px solid var(--linha); }
  .baralhos li button {
    width: 100%;
    min-height: 46px;
    border: 0;
    background: none;
    display: flex;
    align-items: center;
    gap: var(--e3);
    padding: 0 var(--e3);
    text-align: left;
    cursor: pointer;
    transition: background var(--d-rapida);
  }
  .baralhos li button:hover { background: color-mix(in srgb, var(--superficie) 70%, transparent); }
  .nome { font-weight: 560; flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .baralhos li.atual .nome::after {
    content: "";
    display: inline-block;
    width: 6px;
    height: 6px;
    margin-left: 8px;
    border-radius: 50%;
    background: var(--marca);
    box-shadow: 0 0 0 1.5px var(--tinta);
    vertical-align: middle;
  }
  .quanto { display: flex; gap: var(--e4); font-weight: 600; font-stretch: var(--largura-titulo); }
  .quanto small { font-size: var(--t-1); font-weight: 500; font-stretch: 100%; color: var(--grafite); }
  .novo { color: var(--c-novo); }
  .aprendizado { color: var(--c-aprendizado); }
  .revisao { color: var(--c-revisao); }
  .nada { margin: 0 0 var(--e2); color: var(--grafite); }
  .todos {
    margin-top: var(--e3);
    border: 0;
    background: none;
    padding: 8px 0;
    color: var(--tinta);
    font-weight: 620;
    cursor: pointer;
    text-decoration: underline;
    text-decoration-color: var(--linha-forte);
    text-decoration-thickness: 1.5px;
    text-underline-offset: 4px;
    transition: text-decoration-color var(--d-rapida);
  }
  .todos:hover { text-decoration-color: var(--tinta); }

  .vistas {
    display: inline-flex;
    gap: 2px;
    padding: 2px;
    margin-bottom: var(--e4);
    border-radius: var(--r-controle);
    box-shadow: inset 0 0 0 1px var(--linha-forte);
  }
  .vistas button {
    border: 0;
    background: none;
    padding: 3px 12px;
    border-radius: 8px;
    font-size: var(--t-1);
    font-weight: 600;
    color: var(--grafite);
    cursor: pointer;
    transition: background var(--d-rapida), color var(--d-rapida);
  }
  .vistas button:hover:not(.ativa) { color: var(--tinta); }
  .vistas button.ativa { background: var(--tinta); color: var(--papel); }
  .sequencia {
    display: flex;
    flex-wrap: wrap;
    gap: var(--e2) var(--e5);
    align-items: center;
    margin-top: var(--e4);
    font-size: var(--t-1);
    color: var(--grafite);
  }
  .sequencia strong { color: var(--tinta); font-size: var(--t0); font-weight: 680; }
  .folgas { display: inline-flex; align-items: center; gap: 6px; }
  .folga { width: 8px; height: 8px; border-radius: 2px; box-shadow: inset 0 0 0 1.5px var(--nevoa); }
  .folga.guardada { background: var(--marca); box-shadow: inset 0 0 0 1.5px var(--tinta); }
  .saude {
    margin-top: var(--e5);
    padding: var(--e4);
    border-radius: var(--r-controle);
    background: var(--superficie);
    box-shadow: inset 3px 0 0 var(--nota-2), inset 0 0 0 1px var(--linha);
    color: var(--grafite);
    font-size: var(--t-1);
    max-width: 62ch;
  }
  .saude strong { display: block; color: var(--tinta); font-size: var(--t0); margin-bottom: 4px; }
  .vazia { max-width: 640px; margin: 0 auto; padding: var(--e8) var(--e5); display: grid; gap: var(--e4); justify-items: start; }
  .vazia .sub { margin: 0; }
  .vazia .primario {
    border: 0;
    border-radius: var(--r-controle);
    padding: 14px 20px;
    background: var(--marca);
    color: var(--marca-tinta);
    box-shadow: 0 3px 0 var(--marca-sombra);
    font-weight: 700;
    cursor: pointer;
  }
  .erro { max-width: 640px; margin: var(--e8) auto; padding: 0 var(--e5); }
  .erro h1 { font-size: var(--t3); }
  .erro p { color: var(--grafite); }
  .carregando { height: 60vh; }

  @media (max-width: 900px) {
    .hoje {
      grid-template-columns: 1fr;
      /* no celular a ação vem logo depois do estado; o histórico é contexto */
      grid-template-areas: "estado" "plano" "ritmo" "baralhos";
      grid-template-rows: none;
      padding: var(--e5) var(--e4) var(--e7);
      gap: var(--e5);
    }
    .ritmo { margin-top: var(--e3); }
    :global(.plano) { position: static; }
    h1 { font-size: clamp(1.75rem, 8vw, var(--t4)); line-height: 1.06; }
    .sub { font-size: var(--t0); margin-top: var(--e3); }
  }
</style>
