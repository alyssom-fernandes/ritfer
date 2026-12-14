<!-- Hoje: onde o usuário está no ritmo, o plano para retomar e os baralhos. -->
<script lang="ts">
  import { onMount } from "svelte";
  import LinhaDoRitmo from "../lib/LinhaDoRitmo.svelte";
  import Plano from "../lib/Plano.svelte";
  import { nucleo, type Baralho, type DiaHistorico, type Plano as TPlano, type Resumo } from "../lib/nucleo";

  let { onestudar }: { onestudar: (meta: number, baralho: string) => void } = $props();

  let resumo = $state<Resumo | null>(null);
  let dias = $state<DiaHistorico[]>([]);
  let baralhos = $state<Baralho[]>([]);
  let atual = $state<number | null>(null);
  let plano = $state<TPlano>({ modo: "prazo", dias: 14, minutos: 15 });
  let erro = $state("");
  let planoCarregado = false;
  let planoGravado = "";

  const numero = new Intl.NumberFormat("pt-BR");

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

  const baralhoAtual = $derived(baralhos.find((b) => b.id === atual) ?? baralhos[0]);
  const feitasHoje = $derived(dias.find((d) => d.dias_atras === 0)?.revisoes ?? 0);

  const titulo = $derived.by(() => {
    const d = resumo?.dias_sem_estudar;
    if (d === null || d === undefined) return "Nenhuma revisão registrada ainda.";
    if (d <= 0) return "Você já estudou hoje.";
    if (d === 1) return "Sua última sessão foi ontem.";
    return `Você parou há ${numero.format(d)} dias.`;
  });

  async function estudarBaralho(b: Baralho, meta?: number) {
    await nucleo.escolherBaralho(b.id);
    onestudar(meta ?? b.novos + b.aprendizado + b.revisao, b.nome);
  }

  function comecar(meta: number) {
    if (baralhoAtual) estudarBaralho(baralhoAtual, meta);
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
{:else if resumo}
  <div class="hoje">
    <section class="ritmo" aria-labelledby="titulo-ritmo">
      <h1 id="titulo-ritmo">{titulo}</h1>
      <p class="sub">
        {numero.format(resumo.vencidos)} {resumo.vencidos === 1 ? "revisão espera" : "revisões esperam"}
        em {numero.format(resumo.cartoes)} cartões.{#if (resumo.dias_sem_estudar ?? 0) >= 7}{" "}Dá para voltar sem atropelo.{/if}
      </p>
      <LinhaDoRitmo {dias} diasSemEstudar={resumo.dias_sem_estudar} />
    </section>

    <Plano {resumo} bind:plano {feitasHoje} baralho={baralhoAtual?.nome ?? ""} oncomecar={comecar} />

    <section class="baralhos" aria-labelledby="titulo-baralhos">
      <h2 id="titulo-baralhos">Baralhos</h2>
      <table>
        <thead>
          <tr>
            <th scope="col">Nome</th>
            <th scope="col" class="n">Novos</th>
            <th scope="col" class="n">Aprendendo</th>
            <th scope="col" class="n">Revisar</th>
            <th scope="col" class="n total">Cartões</th>
          </tr>
        </thead>
        <tbody>
          {#each baralhos as b (b.id)}
            <tr class:atual={b.id === atual}>
              <th scope="row">
                <button onclick={() => estudarBaralho(b)}>{b.nome}</button>
              </th>
              <td class="n novo" class:zero={!b.novos}>{numero.format(b.novos)}</td>
              <td class="n aprendizado" class:zero={!b.aprendizado}>{numero.format(b.aprendizado)}</td>
              <td class="n revisao" class:zero={!b.revisao}>{numero.format(b.revisao)}</td>
              <td class="n total">{numero.format(b.total)}</td>
            </tr>
          {/each}
        </tbody>
      </table>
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
    grid-template-areas: "ritmo plano" "baralhos plano";
    gap: var(--e7) var(--e7);
    align-items: start;
  }
  .ritmo { grid-area: ritmo; min-width: 0; }
  :global(.plano) { grid-area: plano; position: sticky; top: 84px; }
  .baralhos { grid-area: baralhos; min-width: 0; }

  h1 {
    margin: 0;
    font-size: var(--t5);
    font-weight: 660;
    font-stretch: 112%;
    letter-spacing: -0.028em;
    line-height: 1.04;
    max-width: 16ch;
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
    font-stretch: 108%;
  }
  table { width: 100%; border-collapse: collapse; }
  thead th {
    text-align: left;
    font-size: var(--t-1);
    font-weight: 540;
    color: var(--nevoa);
    padding: 0 var(--e3) var(--e2);
    border-bottom: 1px solid var(--linha);
  }
  tbody th, tbody td {
    padding: 0 var(--e3);
    height: 46px;
    border-bottom: 1px solid var(--linha);
  }
  tbody th { text-align: left; font-weight: 520; }
  tbody th button {
    border: 0;
    background: none;
    padding: 0;
    font-weight: 560;
    cursor: pointer;
    text-align: left;
    color: var(--tinta);
  }
  tbody tr { transition: background var(--d-rapida); }
  tbody tr:hover { background: color-mix(in srgb, var(--superficie) 70%, transparent); }
  tbody tr.atual th button::after {
    content: "";
    display: inline-block;
    width: 6px;
    height: 6px;
    margin-left: 8px;
    border-radius: 50%;
    background: var(--ritmo);
    vertical-align: middle;
  }
  .n { text-align: right; width: 1%; white-space: nowrap; font-weight: 600; font-stretch: 108%; }
  thead .n { font-weight: 540; font-stretch: 100%; }
  .novo { color: var(--c-novo); }
  .aprendizado { color: var(--c-aprendizado); }
  .revisao { color: var(--c-revisao); }
  .zero { color: var(--nevoa); font-weight: 450; }
  .total { color: var(--grafite); font-weight: 450; }

  .erro { max-width: 640px; margin: var(--e8) auto; padding: 0 var(--e5); }
  .erro h1 { font-size: var(--t3); }
  .erro p { color: var(--grafite); }
  .carregando { height: 60vh; }

  @media (max-width: 900px) {
    .hoje {
      grid-template-columns: 1fr;
      grid-template-areas: "ritmo" "plano" "baralhos";
      padding: var(--e6) var(--e4) var(--e7);
      gap: var(--e6);
    }
    :global(.plano) { position: static; }
    h1 { font-size: var(--t4); }
    .sub { margin-bottom: var(--e5); }
    .total { display: none; }
  }
</style>
