<!--
  A lateral do computador: buscar e criar à mão em qualquer tela; o Hoje e o Progresso; as matérias, com o que
  cada uma tem para hoje; no pé, Ajuda e Ajustes.
  Copyright (C) 2026 Alyssom Fernandes
  Licença: GNU AGPL-3.0-or-later
-->
<script lang="ts">
  import Marca from "./Marca.svelte";
  import Icone from "./Icone.svelte";
  import { materias } from "./materias.svelte";
  import type { Materia } from "./materias";
  import type { Alvo } from "./nucleo";
  import { assuntosDe, CARTOES, recorte } from "./recorte.svelte";
  let { area, materia, inerte = false, onir, onmateria, onassunto, onsoltar, onnovamateria, onbuscar, onnovo }: {
    /** a área acesa e, dentro de Matérias, qual delas está aberta */
    area: string | null;
    materia: string | null;
    inerte?: boolean;
    onir: (a: "inicio" | "baralhos" | "relatorios" | "dados" | "ajuda") => void;
    onmateria: (m: Materia) => void;
    onassunto: (m: Materia, id: number) => void;
    /** cartões arrastados da tabela e soltos num assunto ou numa matéria */
    onsoltar: (alvo: Alvo, baralho: number, nome: string) => void;
    onnovamateria: () => void;
    onbuscar: () => void;
    onnovo: () => void;
  } = $props();
  const total = $derived(materias.lista.reduce((s, m) => s + m.n, 0));
  const numero = (n: number) => n.toLocaleString("pt-BR");
  const curto = (n: string) => n.split("::").at(-1) ?? n;
  /** onde o cartão arrastado está passando */
  let sobre = $state<number | null>(null);
  const recebe = (id: number | undefined, nome: string) => id === undefined ? {} : {
    ondragover: (e: DragEvent) => { if (!e.dataTransfer?.types.includes(CARTOES)) return; e.preventDefault(); e.dataTransfer.dropEffect = "move"; sobre = id; },
    ondragleave: () => { if (sobre === id) sobre = null; },
    ondrop: (e: DragEvent) => { const t = e.dataTransfer?.getData(CARTOES); sobre = null; if (t) { e.preventDefault(); onsoltar(JSON.parse(t) as Alvo, id, nome); } },
  };
</script>

