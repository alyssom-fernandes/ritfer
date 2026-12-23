<!-- A matéria onde o cartão nasce: escolher uma da lista (os assuntos aparecem dentro da matéria deles) ou escrever um nome
     novo. Usado no Novo cartão e no Cartão com imagem; a última usada fica lembrada neste aparelho.
     Setas e Enter escolhem; Esc fecha só a lista. -->
<script lang="ts" module>
  const CHAVE = "ritfer:ultimo-baralho";
  export function ultimoBaralho(): string { try { return localStorage.getItem(CHAVE) ?? ""; } catch { return ""; } }
  export function lembrarBaralho(nome: string): void { try { localStorage.setItem(CHAVE, nome); } catch { /* vale só agora */ } }
  /** "Anatomia::Coração" como se fala: "Coração, em Anatomia" */
  export function porExtenso(nome: string): string { const p = nome.split("::"); return p.length > 1 ? `${p.at(-1)}, em ${p.slice(0, -1).join(", ")}` : nome; }
</script>

<script lang="ts">
  import Icone from "./Icone.svelte";
  let { valor = $bindable(), nomes, rotulo = "Matéria" }: { valor: string; nomes: string[]; rotulo?: string } = $props();
  const id = $props.id();
  let aberta = $state(false), em = $state(-1);
  /** o que se digitou depois de abrir; vazio, a lista vem inteira (com o nome já escrito, só ele apareceria) */
  let filtro = $state("");
  let campo = $state<HTMLInputElement>(), caixa = $state<HTMLElement>();
  const chato = (t: string) => t.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").replace(/::/g, " ");
  const vistos = $derived(filtro.trim() ? nomes.filter((n) => chato(filtro).split(/\s+/).every((p) => chato(n).includes(p))) : nomes);
  const novo = $derived(!!valor.trim() && !nomes.some((n) => n.toLowerCase() === valor.trim().toLowerCase()));
  function abrir() { if (aberta) return; aberta = true; filtro = ""; em = nomes.indexOf(valor); requestAnimationFrame(() => caixa?.querySelector("[aria-selected=true]")?.scrollIntoView({ block: "nearest" })); }
  /** A lista por cima de tudo, para a janela que rola não a cortar: abaixo do campo ou, sem lugar, acima. Num aparelho sem
   *  popover, fica presa ao campo. */
  function porCima(ul: HTMLElement) {
    if (!ul.showPopover || !campo) return;
    ul.popover = "manual"; ul.showPopover();
    const por = () => {
      const r = campo!.getBoundingClientRect(), abaixo = innerHeight - r.bottom - 14, acima = r.top - 14, sobe = abaixo < 220 && acima > abaixo;
      Object.assign(ul.style, { position: "fixed", inset: "auto", left: `${r.left}px`, width: `${r.width}px`, maxHeight: `${Math.min(320, sobe ? acima : abaixo)}px`, [sobe ? "bottom" : "top"]: `${sobe ? innerHeight - r.top + 6 : r.bottom + 6}px` });
    };
    por();
    addEventListener("scroll", por, true); addEventListener("resize", por);
    return { destroy: () => { removeEventListener("scroll", por, true); removeEventListener("resize", por); } };
  }
  function escolher(n: string) { valor = n; aberta = false; filtro = ""; campo?.focus(); }
  function tecla(e: KeyboardEvent) {
    if (e.ctrlKey || e.metaKey) return;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (!aberta) return abrir();
      if (!vistos.length) return;
      em = (em + (e.key === "ArrowDown" ? 1 : vistos.length - 1) + (em < 0 && e.key === "ArrowUp" ? 1 : 0)) % vistos.length;
      requestAnimationFrame(() => caixa?.querySelector(".em")?.scrollIntoView({ block: "nearest" }));
    } else if (e.key === "Enter" && aberta) { e.preventDefault(); if (vistos[em]) escolher(vistos[em]); else aberta = false; }
    else if (e.key === "Escape" && aberta) { e.preventDefault(); e.stopPropagation(); aberta = false; }
  }
