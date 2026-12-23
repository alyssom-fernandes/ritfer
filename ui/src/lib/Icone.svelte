<!-- Ícones da navegação e das ações: traço de 2 px na cor do texto, desenhados numa grade de 24.
     Sempre acompanham um rótulo escrito; sozinhos não explicam nada (aria-hidden). -->
<script lang="ts">
  export type NomeIcone =
    | "hoje" | "ler" | "baralhos" | "relatorios" | "ajustes" | "mais" | "ajuda" | "estudar"
    | "ouvir" | "buscar" | "imagem" | "fechar" | "voltar"
    | "certo" | "erro" | "quase" | "info" | "som" | "sem-som" | "microfone" | "tocar" | "pausar" | "fixar" | "historico"
    | "pontos" | "desfazer" | "lapis" | "amanha" | "lixo" | "seta" | "olho" | "etiqueta" | "lista" | "bandeira" | "trocar";
  let { nome, tamanho = 20 }: { nome: NomeIcone; tamanho?: number } = $props();
</script>

<svg width={tamanho} height={tamanho} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"
  stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" class="icone">
  {#if nome === "hoje"}
    <!-- o dia de hoje: uma folha de calendário com o dia marcado -->
    <rect x="3.5" y="5" width="17" height="15.5" rx="2.5" />
    <path d="M3.5 10h17M8 3v4M16 3v4" />
    <rect x="7.5" y="13" width="4" height="4" rx="1" fill="currentColor" stroke="none" />
  {:else if nome === "ler"}
    <!-- um livro aberto -->
    <path d="M12 6.5C10 5 7.5 4.5 3.5 4.75v13.5c4-.25 6.5.25 8.5 1.75 2-1.5 4.5-2 8.5-1.75V4.75C16.5 4.5 14 5 12 6.5Z" />
    <path d="M12 6.5V20" />
  {:else if nome === "baralhos"}
    <!-- cartões empilhados -->
    <rect x="3.5" y="8" width="13" height="12" rx="2" />
    <path d="M7.5 5h10a3 3 0 0 1 3 3v8" />
  {:else if nome === "relatorios"}
    <path d="M4 20h16" />
    <path d="M7 16v-4M12 16V7M17 16v-6" />
  {:else if nome === "ajustes"}
    <path d="M4 7h9M17 7h3M4 17h3M11 17h9" />
    <circle cx="15" cy="7" r="2" />
    <circle cx="9" cy="17" r="2" />
  {:else if nome === "mais"}
    <path d="M12 5v14M5 12h14" />
  {:else if nome === "ajuda"}
    <circle cx="12" cy="12" r="8.5" />
    <path d="M9.6 9.5a2.5 2.5 0 0 1 4.8.9c0 1.7-2.4 2.1-2.4 3.6" />
    <circle cx="12" cy="17" r="0.6" fill="currentColor" />
  {:else if nome === "estudar"}
    <path d="M8 5.5v13l10.5-6.5L8 5.5Z" fill="currentColor" />
  {:else if nome === "ouvir"}
    <path d="M4 14v-2a8 8 0 0 1 16 0v2" />
    <rect x="3.5" y="13.5" width="4" height="6.5" rx="1.5" />
    <rect x="16.5" y="13.5" width="4" height="6.5" rx="1.5" />
  {:else if nome === "buscar"}
    <circle cx="11" cy="11" r="6.5" />
    <path d="m16 16 4 4" />
  {:else if nome === "imagem"}
    <rect x="3.5" y="4.5" width="17" height="15" rx="2" />
    <rect x="12" y="8" width="5.5" height="4" rx="0.8" fill="currentColor" stroke="none" />
    <path d="m3.5 17 5-5 4 4" />
  {:else if nome === "fechar"}
    <path d="M6 6l12 12M18 6 6 18" />
  {:else if nome === "voltar"}
    <path d="M14.5 6 8.5 12l6 6" />
  {:else if nome === "certo"}
    <circle cx="12" cy="12" r="9" /><path d="m8 12.2 2.7 2.7L16.2 9.4" />
  {:else if nome === "erro"}
    <circle cx="12" cy="12" r="9" /><path d="m9 9 6 6M15 9l-6 6" />
  {:else if nome === "quase"}
    <path d="M12 3.5 21.5 20h-19z" /><path d="M12 10v4.2M12 17.2v.1" />
  {:else if nome === "info"}
    <circle cx="12" cy="12" r="9" /><path d="M12 11v5.5M12 7.8v.1" />
  {:else if nome === "som"}
    <path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" /><path d="M15.5 9a4.2 4.2 0 0 1 0 6M18 6.5a7.8 7.8 0 0 1 0 11" />
  {:else if nome === "sem-som"}
    <path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" /><path d="m16 9.5 5 5M21 9.5l-5 5" />
  {:else if nome === "microfone"}
    <rect x="9" y="3.5" width="6" height="11" rx="3" /><path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v2.5" />
  {:else if nome === "tocar"}
    <path d="M7.5 5.5v13l11-6.5z" />
  {:else if nome === "pausar"}
    <path d="M8.5 5.5v13M15.5 5.5v13" />
  {:else if nome === "fixar"}
    <path d="M9 3.5h6l-1 5.5 3.5 3.5v1.5h-11v-1.5L10 9z" /><path d="M12 14v6.5" />
  {:else if nome === "historico"}
    <path d="M4.5 12a7.5 7.5 0 1 0 2.2-5.3L4.5 9" /><path d="M4.5 4.5V9H9M12 8v4.5l3 2" />
  {:else if nome === "pontos"}
    <g fill="currentColor" stroke="none"><circle cx="5" cy="12" r="2" /><circle cx="12" cy="12" r="2" /><circle cx="19" cy="12" r="2" /></g>
  {:else if nome === "desfazer"}
    <path d="M4.5 5v5.500H10M4.900 10.500A8 8 0 1 1 4.500 14" />
  {:else if nome === "lapis"}
    <path d="m5 19 1-4.200L16.300 4.500l3.200 3.200L9.200 18zM14 6.800l3.200 3.200" />
  {:else if nome === "amanha"}
    <rect x="3.5" y="5" width="17" height="15.5" rx="3" /><path d="M3.500 10h17M9 15.200h6M12.500 12.700l2.500 2.500-2.500 2.500" />
  {:else if nome === "lixo"}
    <path d="M5 7h14M9 7V5h6v2M7 7l1 13h8l1-13" />
  {:else if nome === "lista"}
    <path d="M9 6.5h11M9 12h11M9 17.5h11" /><path d="M4.6 6.5h.01M4.6 12h.01M4.6 17.5h.01" stroke-width="2.6" />
  {:else if nome === "seta"}
    <path d="m9.500 6 6 6-6 6" />
  {:else if nome === "olho"}
    <path d="M2.500 12C5 7.500 8.500 5.500 12 5.500s7 2 9.500 6.500c-2.500 4.500-6 6.500-9.500 6.500S5 16.500 2.500 12z" /><circle cx="12" cy="12" r="2.800" />
  {:else if nome === "bandeira"}
    <path d="M6 20.500v-16M6 5.500h11.500l-2.500 4 2.500 4H6" />
  {:else if nome === "trocar"}
    <path d="M4 8.500h14M14.500 5l3.500 3.500-3.500 3.500M20 15.500H6M9.500 12 6 15.500 9.500 19" />
  {:else if nome === "etiqueta"}
    <path d="M4 12.500V5a1 1 0 0 1 1-1h7.500l7.500 7.500-8.500 8.500zM8.300 8.300v.1" />
  {/if}
</svg>

<style>
  .icone { flex: none; display: block; }
</style>
