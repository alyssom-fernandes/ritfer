// Lê pedidos JSON (um por linha) da entrada e imprime as respostas do Nucleo.
// Uso: cargo run -p ritfer-core --example repl [PASTA_DE_DADOS] < pedidos.jsonl
// Responde uma linha por pedido, na hora (dá para conversar com ele por um pipe).
use std::io::BufRead;

const DESCRIPTORS: &[u8] = include_bytes!(env!("DESCRIPTORS_BIN"));

fn main() -> ritfer_core::Result<()> {
    use std::io::Write;
    let mut nucleo = ritfer_core::Nucleo::novo(DESCRIPTORS)?.permitir_caminhos(true);
    if let Some(pasta) = std::env::args().nth(1) {
        nucleo = nucleo.com_pasta_dados(pasta);
    }
    let mut saida = std::io::stdout().lock();
    for linha in std::io::stdin().lock().lines() {
        let linha = linha?;
        if !linha.trim().is_empty() {
            writeln!(saida, "{}", nucleo.atender_texto(&linha))?;
            saida.flush()?;
        }
    }
    Ok(())
}
