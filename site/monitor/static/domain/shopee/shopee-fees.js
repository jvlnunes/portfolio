export const SHOPEE_IMPOSTOS = 0.1129;

export const SHOPEE_FATOR_COMISSAO = 0.9075;
export const SHOPEE_COPARTICIPACAO = 0.0121;

export const SHOPEE_FAIXAS_COMISSAO = Object.freeze([
    { ate: 79.99,    pct: 0.20, fixo: 4.50 },
    { ate: 99.99,    pct: 0.14, fixo: 16 },
    { ate: 199.99,   pct: 0.14, fixo: 20 },
    { ate: 499.99,   pct: 0.14, fixo: 26 },
    { ate: Infinity, pct: 0.14, fixo: 26 },
]);

export function comissaoShopee(preco) {
    const p = Number(preco);
    if (!Number.isFinite(p) || p <= 0) return null;
    const faixa = SHOPEE_FAIXAS_COMISSAO.find(f => p <= f.ate);
    return { pct: faixa.pct, fixo: faixa.fixo, valor: p * faixa.pct + faixa.fixo };
}

export function calcularMargemShopee({ preco, custo, difal, difalIsento = false }) {
    const base = {
        preco, custo, difal, difalIsento,
        comissao: null, comissaoPct: null, comissaoFixa: null,
        comissaoPercentualRs: null, comissaoDesconto: null, comissaoEfetiva: null,
        comissaoEfetivaPct: null, coparticipacao: SHOPEE_COPARTICIPACAO,
        freteComImposto: null,
        impostos: null, impostosRs: null, difalRs: null,
        margem: null, motivo: null,
    };
    const p = Number(preco), c = Number(custo), d = Number(difal);

    if (!Number.isFinite(p) || p <= 0) return { ...base, motivo: 'Preço indisponível' };
    if (!Number.isFinite(c)) return { ...base, motivo: 'Custo não encontrado' };
    if (c < 0) return { ...base, motivo: 'Rebate maior que o custo' };
    if (!Number.isFinite(d) || d < 0 || d > 1) return { ...base, motivo: 'DIFAL indisponível ou inválido' };

    const faixa = comissaoShopee(p);
    const comissaoPercentualRs = p * faixa.pct;
    const comissaoEfetivaPct = faixa.pct * SHOPEE_FATOR_COMISSAO;
    const comissaoDesconto = comissaoPercentualRs * (1 - SHOPEE_FATOR_COMISSAO);
    const comissaoEfetiva = comissaoPercentualRs * SHOPEE_FATOR_COMISSAO;
    const denominadorFrete = 1 - comissaoEfetivaPct - SHOPEE_COPARTICIPACAO - d;
    if (denominadorFrete <= 0) return { ...base, motivo: 'Parâmetros inválidos para o frete com imposto' };
    const freteComImposto = faixa.fixo / denominadorFrete;
    const impostosRs = p * SHOPEE_IMPOSTOS;
    const difalRs = p * d;
    const liquidoAposFrete = p - freteComImposto;
    if (liquidoAposFrete <= 0) return { ...base, motivo: 'Frete com imposto maior que o preço' };
    const margem = 1 - c / liquidoAposFrete - comissaoEfetivaPct - SHOPEE_IMPOSTOS - d;

    return {
        ...base,
        comissao: faixa.valor, comissaoPct: faixa.pct, comissaoFixa: faixa.fixo,
        comissaoPercentualRs, comissaoDesconto, comissaoEfetiva, comissaoEfetivaPct,
        freteComImposto,
        impostos: SHOPEE_IMPOSTOS, impostosRs,
        difalRs, margem,
    };
}