</script>

<div class="v-campo materia" onfocusout={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) aberta = false; }}>
  <label for="m-{id}">{rotulo}</label>
  <div class="combo">
    <!-- o `list` sem lista: só marca o campo; quem abre as opções é a caixa abaixo -->
    <input id="m-{id}" bind:this={campo} bind:value={valor} list="sem-{id}" role="combobox" aria-expanded={aberta} aria-controls="l-{id}" aria-autocomplete="list" aria-activedescendant={aberta && em >= 0 ? `o-${id}-${em}` : undefined}
      autocomplete="off" spellcheck="false" onfocus={(e) => e.currentTarget.select()} onclick={abrir} oninput={(e) => { aberta = true; filtro = e.currentTarget.value; em = filtro.trim() && vistos.length ? 0 : -1; }} onkeydown={tecla} />
    <span class="seta" class:aberta aria-hidden="true"></span>
    {#if aberta && (vistos.length || novo)}
      <ul bind:this={caixa} use:porCima id="l-{id}" role="listbox" aria-label={rotulo}>
        {#each vistos as n, i (n)}
          {@const p = n.split("::")}
          <!-- svelte-ignore a11y_click_events_have_key_events -->
          <li id="o-{id}-{i}" role="option" aria-selected={n === valor} class:em={i === em} style:--nivel={filtro ? 0 : p.length - 1} onpointerdown={(e) => e.preventDefault()} onclick={() => escolher(n)} title={porExtenso(n)}>
            <span>{p.at(-1)}{#if filtro && p.length > 1}<em>{p.slice(0, -1).join(", ")}</em>{/if}</span>{#if n === valor}<Icone nome="certo" tamanho={18} />{/if}</li>
        {/each}
        {#if novo}<li class="nova" role="presentation">Matéria nova: {porExtenso(valor.trim())}</li>{/if}
      </ul>
    {/if}
  </div>
  {#if novo && !aberta}<small class="v-apoio">Matéria nova{valor.includes("::") ? `: ${porExtenso(valor.trim())}` : ""}.</small>{/if}
</div>

<style>
  label { display: block; margin-bottom: 7px; font-size: 0.9375rem; font-weight: 640; }
  .combo { position: relative; }
  .combo input { padding-right: 40px; text-overflow: ellipsis; }
  .combo input::-webkit-calendar-picker-indicator { display: none !important; }
  .seta { position: absolute; right: 17px; top: 50%; width: 9px; height: 9px; border: solid var(--grafite); border-width: 0 2px 2px 0; transform: translateY(-70%) rotate(45deg); pointer-events: none; transition: transform 140ms; }
  .seta.aberta { transform: translateY(-25%) rotate(-135deg); }
  ul { position: absolute; z-index: 20; top: calc(100% + 6px); left: 0; right: 0; max-height: min(320px, 40dvh); margin: 0; padding: 6px; overflow: auto; overscroll-behavior: contain; list-style: none; border: 0; border-radius: 13px; background: var(--superficie); color: var(--tinta); box-shadow: 0 0 0 1px var(--linha-forte), 0 12px 32px rgb(0 0 0 / 0.28); }
  li { min-height: 44px; padding: 7px 10px 7px calc(10px + var(--nivel, 0) * 18px); display: flex; align-items: center; gap: 10px; border-radius: 8px; font-size: 1rem; font-weight: 600; line-height: 1.25; cursor: pointer; }
  li span { flex: 1; min-width: 0; overflow-wrap: anywhere; }
  li em { display: block; font-style: normal; font-size: 0.875rem; font-weight: 500; color: var(--grafite); }
  li.em, li:not(.nova):hover { background: var(--superficie-2); }
  .nova { color: var(--grafite); font-size: 0.9375rem; cursor: default; }
  @media (hover: hover) and (pointer: fine) { li { min-height: 38px; } }
</style>
