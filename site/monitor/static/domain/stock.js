import { num, number } from '../js/core/formatters.js';

export const ESTOQUE_ORDEM = Object.freeze(['ES', 'MG', 'CE']);
const ML_LIMITE = 1000;
// Ordem de fallback dentro de cada operação: Amazon → Shopee → Mercado Livre.
const PRIORIDADE_FONTE = { amz: 0, shp: 1, ml: 2 };

/** Operação de cada anúncio. Amazon e Shopee alimentam ES; anúncios ML têm a operação da própria conta. */
export function operacaoDoEstoque(d) {
    if (d.mk === 'amz' || d.mk === 'shp') return 'ES';
    if (d.mk === 'ml') return d.accountCode || 'MG';
    return null;
}

/** Chave usada pelo filtro de marketplace (amz, shp, mg, es, ce). */
const chaveDeMercado = d => (d.mk === 'ml' ? String(d.accountCode || 'MG').toLowerCase() : d.mk);

/**
 * Anúncios que alimentam o estoque.
 * O ES entra se algum dos marketplaces de ES (Amazon, Shopee, ML ES) estiver selecionado.
 */
export function listingsDoEstoque(item, markets) {
    return item.listings.filter(d => {
        const op = operacaoDoEstoque(d);
        if (!op) return false;
        if (op === 'ES') return ['amz', 'shp', 'es'].some(chave => markets.has(chave));
        return markets.has(chaveDeMercado(d));
    });
}

/** Map(operação → quantidade), na ordem de ESTOQUE_ORDEM. Usa o primeiro anúncio com estoque informado. */
export function estoquePorOperacao(listings) {
    const ordenados = [...listings].sort((a, b) =>
        (PRIORIDADE_FONTE[a.mk] - PRIORIDADE_FONTE[b.mk])
        || (Number(Boolean(a.ocultoPorInseridoCatalogo)) - Number(Boolean(b.ocultoPorInseridoCatalogo))));
    const achados = new Map();
    ordenados.forEach(d => {
        const op = operacaoDoEstoque(d);
        const qtd = num(d.stock);
        if (!op || qtd === null || achados.has(op)) return;
        achados.set(op, qtd);
    });
    if (!achados.has('ES') && listings.some(d => d.mk === 'amz')) achados.set('ES', 1);
    return new Map(ESTOQUE_ORDEM.filter(op => achados.has(op)).map(op => [op, achados.get(op)]));
}

export const estoqueTotal = porOperacao => [...porOperacao.values()].reduce((soma, qtd) => soma + qtd, 0);

/** O Mercado Livre não mostra valores acima de 1000: 1000 vira "1000+" (só MG e CE). */
export function formatarEstoque(qtd, operacao) {
    if (['MG', 'CE'].includes(operacao) && qtd >= ML_LIMITE) return '1000+';
    return number(qtd);
}
