import { defineConfig } from "vite";
import { svelte } from "@sveltejs/vite-plugin-svelte";

// No desenvolvimento no navegador, /ritfer e /midia vão para o servidor de
// desenvolvimento do ritfer-core (crates/ritfer-core/examples/servidor_dev.rs).
// No Tauri, a interface fala com o núcleo por um comando, sem HTTP.
export default defineConfig({
  plugins: [svelte()],
  clearScreen: false,
  server: {
    port: 5173,
    strictPort: true,
    host: "127.0.0.1",
    proxy: { "/ritfer": "http://127.0.0.1:27800", "/midia": "http://127.0.0.1:27800" },
  },
  // RITFER_SEM_PUBLICO: a montagem do app do Windows (casca/tauri/montar.mjs) escolhe o que copia de public/
  build: { target: "es2022", outDir: "dist", emptyOutDir: true, copyPublicDir: !process.env.RITFER_SEM_PUBLICO },
});
