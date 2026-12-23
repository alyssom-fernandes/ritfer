<!--
  Sua semana: a revisão semanal curta, sem nota e sem culpa. Os números da semana do calendário
  (de segunda a hoje): dias com estudo, cartões revisados, minutos com os cartões, exercícios e
  acerto, o erro que mais voltou; uma sugestão de ajuste tirada desses números; e um campo para a
  pessoa anotar uma decisão para a próxima semana (fica neste aparelho, uma por semana).
  Copyright (C) 2026 Alyssom Fernandes
  Licença: GNU AGPL-3.0-or-later
-->
<script lang="ts">
  import { onMount } from "svelte";
  import { errosPendentes, eventosDeTodas, lerKv, gravarKv } from "./armazem";
  import { nucleo } from "../nucleo";

  const segunda = (() => { const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return d; })();
  const chaveSemana = `decisao:${segunda.toISOString().slice(0, 10)}`;
  const diasPassados = Math.floor((Date.now() - segunda.getTime()) / 86_400_000) + 1;

  let n = $state<{ dias: number; cartoes: number; minutos: number; exercicios: number; certos: number; erro: string | null } | null>(null);
  let decisao = $state("");
  let anterior = $state("");
  let salvo = $state(false);

  onMount(async () => {
    const [h, evs, erros] = await Promise.all([
      nucleo.historico(diasPassados).catch(() => null), eventosDeTodas({ desde: segunda.getTime() }), errosPendentes().catch(() => []),
    ]);
    const chave = (ms: number) => new Date(ms).toDateString();
    const dias = new Set(evs.map((e) => chave(e.em)));
    let cartoes = 0, ms = 0;
    for (const d of h?.dias ?? []) {
      if (d.dias_atras >= diasPassados || d.revisoes <= 0) continue;
      cartoes += d.revisoes; ms += d.ms;
      dias.add(chave(Date.now() - d.dias_atras * 86_400_000));
    }
    const top = [...erros].sort((a, b) => b.vezes - a.vezes)[0];
    n = { dias: dias.size, cartoes, minutos: Math.round(ms / 60000), exercicios: evs.length, certos: evs.filter((e) => e.ok).length, erro: top ? top.rotulo : null };
    decisao = await lerKv(chaveSemana, "");
    const antes = new Date(segunda.getTime() - 7 * 86_400_000).toISOString().slice(0, 10);
    anterior = await lerKv(`decisao:${antes}`, "");
  });

  const sugestao = $derived.by(() => {
    if (!n) return "";
    if (n.dias === 0) return "Semana sem estudo até aqui: um dia curto com a meta mínima já recomeça o ritmo.";
    if (n.exercicios === 0) return "Só cartões nesta semana: uma prática curta de ouvir ou falar equilibra a semana.";
    if (n.exercicios >= 5 && n.certos / n.exercicios < 0.6) return `Acerto de ${Math.round((n.certos / n.exercicios) * 100)} % nos exercícios: vale baixar o nível ou repetir o que errou antes de avançar.`;
    if (n.cartoes === 0) return "Só prática nesta semana: as revisões dos cartões acumulam; alguns minutos por dia seguram a fila.";
    return "Semana equilibrada. Mantenha o ritmo; se sobrar tempo, uma leitura a mais rende mais que cartões novos.";
  });

  async function guardar() {
    await gravarKv(chaveSemana, decisao.trim());
    salvo = true;
    setTimeout(() => (salvo = false), 2500);
  }
</script>

<section class="bloco semana" aria-labelledby="t-semana">
  <h2 id="t-semana">Sua semana</h2>
  {#if n}
    <ul class="numeros">
      <li><strong>{n.dias}</strong> de {diasPassados} {diasPassados === 1 ? "dia" : "dias"} com estudo</li>
      <li><strong>{n.cartoes.toLocaleString("pt-BR")}</strong> cartões{#if n.minutos} em {n.minutos} min{/if}</li>
      <li><strong>{n.exercicios}</strong> itens de prática{#if n.exercicios}, {Math.round((n.certos / n.exercicios) * 100)} % certos{/if}</li>
      {#if n.erro}<li>Erro que mais volta: <strong>{n.erro}</strong></li>{/if}
    </ul>
    <p class="sugestao">{sugestao}</p>
    {#if anterior}<p class="anterior">Sua decisão da semana passada: “{anterior}”</p>{/if}
    <label class="decidir">Uma decisão para a próxima semana
      <span class="linha"><input bind:value={decisao} maxlength="140" placeholder="Ex.: ouvir 10 minutos no ônibus, menos cartões novos" />
        <button class="botao" onclick={guardar} disabled={!decisao.trim()}>Guardar</button></span>
    </label>
    {#if salvo}<p class="ok" role="status">Guardada. Ela aparece aqui na semana que vem.</p>{/if}
  {:else}
    <p class="nota" aria-busy="true">Somando a semana…</p>
  {/if}
</section>

<style>
  .semana { display: grid; gap: var(--e2); }
  .semana h2 { margin: 0; }
  .numeros { list-style: none; margin: 0; padding: 0; display: flex; flex-wrap: wrap; gap: var(--e2) var(--e4); }
  .numeros strong { font-size: var(--t1); }
  .sugestao { margin: 0; color: var(--ritmo); font-weight: 600; }
  .anterior, .nota { margin: 0; color: var(--grafite); font-size: var(--t-1); }
  .decidir { display: grid; gap: var(--e1); color: var(--grafite); font-size: var(--t-1); }
  .linha { display: flex; gap: var(--e2); flex-wrap: wrap; }
  .linha input { flex: 1 1 240px; font: inherit; font-size: var(--t0); padding: 8px 10px; border-radius: var(--r-controle); border: 1px solid var(--linha-forte); background: var(--papel); color: var(--tinta); }
  .ok { margin: 0; color: var(--certo-texto); font-size: var(--t-1); }
</style>
