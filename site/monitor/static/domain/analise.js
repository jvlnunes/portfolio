import { calcularMargem } from './margin-core.js';

/** Comissão para um preço, interpolando a grade. Mesma regra de ml_analise.insumos_interpolados. */
export function comissaoEm(comissoes, preco) {
    const pts = [...comissoes].sort((a, b) => a.preco - b.preco);
    if (preco <= pts[0].preco) return pts[0].comissao;
    if (preco >= pts.at(-1).preco) return pts.at(-1).comissao;
    for (let i = 0; i < pts.length - 1; i++) {
        const a = pts[i], b = pts[i + 1];
        if (preco >= a.preco && preco <= b.preco) {
            return a.comissao + (b.comissao - a.comissao) * (preco - a.preco) / (b.preco - a.preco);
        }
    }
    return pts.at(-1).comissao;
}

/** Margem e ganho por venda em um preço, usando a mesma fórmula da interface e do servidor. */
export function cenarioEm(preco, simulador) {
    const calc = calcularMargem({
        preco,
        custo: simulador.custo,
        comissao: comissaoEm(simulador.comissoes, preco),
        frete: simulador.frete,
        difal: simulador.difal,
    });
    const ganho = calc.margem === null ? null : Math.round(calc.margem * calc.liquido * 100) / 100;
    return { preco, margem: calc.margem, ganho, motivo: calc.motivo };
}
