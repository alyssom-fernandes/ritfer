// Ritfer: página de prova das línguas. Copyright (C) 2026 Alyssom Fernandes. Licença: GNU AGPL-3.0-or-later
import "@fontsource-variable/mona-sans/wdth.css";
import "../../src/tokens.css";
import "../../src/linguas.css";
import { mount } from "svelte";
import Prova from "./Prova.svelte";
import { guardarComposicao } from "../../src/lib/lingua/ime";
guardarComposicao();
mount(Prova, { target: document.getElementById("app")! });
