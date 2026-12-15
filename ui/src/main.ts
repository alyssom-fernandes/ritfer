import "@fontsource-variable/mona-sans/wdth.css";
import "./tokens.css";
import { mount } from "svelte";
import App from "./App.svelte";
import { emPwa } from "./lib/nucleo";
import { iniciarWasm } from "./lib/wasm";

async function iniciar() {
  if (emPwa) {
    // o núcleo wasm carrega antes da interface; o service worker guarda tudo para abrir offline
    navigator.serviceWorker?.register("/sw.js").catch(() => {});
    await iniciarWasm();
  }
  mount(App, { target: document.getElementById("app")! });
}
iniciar();
