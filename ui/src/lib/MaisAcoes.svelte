<!--
  Mais ações para os cartões escolhidos, numa folha só: mudar a data, pôr bandeira, voltar a ser novo e trocar um texto
  (o "Localizar e substituir" do Anki). Cada uma é um passo do desfazer. Abre pela lista de Matérias, pelo botão direito
  ou pelas teclas do navegador do Anki.
  Copyright (C) 2026 Alyssom Fernandes
  Licença: GNU AGPL-3.0-or-later
-->
<script lang="ts" module>
  export type EtapaMais = "" | "data" | "bandeira" | "novo" | "trocar" | "tipo";
  /** as sete do Anki, na ordem dele */
  export const BANDEIRAS = ["Nenhuma", "Vermelha", "Laranja", "Verde", "Azul", "Rosa", "Turquesa", "Roxa"];
  /** as cores das bandeiras: claro e escuro */
  export const CORES_BANDEIRA = ["", "#d92d3a", "#d9730d", "#2e8b57", "#2f6fdb", "#d2559b", "#0f9aa8", "#8250c4"];
</script>

<script lang="ts">
  import Folha from "./Folha.svelte";
  import Icone from "./Icone.svelte";
  import { nucleo, type Alvo, type TipoResumo, type TrocaTipo } from "./nucleo";
  import type { Snippet } from "svelte";

  let { quantos, exemplo, etapa: primeira = "", onagir, onfechar, antes, depois }: {
    quantos: number;
    /** um dos cartões ou notas escolhidos: diz os campos que existem */
    exemplo: { card_id?: number; note_id?: number };
    etapa?: EtapaMais;
    /** faz a ação nos escolhidos e devolve o que dizer no aviso */
    onagir: (acao: (cartoes: number[], alvo: Alvo) => Promise<string>) => void;
    onfechar: () => void;
    /** no celular, as que não couberam na barra: no alto e no fim da lista */
    antes?: Snippet;
    depois?: Snippet;
  } = $props();

  // svelte-ignore state_referenced_locally
  let etapa = $state<EtapaMais>(primeira);
  const n = new Intl.NumberFormat("pt-BR");
  const conta = (q: number, um: string, varios: string) => `${n.format(q)} ${q === 1 ? um : varios}`;
  const TITULOS: Record<EtapaMais, string> = { "": "", data: "Mudar a data", bandeira: "Bandeira", novo: "Voltar a ser novo", trocar: "Trocar um texto", tipo: "Mudar o tipo" };
  const titulo = $derived(TITULOS[etapa] || conta(quantos, "cartão escolhido", "cartões escolhidos"));
  function fazer(acao: (cartoes: number[], alvo: Alvo) => Promise<string>) { onagir(acao); onfechar(); }

  // ---- a data: "3", "1-7" (sorteado no intervalo), com ou sem mudar o intervalo do cartão
  const PRAZOS: [string, string][] = [["0", "Hoje"], ["1", "Amanhã"], ["3", "Em 3 dias"], ["7", "Em 7 dias"], ["15", "Em 15 dias"], ["30", "Em 30 dias"]];
  let dias = $state("1");
  let mudaIntervalo = $state(false);
  const prazo = $derived(dias.replace(/\s/g, "").replace(/a|até|–/g, "-"));
  const prazoValido = $derived(/^\d{1,4}(-\d{1,4})?$/.test(prazo));
  const mudarData = () => fazer(async (c) => {
    const r = await nucleo.lote(c, "vencimento", { dias: prazo + (mudaIntervalo ? "!" : "") });
    const [de, ate] = prazo.split("-").map(Number);
    return `${conta(r.cartoes, "cartão volta", "cartões voltam")} ${ate ? `entre ${de} e ${ate} dias` : de === 0 ? "hoje" : de === 1 ? "amanhã" : `em ${de} dias`}.`;
  });

  // ---- voltar a ser novo
  let contagens = $state(false), lugar = $state(true);
  const zerar = () => fazer(async (c) => `${conta((await nucleo.lote(c, "zerar", { posicao: lugar, contagens })).cartoes, "cartão voltou a ser novo", "cartões voltaram a ser novos")}.`);

  const adiar = () => fazer(async (c) => `${conta((await nucleo.lote(c, "enterrar")).cartoes, "cartão adiado", "cartões adiados")} para amanhã.`);
  const porBandeira = (b: number) => fazer(async (c) => {
    const r = await nucleo.lote(c, "bandeira", { bandeira: b });
    return b ? `Bandeira ${BANDEIRAS[b].toLowerCase()} em ${conta(r.cartoes, "cartão", "cartões")}.` : `Bandeira tirada de ${conta(r.cartoes, "cartão", "cartões")}.`;
  });

  // ---- localizar e substituir
  let procurar = $state(""), trocar = $state(""), campo = $state(""), maiusculas = $state(false), regex = $state(false);
  let campos = $state.raw<string[]>([]);
  $effect(() => { if (etapa === "trocar" && !campos.length) void nucleo.notaLer(exemplo).then((x) => (campos = x.campos.map((c) => c.nome)), () => {}); });
  const substituir = () => fazer(async (_, alvo) => {
    const r = await nucleo.substituir({ alvo, procurar, trocar, campo, maiusculas, regex });
    return r.notas ? `Texto trocado em ${conta(r.notas, "nota", "notas")}.` : "Nada mudou: o texto não foi achado.";
  });

  // ---- mudar o tipo: o Anki sugere o que vai em cada campo, e aqui se vê o que ficaria de fora
  let tipos = $state.raw<TipoResumo[]>([]), para = $state(0), troca = $state.raw<TrocaTipo | null>(null);
  let doCampo = $state<number[]>([]), doModelo = $state<number[]>([]), sincroniza = $state(false), semTroca = $state("");
  const deQuem = () => (exemplo.note_id ? { note_ids: [exemplo.note_id] } : { card_ids: [exemplo.card_id!] });
  $effect(() => {
    if (etapa !== "tipo" || tipos.length) return;
    void Promise.all([nucleo.tiposLer(), nucleo.notaLer(exemplo), nucleo.estado()]).then(([l, x, e]) => {
      sincroniza = !!e.servidor; tipos = l.filter((y) => y.id !== x.tipo_id && !y.oclusao); para = (tipos.find((y) => y.nome.startsWith(x.tipo)) ?? tipos[0])?.id ?? 0;
      if (!tipos.length) semTroca = "Não há outro tipo. Crie um em Ajustes, em Tipos de cartão.";
    }, (e) => (semTroca = String(e instanceof Error ? e.message : e)));
  });
  $effect(() => {
    if (!para) return;
    const vai = para;
    void nucleo.tipoTrocaLer(deQuem(), vai).then((r) => { if (vai === para) { troca = r; doCampo = [...r.campos]; doModelo = [...r.modelos]; } }, (e) => (semTroca = String(e instanceof Error ? e.message : e)));
  });
  const juntar = (l: string[]) => (l.length < 2 ? l.join("") : `${l.slice(0, -1).join(", ")} e ${l.at(-1)}`);
  const camposFora = $derived(troca ? troca.de.campos.filter((_, k) => !doCampo.includes(k)) : []);
  const modelosFora = $derived(troca && doModelo.length ? troca.de.modelos.filter((_, k) => !doModelo.includes(k)) : []);
  const mudarTipo = () => fazer(async (c) => {
    const r = await nucleo.tipoTrocar({ card_ids: c }, para, { campos: $state.snapshot(doCampo), modelos: $state.snapshot(doModelo) });
    return `${conta(r.notas, "nota mudou", "notas mudaram")} para o tipo ${troca!.para.nome}.`;
  });
