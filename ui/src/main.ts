import "@fontsource-variable/mona-sans/wdth.css";
import "./tokens.css";
import { mount } from "svelte";
import App from "./App.svelte";
import { emPwa } from "./lib/nucleo";
import { iniciarWasm } from "./lib/wasm";

async function iniciar() {
  if (emPwa) {
    // o núcleo wasm carrega antes da interface. O service worker guarda tudo para abrir offline e
    // leva /_anki/ (os gráficos do Anki) ao núcleo. Ele é registrado depois do núcleo: registrado
    // junto, a instalação (cache.addAll) disputava a rede com o download do wasm, falhava com erro
    // de rede e o service worker era descartado.
    try {
      await iniciarWasm();
    } finally {
      navigator.serviceWorker?.register("/sw.js").catch(() => {});
    }
  }
  mount(App, { target: document.getElementById("app")! });
}
iniciar();
