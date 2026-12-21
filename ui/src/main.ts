import "@fontsource-variable/mona-sans/wdth.css";
import "./tokens.css";
import "./controles.css";
import "./ajustes.css";
import "./lib/tema.svelte";
import { mount } from "svelte";
import App from "./App.svelte";
import { emPwa } from "./lib/nucleo";
import { iniciarWasm, recarregarParaAtualizar, registrarServiceWorker } from "./lib/wasm";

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
  alvo.replaceChildren();
  mount(App, { target: alvo });
}
iniciar();