</script>

<Folha {titulo} {onfechar} onvoltar={etapa && !primeira ? () => (etapa = "") : undefined}>
  {#if etapa === "data"}
    <form id="form-mais" onsubmit={(e) => { e.preventDefault(); if (prazoValido) mudarData(); }}>
      <div class="v-fichas prazos" role="group" aria-label="Quando volta">
        {#each PRAZOS as [d, nome], i (d)}<button type="button" aria-pressed={prazo === d} data-foco={i === 1 ? "" : undefined} onclick={() => (dias = d)}>{nome}</button>{/each}
      </div>
      <label class="v-campo"><span>Ou em quantos dias</span>
        <input bind:value={dias} inputmode="text" autocomplete="off" spellcheck="false" aria-invalid={!prazoValido} />
        <small class="v-apoio">Um número, ou “1-7” para espalhar.</small>
      </label>
      <label class="marca"><input type="checkbox" bind:checked={mudaIntervalo} /><span>Mudar também o intervalo<em>O próximo cálculo parte daí</em></span></label>
    </form>
  {:else if etapa === "bandeira"}
    <div class="bandeiras" role="group" aria-label="Cor da bandeira">
      {#each BANDEIRAS as b, i (b)}<button onclick={() => porBandeira(i)} data-foco={i === 1 ? "" : undefined}><i style:background={CORES_BANDEIRA[i] || undefined}></i>{b}</button>{/each}
    </div>
  {:else if etapa === "novo"}
    <p class="v-apoio">{quantos === 1 ? "O cartão volta" : "Os cartões voltam"} para a fila dos novos. O histórico continua guardado.</p>
    <label class="marca"><input type="checkbox" bind:checked={lugar} /><span>No lugar de antes na fila</span></label>
    <label class="marca"><input type="checkbox" bind:checked={contagens} /><span>Zerar a conta de revisões e erros</span></label>
  {:else if etapa === "trocar"}
    <form id="form-mais" onsubmit={(e) => { e.preventDefault(); if (procurar) substituir(); }}>
      <!-- svelte-ignore a11y_autofocus -->
      <label class="v-campo"><span>Procurar</span><input bind:value={procurar} autocomplete="off" autocapitalize="off" spellcheck="false" autofocus /></label>
      <label class="v-campo"><span>Trocar por</span><input bind:value={trocar} autocomplete="off" autocapitalize="off" spellcheck="false" /></label>
      <label class="v-campo"><span>Onde</span><select bind:value={campo}><option value="">Em todos os campos</option>{#each campos as c (c)}<option value={c}>{c}</option>{/each}</select></label>
      <label class="marca"><input type="checkbox" bind:checked={maiusculas} /><span>Diferenciar maiúsculas</span></label>
      <label class="marca"><input type="checkbox" bind:checked={regex} /><span>Expressão regular</span></label>
    </form>
  {:else if etapa === "tipo"}
    {#if semTroca}<p class="v-erro" role="alert">{semTroca}</p>
    {:else if troca}
      <label class="v-campo"><span>Tipo novo</span><select bind:value={para} data-foco>{#each tipos as x (x.id)}<option value={x.id}>{x.nome}</option>{/each}</select></label>
      <fieldset class="mapa">
        <legend>O que vai em cada campo</legend>
        {#each troca.para.campos as nome, i (nome)}
          <label class="v-campo par"><span>{nome}</span><select bind:value={doCampo[i]}><option value={-1}>Fica vazio</option>{#each troca.de.campos as c, k (c)}<option value={k}>{c}</option>{/each}</select></label>
        {/each}
      </fieldset>
      {#if doModelo.length && (troca.de.modelos.length > 1 || troca.para.modelos.length > 1)}
        <fieldset class="mapa">
          <legend>De onde vem cada cartão</legend>
          {#each troca.para.modelos as nome, i (nome)}
            <label class="v-campo par"><span>{nome}</span><select bind:value={doModelo[i]}><option value={-1}>Cartão novo</option>{#each troca.de.modelos as c, k (c)}<option value={k}>{c}</option>{/each}</select></label>
          {/each}
        </fieldset>
      {/if}
      {#if camposFora.length}<p class="v-apoio">O que está em {juntar(camposFora)} fica de fora e some.</p>{/if}
      {#if modelosFora.length}<p class="v-apoio">Os cartões de {juntar(modelosFora)} são excluídos.</p>{/if}
      {#if sincroniza}<p class="v-apoio">Na próxima sincronização, você escolhe qual lado vale: este aparelho ou o AnkiWeb.</p>{/if}
    {:else}<p class="v-apoio" aria-busy="true">Vendo os tipos…</p>{/if}
  {:else}
    <ul class="v-linhas mais">
      {@render antes?.()}
      <li><button onclick={() => (etapa = "data")}><Icone nome="hoje" tamanho={22} /><span>Mudar a data<em>Escolher quando volta</em></span></button></li>
      <li><button onclick={adiar}><Icone nome="amanha" tamanho={22} /><span>Adiar para amanhã</span></button></li>
      <li><button onclick={() => (etapa = "bandeira")}><Icone nome="bandeira" tamanho={22} /><span>Bandeira</span></button></li>
      <li><button onclick={() => (etapa = "trocar")}><Icone nome="trocar" tamanho={22} /><span>Trocar um texto<em>Localizar e substituir</em></span></button></li>
      <li><button onclick={() => (etapa = "tipo")}><Icone nome="lista" tamanho={22} /><span>Mudar o tipo<em>Outros campos e aparência</em></span></button></li>
      <li><button onclick={() => (etapa = "novo")}><Icone nome="historico" tamanho={22} /><span>Voltar a ser novo<em>Esquece o agendamento</em></span></button></li>
      {@render depois?.()}
    </ul>
  {/if}
  {#snippet rodape()}
    {#if etapa === "data"}<button class="v-grande" type="submit" form="form-mais" disabled={!prazoValido}>Mudar a data</button>
    {:else if etapa === "novo"}<button class="v-grande" onclick={zerar} data-foco>Voltar a ser novo</button>
    {:else if etapa === "tipo" && troca && !semTroca}<button class="v-grande" onclick={mudarTipo} disabled={doCampo.every((x) => x < 0)}>Mudar o tipo</button>
    {:else if etapa === "trocar"}<button class="v-grande" type="submit" form="form-mais" disabled={!procurar}>Trocar</button>{/if}
  {/snippet}
</Folha>

<style>
  .prazos { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); }
  .mais > :global(li:last-child > button) { border-bottom: 0; }
  .marca { display: flex; align-items: center; gap: 12px; min-height: 48px; font-size: 1rem; font-weight: 560; cursor: pointer; }
  .marca input { flex: none; width: 21px; height: 21px; accent-color: var(--marca); }
  .marca em { display: block; font-style: normal; font-size: 0.875rem; font-weight: 500; color: var(--grafite); }
  .mapa { margin: 0 0 18px; padding: 0; border: 0; min-width: 0; }
  .mapa legend { margin-bottom: 10px; padding: 0; font-size: 0.9375rem; font-weight: 640; }
  .mapa .par { display: grid; grid-template-columns: minmax(0, 0.7fr) minmax(0, 1fr); align-items: center; gap: 12px; margin: 0 0 8px; }
  .mapa .par > span { margin: 0; font-weight: 560; overflow-wrap: anywhere; }
  .bandeiras { display: grid; grid-template-columns: repeat(auto-fill, minmax(132px, 1fr)); gap: 8px; }
  .bandeiras button { display: flex; align-items: center; gap: 11px; min-height: 52px; padding: 0 14px; border: 0; border-radius: 13px; background: var(--superficie-2); color: var(--tinta); font: inherit; font-size: 1rem; font-weight: 620; cursor: pointer; }
  .bandeiras i { flex: none; width: 18px; height: 18px; border-radius: 5px; border: 1.5px solid var(--campo); }
  .bandeiras i[style] { border-color: transparent; }
</style>
