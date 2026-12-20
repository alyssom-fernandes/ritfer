// Ritfer: experimento 0.5, núcleo (rslib + camada própria) em WebAssembly.
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later
//
// Compilado para wasm32-unknown-emscripten com -sPROXY_TO_PTHREAD: `main` roda
// numa pthread, e a thread principal do navegador fica livre para o sistema de
// arquivos e os sockets do emscripten (que o rslib usa via tokio na sincronização).
//
// A página conversa por uma fila: `ritfer_enviar(id, json)` põe o pedido na fila
// (retorna na hora), `main` atende pelo contrato JSON do ritfer-core e guarda a
// resposta, que a página busca com `ritfer_receber(id)`.

use std::collections::HashMap;
use std::collections::VecDeque;
use std::ffi::c_char;
use std::ffi::CStr;
use std::ffi::CString;
use std::sync::Condvar;
use std::sync::LazyLock;
use std::sync::Mutex;

use ritfer_core::Nucleo;

const DESCRIPTORS: &[u8] = include_bytes!(env!("DESCRIPTORS_BIN"));

static PEDIDOS: LazyLock<(Mutex<VecDeque<(u32, String)>>, Condvar)> =
    LazyLock::new(|| (Mutex::new(VecDeque::new()), Condvar::new()));
static RESPOSTAS: LazyLock<Mutex<HashMap<u32, String>>> = LazyLock::new(Default::default);

/// Põe um pedido JSON na fila. Chamado pela página; não bloqueia.
#[no_mangle]
pub unsafe extern "C" fn ritfer_enviar(id: u32, json: *const c_char) {
    let texto = unsafe { CStr::from_ptr(json) }.to_string_lossy().into_owned();
    let (fila, sinal) = &*PEDIDOS;
    fila.lock().unwrap().push_back((id, texto));
    sinal.notify_one();
}

/// Resposta do pedido `id`, ou nulo se ainda não ficou pronta. Liberar com `ritfer_liberar`.
#[no_mangle]
pub extern "C" fn ritfer_receber(id: u32) -> *mut c_char {
    match RESPOSTAS.lock().unwrap().remove(&id) {
        Some(texto) => CString::new(texto).unwrap_or_default().into_raw(),
        None => std::ptr::null_mut(),
    }
}

#[no_mangle]
pub unsafe extern "C" fn ritfer_liberar(texto: *mut c_char) {
    if !texto.is_null() {
        drop(unsafe { CString::from_raw(texto) });
    }
}

fn main() {
    // a página de teste do 0.5 abre a coleção por caminho (no sistema de arquivos do emscripten)
    let mut nucleo = match Nucleo::novo(DESCRIPTORS) {
        // /dados é o IndexedDB da página (IDBFS), e tudo nele vai para a memória a cada
        // abertura: lá ficam a coleção, o login e o histórico (/dados/app). Os backups não: o
        // núcleo grava em /backups, só na memória, e wasm.ts leva cada um para um banco próprio
        // do IndexedDB, que só é lido ao baixar, restaurar ou apagar (rodada 3, 01-C4). O limite
        // vale para o que ainda estiver em /backups; o do banco fica em wasm.ts.
        Ok(n) => n
            .permitir_caminhos(true)
            .com_pasta_dados("/dados/app")
            .com_pasta_backups("/backups")
            .com_limite_backups(5, Some(256 * 1024 * 1024)),
        Err(e) => {
            eprintln!("ritfer: falha ao iniciar o rslib: {e:#}");
            return;
        }
    };
    println!("ritfer: núcleo pronto");
    loop {
        let (id, texto) = {
            let (fila, sinal) = &*PEDIDOS;
            let mut fila = fila.lock().unwrap();
            loop {
                if let Some(p) = fila.pop_front() {
                    break p;
                }
                fila = sinal.wait(fila).unwrap();
            }
        };
        let resposta = nucleo.atender_texto(&texto);
        RESPOSTAS.lock().unwrap().insert(id, resposta);
    }
}
