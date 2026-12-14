// Lê pedidos JSON (um por linha) da entrada e imprime as respostas do Nucleo.
// Uso: cargo run -p ritfer-core --example repl < pedidos.jsonl
use std::io::BufRead;

const DESCRIPTORS: &[u8] = include_bytes!(env!("DESCRIPTORS_BIN"));

fn main() -> ritfer_core::Result<()> {
    let mut nucleo = ritfer_core::Nucleo::novo(DESCRIPTORS)?;
    for linha in std::io::stdin().lock().lines() {
        let linha = linha?;
        if !linha.trim().is_empty() {
            println!("{}", nucleo.atender_texto(&linha));
        }
    }
    Ok(())
}