<nav class="coluna" aria-label="Áreas" inert={inerte}>
  <button class="marca" onclick={() => onir("inicio")} aria-label="Ritfer, ir para Hoje"><Marca altura={27} /></button>
  <div class="grupo">
    <button class="item" data-acao="buscar" onclick={onbuscar}><Icone nome="buscar" tamanho={18} /><span>Buscar</span><kbd>/</kbd></button>
    <button class="item" data-acao="novo" onclick={onnovo}><Icone nome="mais" tamanho={18} /><span>Criar</span><kbd>N</kbd></button>
  </div>
  <div class="grupo">
    <button class="item" data-tela="inicio" aria-current={area === "inicio" ? "page" : undefined} onclick={() => onir("inicio")}><span>Hoje</span>{#if total}<em>{numero(total)}<i class="so-leitor"> para hoje</i></em>{/if}</button>
    <button class="item" data-tela="relatorios" aria-current={area === "relatorios" ? "page" : undefined} onclick={() => onir("relatorios")}><span>Progresso</span></button>
  </div>
  <div class="grupo">
    <button class="item titulo" data-tela="baralhos" aria-current={area === "baralhos" && !materia ? "page" : undefined} onclick={() => onir("baralhos")}><span>Matérias</span></button>
    {#each materias.lista as m (m.id)}
      <button class="item" data-materia={m.id} data-tela={m.lingua ? "ler" : undefined} aria-current={materia === m.id ? "page" : undefined} class:junto={materia === m.id && recorte.assunto !== null}
        class:solta={m.partes.length === 1 && sobre === m.partes[0].id} {...recebe(m.partes.length === 1 ? m.partes[0].id : undefined, m.nome)} onclick={() => { recorte.escolher(null); if (materia !== m.id) onmateria(m); }}>
        <span>{m.nome}</span>{#if m.n}<em>{numero(m.n)}<i class="so-leitor"> para hoje</i></em>{/if}</button>
      {#if materia === m.id}
        {#each assuntosDe(m) as { b, nivel } (b.id)}
          {@const n = b.novos + b.aprendizado + b.revisao}
          <button class="item assunto" style:--nivel={nivel} data-assunto={b.id} aria-current={recorte.assunto === b.id ? "true" : undefined} class:solta={sobre === b.id} {...recebe(b.id, curto(b.nome))}
            onclick={() => onassunto(m, b.id)} oncontextmenu={(e) => { e.preventDefault(); const r = e.currentTarget.getBoundingClientRect(); onassunto(m, b.id); recorte.pedirMenu({ id: b.id, x: e.clientX || r.left + 24, y: e.clientY || r.bottom }); }}>
            <span>{curto(b.nome)}</span>{#if n}<em>{numero(n)}<i class="so-leitor"> para hoje</i></em>{/if}</button>
        {/each}
      {/if}
    {/each}
    <button class="item leve" onclick={onnovamateria}><span>Nova matéria</span></button>
  </div>
  <div class="grupo fundo">
    <button class="item" data-tela="ajuda" aria-current={area === "ajuda" ? "page" : undefined} onclick={() => onir("ajuda")}><Icone nome="ajuda" tamanho={18} /><span>Ajuda</span></button>
    <button class="item" data-tela="dados" aria-current={area === "dados" ? "page" : undefined} onclick={() => onir("dados")}><Icone nome="ajustes" tamanho={18} /><span>Ajustes</span></button>
  </div>
</nav>

<style>
  .coluna { display: none; }
  @media (min-width: 68.75em) {
    .coluna { position: fixed; inset: 0 auto 0 0; z-index: 6; width: 236px; display: flex; flex-direction: column; gap: 20px; padding: 24px 12px 14px; overflow: auto; border-right: 1px solid var(--linha); }
    .marca { flex: none; align-self: flex-start; display: inline-flex; align-items: center; min-height: 32px; padding: 0 12px; border: 0; background: none; color: var(--tinta); cursor: pointer; }
    .grupo { display: grid; grid-template-columns: minmax(0, 1fr); gap: 1px; }
    .item { width: 100%; min-height: 36px; display: flex; align-items: center; gap: 10px; padding: 0 12px; border: 0; border-radius: 8px; background: none; color: var(--grafite); font-size: 0.9375rem; font-weight: 560; text-align: left; cursor: pointer; transition: background 140ms, color 140ms; }
    .item > span { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    /* o nome que a pessoa deu se lê inteiro: até duas linhas, em vez de "Direito Constitucion…" */
    .item:is([data-materia], .assunto) > span { display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; line-clamp: 2; padding-block: 6px; white-space: normal; overflow-wrap: break-word; line-height: 1.25; }
    .item em { margin-left: auto; font-style: normal; font-weight: 500; font-variant-numeric: tabular-nums; }
    .item kbd { margin-left: auto; opacity: 0; transition: opacity 140ms; }
    .item:hover kbd, .item:focus-visible kbd { opacity: 1; }
    .item:hover { color: var(--tinta); background: var(--ritmo-suave); }
    .item:active { background: var(--superficie-2); }
    .item[aria-current] { background: var(--superficie-2); color: var(--tinta); font-weight: 660; }
    .titulo { color: var(--tinta); font-weight: 680; }
    /* os assuntos da matéria aberta: um passo para dentro. Com um deles escolhido, a matéria fica só acesa */
    .assunto { min-height: 32px; padding-left: calc(24px + var(--nivel) * 14px); font-size: 0.90625rem; font-weight: 520; }
    .item.junto { background: none; }
    .item.solta { background: var(--marca); color: var(--marca-tinta); }
    .fundo { margin-top: auto; }
    @media (max-height: 37.5em) { .coluna { gap: 12px; padding-block: 14px 8px; } .item { min-height: 32px; } }
    /* tela de toque grande: o dedo pede mais altura */
    @media (pointer: coarse) { .item { min-height: 44px; } }
  }
</style>
