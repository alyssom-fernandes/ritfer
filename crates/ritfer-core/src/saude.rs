// Ritfer: saúde das respostas (escopo 6, P0, e 15.1).
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later
//
// Heurística nossa, tirada do revlog, para um aviso gentil quando o "Difícil"
// parece estar sendo usado como "errei". A ideia: "Difícil" quer dizer "lembrei,
// com esforço". Se, depois de um "Difícil", a próxima revisão do mesmo cartão
// falha muito mais do que depois de um "Bom", o botão provavelmente está fazendo
// o papel do "De novo". Não aponta respostas, só o padrão; e só avisa com amostra
// suficiente.

use serde_json::json;
use serde_json::Value;

use crate::Nucleo;
use crate::Result;

const DIAS: i64 = 120;
const AMOSTRA_MINIMA: i64 = 40;

impl Nucleo {
    pub(crate) fn saude(&self) -> Result<Value> {
        // revisões (type 1) dos últimos DIAS dias, com o resultado da revisão seguinte
        // do mesmo cartão (lead): passou se a nota seguinte foi 2, 3 ou 4
        let linhas = self.ponte.consultar(
            "with r as (
               select ease, lead(ease) over (partition by cid order by id) as prox
               from revlog where type = 1 and ease > 0
             )
             select ease, count(), sum(prox > 1), sum(prox is not null)
             from r where ease in (1, 2, 3, 4) group by ease",
            json!([]),
        )?;
        let recentes = self.ponte.consultar(
            "select count(), coalesce(sum(ease = 2), 0) from revlog \
             where type = 1 and ease > 0 and id > (strftime('%s','now') - ?1 * 86400) * 1000",
            json!([DIAS]),
        )?;
        let mut por_nota = [(0i64, 0i64, 0i64); 5];
        for l in &linhas {
            let n = |i: usize| l.get(i).and_then(Value::as_i64).unwrap_or(0);
            let nota = n(0).clamp(0, 4) as usize;
            por_nota[nota] = (n(1), n(2), n(3));
        }
        let taxa = |nota: usize| {
            let (_, passou, com_seguinte) = por_nota[nota];
            (com_seguinte > 0).then(|| passou as f64 / com_seguinte as f64)
        };
        let total: i64 = por_nota.iter().map(|x| x.0).sum();
        let dificil = por_nota[2].0;
        let fatia = if total > 0 { dificil as f64 / total as f64 } else { 0.0 };
        let (depois_dificil, depois_bom) = (taxa(2), taxa(3));
        let amostra = por_nota[2].2.min(por_nota[3].2);
        let aviso = amostra >= AMOSTRA_MINIMA
            && fatia >= 0.10
            && matches!((depois_dificil, depois_bom), (Some(d), Some(b)) if b - d >= 0.10);
        let n = |l: &Vec<Vec<Value>>, i: usize| {
            l.first().and_then(|x| x.get(i)).and_then(Value::as_i64).unwrap_or(0)
        };
        Ok(json!({
            "revisoes": total,
            "dificil": dificil,
            "fatia_dificil": fatia,
            "passou_depois_dificil": depois_dificil,
            "passou_depois_bom": depois_bom,
            "amostra": amostra,
            "aviso": aviso,
            "recentes": { "dias": DIAS, "revisoes": n(&recentes, 0), "dificil": n(&recentes, 1) },
        }))
    }
}
