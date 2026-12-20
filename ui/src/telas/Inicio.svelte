<!-- Hoje: onde o usuário está no ritmo, o plano para retomar e os baralhos com algo para hoje.
     A árvore inteira, com as contagens e a busca, fica na tela Baralhos. -->
<script lang="ts">
  import NomeVazado from "../lib/NomeVazado.svelte";
  import { onMount, tick } from "svelte";
  import LinhaDoRitmo from "../lib/LinhaDoRitmo.svelte";
  import CalendarioDoRitmo from "../lib/CalendarioDoRitmo.svelte";
  import Plano, { calcularPlano } from "../lib/Plano.svelte";
  import { atualizarEmblema } from "../lib/emblema";
  import Icone from "../lib/Icone.svelte";
  import Dica from "../lib/Dica.svelte";
  import { nucleo, type Baralho, type DiaHistorico, type Plano as TPlano, type Resumo, type Saude } from "../lib/nucleo";
  import { calcularSequencia, MAX_FOLGAS } from "../lib/sequencia";
  import { contaDoPlano, lerHabito, HABITO_PADRAO, type Habito } from "../lib/habito";
  import { recomendacaoAgora } from "../lib/pratica/catalogo";
  import { vencidos as destaquesVencidos } from "../lib/pratica/destaques";
  import { eventos as eventosPratica } from "../lib/pratica/armazem";
  import { lerObjetivo } from "../lib/objetivo";
  import { temChaveIa } from "../lib/idioma/ia";

  let { onestudar, onbaralhos, ondados, onbackups, onouvir, onler, onpraticar, onnovo, comecarJa = false, sincroniza = false, online = true }: {
    onestudar: (meta: number, baralho: string, origem: "plano" | "baralho", antes?: number) => void;
    onbaralhos: () => void;
    ondados: () => void;
    /** abre Ajustes, Dados e backups (a saída quando a coleção não abre) */
    onbackups?: () => void;
    onouvir?: () => void;
    onler?: () => void;
    /** abre um exercício da prática (a continuação da sessão do dia) */
    onpraticar?: (ex: string) => void;
    onnovo?: () => void;
    /** veio do "Estudar agora" de outra área: começa a sessão assim que o Hoje carrega */
    comecarJa?: boolean;
    /** a sincronização está ligada: o Hoje diz, numa linha, quando foi a última */
    sincroniza?: boolean;
    online?: boolean;
  } = $props();

  let resumo = $state<Resumo | null>(null);
  let dias = $state<DiaHistorico[]>([]);
  let baralhos = $state<Baralho[]>([]);
  let atual = $state<number | null>(null);
  let plano = $state<TPlano>({ modo: "prazo", dias: 14, minutos: 15 });
  let erro = $state("");
  let saude = $state<Saude | null>(null);
  let avisoPlano = $state("");
  // o hábito sem culpa: a meta mínima, o plano por data e o aviso de novos demais
  let habito = $state<Habito>({ ...HABITO_PADRAO });
  let contaData = $state<{ dias: number; novos: number; porDia: number } | null>(null);
  let novosRapido = $state<{ novos: number; antigos: number } | null>(null);
  /** Os cartões de exemplo, a pedido, na coleção vazia: o app explicado em cartões (etiqueta ritfer-ajuda). */
  const PRIMEIROS: [string, string][] = [
    ["Como funciona um cartão?", "Você lê a pergunta, tenta lembrar, mostra a resposta e diz como foi."],
    ["O que fazer quando não lembro a resposta?", "Aperte De novo: o cartão volta daqui a pouco, até ficar firme."],
    ["Quando um cartão volta?", "Perto do dia em que você o esqueceria. Quanto mais você acerta, mais longe fica a próxima revisão."],
    ["Como crio um cartão?", "No + do topo (Novo cartão): a pergunta na frente e a resposta no verso."],
    ["Como transformo palavras em inglês em cartões?", "Em Inglês, na aba Ler, toque na palavra e escolha Adicionar aos cartões."],
    ["Como estudo também no celular?", "Em Ajustes, entre com uma conta do AnkiWeb. A mesma conta serve para o Anki e o AnkiDroid."],
  ];

  let criandoExemplos = $state(false);
  async function criarExemplos() {
    criandoExemplos = true;
    try {
      for (const [frente, verso] of PRIMEIROS) await nucleo.notaCriar("Comece por aqui", frente, verso, ["ritfer-ajuda"]);
      // o botão promete estudar: abre a sessão do baralho novo
      const r = await nucleo.baralhos();
      const b = r.baralhos.find((x) => x.nome === "Comece por aqui");
      if (b) await estudarBaralho(b, PRIMEIROS.length);
    } catch (e) {
      erro = String(e instanceof Error ? e.message : e);
    }
  }
  let ultimaSync = $state<number | null | undefined>(undefined);
  let falhou = $state(false);
  /** "há 5 min", "há 2 h", "há 3 dias" */
  function haQuanto(ms: number) {
    const min = Math.round((Date.now() - ms) / 60000);
    if (min < 1) return "agora há pouco";
    if (min < 60) return `há ${min} min`;
    const h = Math.round(min / 60);
    if (h < 24) return `há ${h} h`;
    const d = Math.round(h / 24);
    return d === 1 ? "ontem" : `há ${d} dias`;
  }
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

  // a sessão do dia continua depois das revisões: uma prática recomendada e os destaques que voltam
  let recomendada = $state<{ ex: string; titulo: string; min: number; motivo: string } | null>(null);
  let destaquesHoje = $state(0);
  // a semana do calendário (de segunda a hoje): dias com cartões ou com prática
  const segunda = (() => { const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return d; })();
  const chaveDia = (ms: number) => { const d = new Date(ms); return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`; };
  let diasPratica = $state(new Set<string>());
  onMount(async () => {
    try { diasPratica = new Set((await eventosPratica({ desde: segunda.getTime() })).map((e) => chaveDia(e.em))); } catch { /* sem prática neste aparelho */ }
  });
  const diasSemana = $derived.by(() => {
    const s = new Set(diasPratica);
    const hoje = new Date(); hoje.setHours(0, 0, 0, 0);
    for (const d of dias) {
      if (d.revisoes <= 0) continue;
      const t = hoje.getTime() - d.dias_atras * 86_400_000;
      if (t >= segunda.getTime()) s.add(chaveDia(t));
    }
    return s.size;
  });
  onMount(async () => {
    try {
      const [r, d] = await Promise.all([recomendacaoAgora(!temChaveIa()), destaquesVencidos()]);
      recomendada = r ? { ex: r.c.ex, titulo: r.c.titulo, min: r.c.min, motivo: r.motivo } : null;
      destaquesHoje = d.length;
    } catch { /* sem a prática neste aparelho: a seção fica como era */ }
  });
  onMount(carregar);
  async function carregar() {
    erro = "";
    // as notas de idioma soltam o próximo cartão quando o anterior chega a 7 dias. O pedido sai
    // junto com as leituras (não antes delas): na fila do núcleo ele é atendido primeiro, e no
    // servidor de desenvolvimento, se algo foi solto, o resumo e os baralhos são relidos
    const liberar = nucleo.liberarIrmaos().catch(() => null);
    try {
      const [r, h, b, p] = await Promise.all([
        nucleo.resumo(), nucleo.historico(365), nucleo.baralhos(), nucleo.lerPlano(),
      ]);
      void liberar.then(async (x) => {
        if (!x?.liberados) return;
        const [r2, b2] = await Promise.all([nucleo.resumo(), nucleo.baralhos()]);
        resumo = r2; baralhos = b2.baralhos; atual = b2.atual;
      }).catch(() => {});
      resumo = r;
      dias = h.dias;
      baralhos = b.baralhos;
      atual = b.atual;
      if (p) plano = { ...plano, ...p };
      planoGravado = JSON.stringify({ modo: plano.modo, dias: plano.dias, minutos: plano.minutos });
      planoCarregado = true;
      nucleo.saude().then((x) => (saude = x)).catch(() => {});
      nucleo.lerConfig("ritfer:recuperacao").then((v) => {
        const did = (v as { did?: unknown } | null)?.did;
        idPlano = typeof did === "number" && did > 0 ? did : null;
      }).catch(() => {});
      lerHabito().then(async (x) => { habito = x; contaData = await contaDoPlano(x).catch(() => null); }).catch(() => {});
      // novos rápido demais: na última semana, mais cartões começados do que cartões antigos revistos
      Promise.all([nucleo.buscar("introduced:7", 1), nucleo.buscar("rated:7 -introduced:7", 1)]).then(([a, b]) => {
        if (a.total >= 30 && a.total > b.total) novosRapido = { novos: a.total, antigos: b.total };
      }).catch(() => {});
      if (sincroniza) nucleo.historicoSync().then((h) => {
        ultimaSync = h.find((i) => i.resultado === "feita")?.quando_ms ?? null;
        falhou = h[0]?.resultado === "erro";
      }).catch(() => {});
      if (comecarJa && r.cartoes > 0) { await tick(); document.querySelector<HTMLButtonElement>(".comecar")?.click(); }
    } catch (e) {
      erro = String(e instanceof Error ? e.message : e);
    }
  }
  let tentando = $state(false);
  async function tentarDeNovo() {
    tentando = true;
    await carregar();
    tentando = false;
  }

  // grava o plano na coleção só quando ele muda de fato: cada gravação marca a
  // coleção como modificada, e na sincronização a tabela config vai inteira (docs/SYNC.md)
  let temporizador: ReturnType<typeof setTimeout> | undefined;
  $effect(() => {
    const p = { modo: plano.modo, dias: plano.dias, minutos: plano.minutos };
    const texto = JSON.stringify(p);
    if (!planoCarregado || texto === planoGravado) return;
    clearTimeout(temporizador);
    temporizador = setTimeout(() => {
      const anterior = planoGravado;
      planoGravado = texto;
      // a falha não fica calada: o ritmo escolhido valeria só até fechar o app
      nucleo.gravarPlano(p).then(() => {
        if (avisoPlano.startsWith("O ritmo não foi salvo")) avisoPlano = "";
      }).catch((e) => {
        planoGravado = anterior;
        avisoPlano = `O ritmo não foi salvo: ${e instanceof Error ? e.message : e}. Tente escolher de novo.`;
      });
    }, 400);
  });

  // O filtrado do plano, pelo id que o núcleo guarda em "ritfer:recuperacao": se o nome estiver
  // ocupado por um baralho comum, o Anki o chama "Recuperação+". Sem a chave (coleção de antes
  // dela), pelo nome, como o núcleo faz.
  let idPlano = $state<number | null>(null);
  const ehDoPlano = (b: Baralho) => (idPlano ? b.id === idPlano : b.nome === "Recuperação");
  // só os baralhos com algo para hoje, os maiores primeiro; o resto fica na tela Baralhos
  const paraHoje = $derived(
    baralhos
      .map((b) => ({ b, n: b.novos + b.aprendizado + b.revisao }))
      .filter((x) => x.n > 0 && !(x.b.filtrado && ehDoPlano(x.b)))
      .sort((a, b) => b.n - a.n)
      .slice(0, 4),
  );
  const feitasHoje = $derived(dias.find((d) => d.dias_atras === 0)?.revisoes ?? 0);
  const seq = $derived(calcularSequencia(dias));
  const noMes = $derived(dias.filter((d) => d.dias_atras < new Date().getDate() && d.revisoes > 0).length);
  const nomeMes = new Date().toLocaleDateString("pt-BR", { month: "long" });
  const pct = (x: number | null) => (x === null ? "—" : `${Math.round(x * 100)}%`);

  const saudacao = (() => { const h = new Date().getHours(); return h < 5 ? "Boa noite" : h < 12 ? "Bom dia" : h < 18 ? "Boa tarde" : "Boa noite"; })();
  const nome = lerObjetivo()?.nome ?? "";

  // a mesma conta do cartão da Sessão de hoje: o topo diz só o estado, e o número fica lá
  const calculo = $derived(resumo ? calcularPlano(resumo, plano, feitasHoje) : null);
  // sem revisões vencidas, o "Estudar agora" abre os novos: o baralho atual, se tiver algo
  // para hoje, ou o que tem mais
  const alvoNovos = $derived.by(() => {
    const doAtual = paraHoje.find((x) => x.b.id === atual);
    return doAtual ?? paraHoje[0] ?? null;
  });
  // o número no ícone do app: o que falta da sessão; sem vencidos, os novos que o botão abre
  const faltamHoje = $derived(!resumo || !calculo ? null : resumo.vencidos > 0 ? calculo.falta : (alvoNovos?.n ?? 0));
  $effect(() => { if (faltamHoje !== null) atualizarEmblema(faltamHoje); });

  let comecando = $state(false);
  async function estudarBaralho(b: Baralho, meta?: number) {
    if (comecando) return;
    comecando = true;
    avisoPlano = "";
    try {
      await nucleo.escolherBaralho(b.id);
      onestudar(meta ?? b.novos + b.aprendizado + b.revisao, b.nome, "baralho");
    } catch (e) {
      avisoPlano = `O baralho não abriu: ${e instanceof Error ? e.message : e}`;
    } finally {
      comecando = false;
    }
  }

  // o plano monta o baralho filtrado "Recuperação" com a cota que falta hoje (escopo 17.2)
  async function comecar(meta: number) {
    if (comecando) return;
    // nada vencido: o plano não tem o que montar; a sessão são os novos (uma coleção recém-criada)
    if (resumo && resumo.vencidos === 0) {
      if (alvoNovos) await estudarBaralho(alvoNovos.b);
      else avisoPlano = "Nada para estudar agora. As próximas revisões aparecem amanhã.";
      return;
    }
    comecando = true;
    avisoPlano = "";
    try {
      const r = await nucleo.planoAplicar(meta);
      if (r.deck_id) idPlano = r.deck_id;
      if (r.encerrado) {
        comecando = false;
        if (alvoNovos) return await estudarBaralho(alvoNovos.b);
        avisoPlano = "Nada vencido agora. As próximas revisões aparecem amanhã.";
        return;
      }
      if (r.em_outros_filtrados) {
        avisoPlano = `${r.em_outros_filtrados} cartões vencidos estão noutros baralhos filtrados e ficaram fora do plano.`;
      }
      onestudar(Math.min(meta, r.cartoes ?? meta), r.nome ?? "Recuperação", "plano", feitasHoje);
    } catch (e) {
      avisoPlano = `A sessão não abriu: ${e instanceof Error ? e.message : e}`;
    } finally {
      comecando = false;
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
    <h1 tabindex="-1">Não deu para abrir os seus cartões.</h1>
    <p>Pode ser algo passageiro. Tente de novo; se continuar, dá para voltar a um backup.</p>
    <div class="acoes-vazia">
      <button class="primario" onclick={tentarDeNovo} disabled={tentando}>{tentando ? "Tentando…" : "Tentar de novo"}</button>
      {#if onbackups}<button onclick={onbackups}>Restaurar um backup</button>{:else}<button onclick={ondados}>Abrir Ajustes</button>{/if}
    </div>
    <details class="detalhe">
      <summary>Detalhe técnico</summary>
      <p>{erro}</p>
    </details>
  </div>
{:else if resumo && resumo.cartoes === 0}
  <div class="vazia">
    <h1 tabindex="-1">A coleção está vazia.</h1>
    <p class="sub">Ainda não há cartões para estudar. Crie o primeiro agora ou traga os seus do Anki.</p>
    <div class="acoes-vazia">
      {#if onnovo}<button class="primario" onclick={onnovo}>Criar o primeiro cartão</button>{/if}
      <button onclick={criarExemplos} disabled={criandoExemplos}>{criandoExemplos ? "Criando…" : "Estudar 6 cartões que mostram como o app funciona"}</button>
      {#if onler}<button onclick={onler}>Ler um texto em inglês e tirar cartões dele</button>{/if}
      <button onclick={ondados}>Importar ou sincronizar em Ajustes</button>
    </div>
  </div>
{:else if resumo}
  <div class="hoje">
    <header class="estado">
      {#if habito.porque}<p class="porque" title="Ajustes, Hábito e metas">{habito.porque}</p>{/if}
      <h1 tabindex="-1">{saudacao}{#if nome}, <NomeVazado texto={nome} />{/if}</h1>
      <!-- só o estado, sem número: o número do dia é um só, o da Sessão de hoje (o total
           atrasado fica na linha do atraso, dentro dela) -->
      <p class="sub">
        {#if resumo.vencidos === 0}{feitasHoje > 0 ? "As revisões de hoje estão feitas." : "Nada vence hoje."}
        {:else if calculo && resumo.vencidos > calculo.falta}Há atraso: o plano reparte até {calculo.termino}.
        {:else}Você está em dia.{/if}{#if (resumo.dias_sem_estudar ?? 0) >= 7}{" "}Dá para voltar sem atropelo.{/if}
      </p>
      {#if (resumo.dias_sem_estudar ?? 0) >= 3}
        <!-- a volta depois de uma pausa: sem sermão e sem a pilha como castigo; começar pequeno.
             A meta mínima só aparece quando a sessão é maior que ela -->
        <p class="volta">Bom te ver de volta.{#if calculo && calculo.falta > habito.meta}{" "}Hoje vale começar pela meta mínima ({habito.meta} {habito.meta === 1 ? "cartão" : "cartões"}); o resto o plano espalha pelos próximos dias.{/if}</p>
      {:else if habito.gatilho}
        <p class="gatilho">{habito.gatilho}</p>
      {/if}
      {#if !sincroniza}
        <p class="sync">Só neste aparelho. <button class="todos" onclick={ondados}>Ligar a sincronização</button></p>
      {/if}
      {#if sincroniza}
        <p class="sync" class:falhou={falhou && online}>
          {#if !online}Sem internet: você estuda normalmente e as revisões sobem quando a conexão voltar.
          {:else if falhou}A última sincronização não terminou. <button class="todos" onclick={ondados}>Ver em Ajustes</button>
          {:else if ultimaSync}Sincronizado {haQuanto(ultimaSync)}.
          {:else if ultimaSync === null}Ainda não sincronizou neste aparelho. <button class="todos" onclick={ondados}>Sincronizar em Ajustes</button>{/if}
        </p>
      {/if}
    </header>

    <section class="ritmo" aria-labelledby="t-ritmo">
      <div class="cabeca">
        <h2 id="t-ritmo">Seu ano de estudo</h2>
        <div class="vistas" role="radiogroup" aria-label="Mostrar o ano como">
          <button role="radio" aria-checked={vista === "calendario"} class:ativa={vista === "calendario"} onclick={() => mudarVista("calendario")}>Calendário</button>
          <button role="radio" aria-checked={vista === "linha"} class:ativa={vista === "linha"} onclick={() => mudarVista("linha")}>Linha</button>
        </div>
      </div>
      {#if vista === "calendario"}
        <CalendarioDoRitmo {dias} diasSemEstudar={resumo.dias_sem_estudar} />
      {:else}
        <LinhaDoRitmo {dias} diasSemEstudar={resumo.dias_sem_estudar} />
      {/if}
      <div class="sequencia" aria-label="Sequência de dias">
        {#if seq.dias > 0}
          <span><strong>{seq.dias}</strong> {seq.dias === 1 ? "dia seguido" : "dias seguidos"}</span>
          <span class="folgas">
            {#if seq.folgas > 0}{#each { length: MAX_FOLGAS } as _, i (i)}<span class="folga" class:guardada={i < seq.folgas}></span>{/each}{/if}
            {seq.folgas === 0 ? "Folgas: nenhuma ainda" : `Folgas: ${seq.folgas} de ${MAX_FOLGAS}`}
            <Dica rotulo="O que é uma folga" texto="A cada 7 dias de estudo você guarda uma folga, até {MAX_FOLGAS}. Um dia sem estudo gasta uma folga, e a sequência continua." />
          </span>
        {:else}
          <span>A sequência de dias começa com a primeira revisão de hoje.</span>
        {/if}
        <span class="com-dica"><strong>{diasSemana}</strong> de {habito.semana ?? 4} dias na semana{diasSemana >= (habito.semana ?? 4) ? " ✓" : ""} · {noMes} {noMes === 1 ? "dia" : "dias"} em {nomeMes}
          <Dica rotulo="Meta da semana" texto="Dias com estudo nesta semana (de segunda a hoje), em qualquer ordem: cartões e prática de inglês contam. Meta não cumprida não vira dívida para a próxima. Muda em Ajustes, Hábito e metas." /></span>
        <span class="com-dica">{feitasHoje >= habito.meta ? "Meta mínima de hoje feita" : `Meta mínima: ${feitasHoje} de ${habito.meta}`}
          <Dica rotulo="Meta mínima" texto="Um número pequeno de cartões que já faz o dia contar, para os dias corridos. Muda em Ajustes, Hábito e metas." /></span>
      </div>
    </section>

    <div class="lado">
      <Plano {resumo} bind:plano {feitasHoje} novos={alvoNovos?.n ?? 0} ocupado={comecando} aviso={avisoPlano} oncomecar={comecar} />
      <section class="baralhos" aria-labelledby="titulo-baralhos">
        <h2 id="titulo-baralhos">Ou escolha um baralho</h2>
        {#if paraHoje.length}
          <ul>
            {#each paraHoje as { b, n } (b.id)}
              <li class:atual={b.id === atual}>
                <button onclick={() => estudarBaralho(b)} disabled={comecando}>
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
          <p class="nada">Nenhum baralho tem cartões para hoje. As próximas revisões aparecem amanhã.</p>
        {/if}
        <button class="todos" onclick={onbaralhos}>Todos os baralhos</button>
      </section>
      {#if contaData && habito.data}
        <p class="plano-data">{habito.data.oque || "A data"} {contaData.dias === 0 ? "é hoje" : `em ${contaData.dias} ${contaData.dias === 1 ? "dia" : "dias"}`}{contaData.novos ? `: ${contaData.porDia} novos por dia${habito.data.baralho ? ` em ${habito.data.baralho}` : ""}.` : "."}</p>
      {/if}
      {#if novosRapido}
        <aside class="saude">
          <strong>Muitos cartões novos nesta semana.</strong>
          Você começou {numero.format(novosRapido.novos)} cartões novos em 7 dias e reviu {numero.format(novosRapido.antigos)} antigos. As revisões
          desses novos chegam nos próximos dias; se o tempo for curto, diminua os novos por dia.
        </aside>
      {/if}
      {#if saude?.aviso}
        <aside class="saude">
          <strong>O "Difícil" parece estar fazendo o papel do "De novo".</strong>
          Depois de um "Difícil", a revisão seguinte passou em {pct(saude.passou_depois_dificil)} das vezes;
          depois de um "Bom", em {pct(saude.passou_depois_bom)}. Quando você não lembrou, "De novo" agenda melhor.
        </aside>
      {/if}
    </div>


    <section class="outras" aria-labelledby="t-outras">
      <h2 id="t-outras" class="com-dica">Depois das revisões <Dica rotulo="A sessão do dia" texto="Cartões primeiro; depois, uma prática curta escolhida pelo que você menos fez ou mais errou nas últimas duas semanas, e os destaques do leitor que voltam hoje. Nada disso mexe nas revisões." /></h2>
      <ul>
        {#if recomendada && onpraticar}
          <li><button class="recomendada" title={recomendada.motivo} onclick={() => onpraticar(recomendada!.ex)}><span class="i"><Icone nome="estudar" /></span>
            <span class="txt"><strong>{recomendada.titulo}</strong> <span class="min">cerca de {recomendada.min} min</span><span class="motivo">{recomendada.motivo}</span></span></button></li>
        {/if}
        {#if destaquesHoje && onpraticar}
          <li><button onclick={() => onpraticar("destaques")}><span class="i"><Icone nome="historico" /></span><strong>{destaquesHoje} {destaquesHoje === 1 ? "destaque volta" : "destaques voltam"} hoje</strong></button></li>
        {/if}
        {#if onouvir}
          <li><button onclick={onouvir}><span class="i"><Icone nome="ouvir" /></span><strong>Ouvir as revisões em voz alta</strong></button></li>
        {/if}
        {#if onler}
          <li><button onclick={onler}><span class="i"><Icone nome="ler" /></span><strong>Ler um texto em inglês</strong></button></li>
        {/if}
      </ul>
    </section>
  </div>
{:else}
  <div class="carregando" aria-busy="true"><span class="so-leitor">Abrindo a coleção</span></div>
{/if}

<style>
  /* Três colunas no computador: o estado e o ano à esquerda, a sessão de hoje à direita (o que
     se faz agora), e embaixo os baralhos e as outras formas de estudar. Cabe em 1366×768. */
  .hoje {
    padding: var(--e5) clamp(var(--e5), 3vw, var(--e7)) var(--e5);
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(340px, 400px);
    grid-template-areas:
      "estado lado"
      "ritmo lado"
      "outras lado";
    grid-template-rows: auto auto 1fr;
    gap: var(--e5) var(--e6);
    align-items: start;
  }
  .estado { grid-area: estado; min-width: 0; }
  .sync { margin: var(--e1) 0 0; font-size: var(--t-1); color: var(--grafite); }
  .sync .todos { margin: 0 0 0 4px; padding: 0; font-size: inherit; }
  /* sem internet é uso normal (neutro); falha é outra coisa: filete de aviso */
  .sync.falhou { color: var(--tinta); padding-left: var(--e2); box-shadow: inset 3px 0 0 var(--nota-2); }
  .ritmo { grid-area: ritmo; min-width: 0; }
  .lado { grid-area: lado; display: grid; gap: var(--e4); position: sticky; top: calc(64px + var(--e4)); }
  .baralhos { min-width: 0; padding: 0 var(--e1); }
  .outras { grid-area: outras; min-width: 0; }

  h1 {
    margin: 0;
    font-size: var(--t5);
    font-weight: var(--peso-titulo);
    font-stretch: var(--largura-titulo);
    letter-spacing: -0.012em;
    line-height: 1;
    text-wrap: balance;
  }
  .sub {
    margin: var(--e2) 0 0;
    color: var(--grafite);
    font-size: var(--t1);
    max-width: 60ch;
    text-wrap: pretty;
  }
  h2 {
    margin: 0 0 var(--e2);
    font-size: var(--t1);
    font-weight: 680;
    font-stretch: var(--largura-titulo);
  }
  .cabeca { display: flex; align-items: center; justify-content: space-between; gap: var(--e3); margin-bottom: var(--e3); }
  .cabeca h2 { margin: 0; }
  .baralhos ul { list-style: none; margin: 0; padding: 0; border-top: 1px solid var(--linha); }
  .baralhos li { border-bottom: 1px solid var(--linha); }
  .outras ul { list-style: none; margin: 0; padding: 0; display: flex; flex-wrap: wrap; gap: var(--e1) var(--e5); }
  .baralhos li button {
    width: 100%;
    min-height: 44px;
    border: 0;
    background: none;
    display: flex;
    align-items: center;
    gap: var(--e3);
    padding: 0 var(--e2);
    text-align: left;
    cursor: pointer;
    transition: background var(--d-rapida);
  }
  .baralhos li button:hover, .outras li button:hover { background: var(--ritmo-suave); }
  .nome { font-weight: 600; flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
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
  .quanto { display: flex; gap: var(--e3); font-weight: 650; font-stretch: var(--largura-titulo); }
  .quanto small { font-size: var(--t-1); font-weight: 500; font-stretch: 100%; color: var(--grafite); }
  .novo { color: var(--c-novo); }
  .aprendizado { color: var(--c-aprendizado); }
  .revisao { color: var(--c-revisao); }
  .nada { margin: 0 0 var(--e2); color: var(--grafite); }
  .todos {
    margin-top: var(--e2);
    border: 0;
    background: none;
    padding: 6px 0;
    color: var(--tinta);
    font-weight: 620;
    cursor: pointer;
    text-decoration: underline;
    text-decoration-color: var(--linha-forte);
    text-decoration-thickness: 1.5px;
    text-underline-offset: 4px;
  }
  .todos:hover { text-decoration-color: var(--tinta); }
  .outras li button {
    border-radius: var(--r-controle);
    min-height: 48px;
    width: 100%;
    display: grid;
    grid-template-columns: 34px 1fr;
    gap: var(--e3);
    align-items: center;
    border: 0;
    background: none;
    padding: 7px var(--e2);
    text-align: left;
    cursor: pointer;
  }
  .outras .i {
    display: grid;
    place-items: center;
    width: 34px;
    height: 34px;
    border-radius: var(--r-controle);
    background: var(--superficie-2);
    color: var(--ritmo);
  }
  .outras strong { display: block; font-weight: 640; }

  .vistas {
    display: inline-flex;
    gap: 2px;
    padding: 2px;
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
    margin-top: var(--e2);
    font-size: var(--t-1);
    color: var(--grafite);
  }
  .sequencia strong { color: var(--tinta); font-size: var(--t0); font-weight: 680; }
  .folgas { display: inline-flex; align-items: center; gap: 6px; }
  .folga { width: 8px; height: 8px; border-radius: 2px; box-shadow: inset 0 0 0 1.5px var(--nevoa); }
  .folga.guardada { background: var(--marca); box-shadow: inset 0 0 0 1.5px var(--tinta); }
  .plano-data { margin: 0; color: var(--grafite); font-size: var(--t-1); }
  .saude {
    padding: var(--e4);
    border-radius: var(--r-controle);
    background: var(--superficie);
    box-shadow: inset 3px 0 0 var(--nota-2), inset 0 0 0 1px var(--linha);
    color: var(--grafite);
    font-size: var(--t-1);
  }
  .saude strong { display: block; color: var(--tinta); font-size: var(--t0); margin-bottom: 4px; }
  .vazia { max-width: 720px; padding: var(--e8) clamp(var(--e5), 4vw, var(--e8)); display: grid; gap: var(--e4); justify-items: start; }
  .vazia .sub { margin: 0; }
  .acoes-vazia { display: flex; flex-wrap: wrap; gap: var(--e2); }
  .acoes-vazia button {
    border: 0;
    border-radius: var(--r-controle);
    padding: 12px 18px;
    background: none;
    box-shadow: inset 0 0 0 1px var(--linha-forte);
    font-weight: 650;
    cursor: pointer;
  }
  .acoes-vazia .primario { background: var(--marca); color: var(--marca-tinta); box-shadow: 0 3px 0 var(--marca-sombra); }
  .erro { max-width: 640px; padding: var(--e8) var(--e6); display: grid; gap: var(--e4); justify-items: start; }
  .erro h1 { font-size: var(--t3); line-height: 1.1; }
  .erro p { margin: 0; color: var(--grafite); }
  .detalhe summary { cursor: pointer; color: var(--grafite); font-size: var(--t-1); }
  .detalhe p { margin-top: var(--e2); font-size: var(--t-1); overflow-wrap: anywhere; }
  .baralhos li button:disabled { cursor: progress; }
  /* toque: 44 px nos controles pequenos; nos que ficam dentro de uma frase, a área cresce
     para fora (margem negativa), sem mudar a linha */
  @media (pointer: coarse) {
    .sync .todos { padding: 12px 6px; margin: -12px -6px -12px -2px; }
    .todos { min-height: 44px; }
    .vistas button { min-height: 44px; padding-inline: 14px; }
  }
  @media (max-width: 56.1875em) { .erro { padding: var(--e6) var(--e4); } }
  .carregando { height: 60vh; }

  /* janela média: a sessão de hoje fica à direita, e baralhos e outras formas vão para baixo do ano */
  /* janela baixa (1366×768 com o Windows a 125 % dá ~1093×614): o mesmo conteúdo, com menos ar,
     para a sessão e o botão continuarem na primeira dobra; abaixo disso, a página rola */
  @media (max-height: 41.25em) and (min-width: 56.25em) {
    .hoje { padding-top: var(--e4); padding-bottom: var(--e4); row-gap: var(--e4); }
  }
  @media (max-height: 37.5em) and (min-width: 56.25em) {
    .hoje { padding-top: var(--e4); row-gap: var(--e4); }
    h1 { font-size: var(--t4); }
    .lado { gap: var(--e3); }
  }
  @media (max-width: 79.9375em) {
    .hoje { grid-template-columns: minmax(0, 1fr) minmax(300px, 360px); }
  }
  @media (max-width: 56.1875em) {
    .hoje {
      grid-template-columns: 1fr;
      /* no celular a ação vem logo depois do estado; o histórico é contexto */
      grid-template-areas: "estado" "lado" "outras" "ritmo";
      grid-template-rows: none;
      padding: var(--e5) var(--e4) var(--e6);
      gap: var(--e5);
    }
    .lado { position: static; }
    h1 { font-size: clamp(1.75rem, 8vw, var(--t4)); line-height: 1.06; }
    .sub { font-size: var(--t0); }
  }
  .recomendada .txt { display: grid; gap: 2px; text-align: left; }
  .recomendada .min { color: var(--grafite); font-size: var(--t-1); font-weight: 500; }
  .recomendada .motivo { color: var(--ritmo); font-size: var(--t-1); font-weight: 500; }
  @media (max-height: 41.25em) and (min-width: 56.25em) { .recomendada .motivo { display: none; } }
  .porque { margin: 0 0 4px; color: var(--ritmo); font-weight: 650; font-size: var(--t0); }
  .volta, .gatilho { margin: 4px 0 0; color: var(--grafite); font-size: var(--t0); max-width: 52ch; }
  .volta { color: var(--tinta); }
  @media (max-height: 41.25em) and (min-width: 56.25em) { .gatilho { display: none; } }
  /* tela muito baixa (celular deitado, zoom de 200%): o essencial primeiro */
  @media (max-height: 28em) {
    .estado .sync, .estado .porque, .estado .gatilho { display: none !important; }
    .estado h1 { font-size: var(--t2) !important; }
    .hoje { padding-top: 8px !important; row-gap: 10px !important; }
  }
</style>
