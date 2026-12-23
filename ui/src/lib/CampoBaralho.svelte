<!-- O baralho onde o cartão nasce: escolher um da lista ou escrever um nome novo. Usado no Novo
     cartão e no Cartão com imagem; o último usado fica lembrado neste aparelho. -->
<script lang="ts" module>
  const CHAVE = "ritfer:ultimo-baralho";
  export function ultimoBaralho(): string { try { return localStorage.getItem(CHAVE) ?? ""; } catch { return ""; } }
  export function lembrarBaralho(nome: string): void { try { localStorage.setItem(CHAVE, nome); } catch { /* vale só agora */ } }
  /** "Anatomia::Coração" como se fala: "Coração, em Anatomia" */
  export function porExtenso(nome: string): string { const p = nome.split("::"); return p.length > 1 ? `${p.at(-1)}, em ${p.slice(0, -1).join(", ")}` : nome; }
</script>

<script lang="ts">
  let { valor = $bindable(), nomes }: { valor: string; nomes: string[] } = $props();
  const id = $props.id();
  const novo = $derived(!!valor.trim() && !nomes.some((n) => n.toLowerCase() === valor.trim().toLowerCase()));
</script>

<label class="v-campo"><span>Baralho</span>
  <!-- ao tocar, a lista inteira: com o nome já escrito, o navegador só mostraria ele mesmo -->
  <input bind:value={valor} list="baralhos-{id}" autocomplete="off" onfocus={(e) => e.currentTarget.select()} />
  <datalist id="baralhos-{id}">{#each nomes as n (n)}<option value={n}></option>{/each}</datalist>
  {#if novo}<small class="v-apoio">{valor.includes("::") ? `Baralho novo: ${porExtenso(valor.trim())}.` : "Baralho novo. Para pôr dentro de outro: Anatomia::Coração."}</small>{/if}
</label>
