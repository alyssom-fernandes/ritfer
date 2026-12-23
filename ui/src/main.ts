import "@fontsource-variable/mona-sans/wdth.css";
import "./tokens.css";
import "./controles.css";
import "./ajustes.css";
import "./linguas.css";
import "./lib/tema.svelte";
import { mount, unmount } from "svelte";
import App from "./App.svelte";
import OutraJanela from "./lib/OutraJanela.svelte";
import { acompanharLetra } from "./lib/letra.svelte";
import { emPwa } from "./lib/nucleo";
import { guardarComposicao } from "./lib/lingua/ime";
import { instalarToqueDuplo } from "./lib/toqueDuplo";
import { acompanharVez, iniciarWasm, recarregarParaAtualizar, registrarServiceWorker } from "./lib/wasm";

// Um pedaço da interface carregado sob demanda (Praticar, Trilha) não veio: com o app aberto
// durante uma publicação, o nome antigo já não existe. Recarregar pega a versão nova inteira.
addEventListener("vite:preloadError", () => { recarregarParaAtualizar(); });

function iniciar() {
  if (emPwa) {
    // o núcleo wasm começa a carregar já, e a interface monta junto, com "Abrindo a coleção…"
    // (antes ela esperava o núcleo, e a tela ficava em branco por segundos; se ele falhasse, para
    // sempre). Se o núcleo não subir, o App mostra a falha. O service worker guarda tudo para abrir
    // offline e leva /_anki/ (os gráficos do Anki) ao núcleo. Ele é registrado depois do núcleo:
    // registrado junto, a instalação disputava a rede com o download do wasm, falhava com erro de
    // rede e o service worker era descartado. Uma vez instalado, ele serve a casca e o núcleo do
    // cache, e a versão nova é procurada ao voltar ao app (lib/wasm.ts).
    iniciarWasm()
      .catch((e) => console.warn("ritfer: o núcleo não iniciou", e))
      .finally(() => void registrarServiceWorker());
  }
  // o esqueleto estático do index.html sai: a interface monta no lugar
  const alvo = document.getElementById("app")!;
  // antes de todos: o Enter que só confirma os kanji não chega a tela nenhuma
  guardarComposicao();
  instalarToqueDuplo();
  acompanharLetra();
  const montar = () => { alvo.replaceChildren(); mount(App, { target: alvo }); };
  if (!emPwa) { montar(); return; }
  // no PWA, uma janela por vez: a interface só monta na que tem a coleção (em geral, na hora);
  // na outra, o aviso com "Usar aqui" (lib/wasm.ts, "uma janela por vez")
  let aviso: Record<string, unknown> | null = null;
  let montada = false;
  acompanharVez((v) => {
    if (montada || v === "vendo") return;
    if (v === "minha") {
      montada = true;
      if (aviso) void unmount(aviso);
      montar();
    } else if (!aviso) {
      alvo.replaceChildren();
      aviso = mount(OutraJanela, { target: alvo });
    }
  });
}
iniciar();
