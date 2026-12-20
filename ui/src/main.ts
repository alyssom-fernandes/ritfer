import "@fontsource-variable/mona-sans/wdth.css";
import "./tokens.css";
import { mount } from "svelte";
import App from "./App.svelte";
import { emPwa } from "./lib/nucleo";
import { iniciarWasm } from "./lib/wasm";

function iniciar() {
  if (emPwa) {
    // o núcleo wasm começa a carregar já, e a interface monta junto, com "Abrindo a coleção…"
    // (antes ela esperava o núcleo, e a tela ficava em branco por segundos; se ele falhasse, para
    // sempre). Se o núcleo não subir, o App mostra a falha. O service worker guarda tudo para abrir
    // offline e leva /_anki/ (os gráficos do Anki) ao núcleo. Ele é registrado depois do núcleo:
    // registrado junto, a instalação (cache.addAll) disputava a rede com o download do wasm,
    // falhava com erro de rede e o service worker era descartado.
    iniciarWasm()
      .catch((e) => console.warn("ritfer: o núcleo não iniciou", e))
      .finally(() => navigator.serviceWorker?.register("/sw.js").catch(() => {}));
  }
  mount(App, { target: document.getElementById("app")! });
}
iniciar();
