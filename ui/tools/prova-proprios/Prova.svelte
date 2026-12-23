<!-- Ritfer: prova de Proprio.svelte. ?l=es&ex=por-para lê o JSON escrito; ?l=ja&ex=prova e ?l=de&ex=prova trazem
     um item de cada motor, para provar que as telas não supõem o espanhol. &so=id,id e &nivel=B1 também valem.
     Copyright (C) 2026 Alyssom Fernandes. Licença: GNU AGPL-3.0-or-later -->
<script lang="ts">
  import Proprio from "../../src/lib/lingua/exercicios/Proprio.svelte";
  import { lingua } from "../../src/lib/lingua/atual.svelte";
  import { ehLingua, type IdLingua } from "../../src/lib/lingua/linguas";
  import type { ApoioLingua, Nivel, Proprio as Ficha } from "../../src/lib/lingua/conteudo";
  import amostras from "./amostras";
  import cortesJa from "./cortes-ja.json";

  const escritos = import.meta.glob<Ficha>("../../../conteudo/*/proprios/*.json", { import: "default" });
  const q = new URLSearchParams(location.search), pedida = q.get("l");
  const l: IdLingua = ehLingua(pedida) ? pedida : "es";
  lingua.trocar(l);
  const ap: ApoioLingua = { l, cortes: l === "ja" ? { ...cortesJa, ...amostras.cortes } : null, leituraDe: () => undefined };
  let p = $state.raw<Ficha | null>(null), so = $state.raw<string[] | undefined>(q.get("so")?.split(",")), vez = $state(0), estado = $state("");
  const vistos = {}, respostas: unknown[] = [];
  async function abrir(ex: string, itens?: string[]) {
    const pronta = amostras.exercicios[`${l}/${ex}`];
    p = pronta ?? (await escritos[`../../../conteudo/${l}/proprios/${ex}.json`]());
    so = itens; estado = ""; respostas.length = 0; vez++;
  }
  Object.assign(window, { abrir, respostas, itens: () => p?.itens });
  void abrir(q.get("ex") ?? "por-para", so);
</script>

{#if p}{#key vez}<Proprio {ap} {p} {so} {vistos} nivel={(q.get("nivel") ?? "A1") as Nivel} aoResponder={(r) => { respostas.push(r); }} onvoltar={() => (estado = "voltou")} aoTerminar={q.has("licao") ? (r) => (estado = `${r.certas} de ${r.total}`) : undefined} />{/key}{/if}
<output id="estado" hidden>{estado}</output>
