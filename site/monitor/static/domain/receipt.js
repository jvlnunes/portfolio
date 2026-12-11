export function recebimentoEstimado({ preco, comissao, frete }) {
    const [p, c, f] = [Number(preco), Number(comissao), Number(frete)];
    if (![p, c, f].every(Number.isFinite)) return null;
    return p * (1 - c) - f;
}
