import { money, pct } from '../js/core/formatters.js';
import { tipAttr, tipHtml } from '../components/seller-tip.js';

export const MARGIN_RULES = Object.freeze({
    fatorComissao: 0.9075,
    taxaFixa: 0.1129,
    coparticipacao: 0.0121,
    difalMedio: 0.061,
    taxaPlataformaFixa: 1.0,
});

const FRETE_MOTIVOS = {
    sem_opcoes: 'Frete não retornado pelo Mercado Livre',
    campo_nao_mapeado: 'Campo de frete não reconhecido',
    valor_invalido: 'Valor de frete inválido',
    resposta_invalida: 'Resposta de frete inválida',
    json_invalido: 'Resposta de frete inválida',
    erro_coleta: 'Frete não coletado',
};

const COMISSAO_MOTIVOS = {
    sem_percentual: 'Percentual de comissão ausente',
    resposta_invalida: 'Resposta de comissão inválida',
    valor_invalido: 'Percentual de comissão inválido',
    json_invalido: 'Resposta de comissão inválida',
    erro_coleta: 'Comissão não coletada',
    taxa_shopee_nao_configurada: 'Taxa da Shopee não configurada',
};

export function difalDoItem(source) {
    return source.difal_isento === true ? 0 : MARGIN_RULES.difalMedio;
}

export function calcularMargem({
    preco, custo, comissao, comissaoStatus, comissaoExposure,
    frete, freteStatus, difal, difalIsento, tributacaoNcm,
    rebate = 0, promocoes = [], promocoesStatus, descontoComissao = 0,
}) {
    const R = MARGIN_RULES;
    const valido = valor => valor !== null && valor !== undefined && Number.isFinite(Number(valor));
    const base = {
        preco, custo, comissao, comissaoExposure, frete, difal, difalIsento, tributacaoNcm,
        rebate: valido(rebate) && Number(rebate) > 0 ? Number(rebate) : 0,
        promocoes, promocoesStatus,
        freteCop: null, margem: null, motivo: null,
    };
    const falha = motivo => ({ ...base, motivo });

    if (comissaoStatus && comissaoStatus !== 'ok') {
        return falha(COMISSAO_MOTIVOS[comissaoStatus] || `Comissão indisponível (${comissaoStatus})`);
    }
    if (freteStatus && freteStatus !== 'ok') {
        return falha(FRETE_MOTIVOS[freteStatus] || `Frete indisponível (${freteStatus})`);
    }
    if (!valido(preco) || Number(preco) <= 0) return falha('Preço indisponível');
    if (!valido(custo)) return falha('Custo não encontrado');
    if (Number(custo) < 0) return falha('Rebate maior que o custo');
    if (!valido(comissao) || Number(comissao) < 0 || Number(comissao) > 1) {
        return falha('Comissão não informada ou inválida');
    }
    if (!valido(frete) || Number(frete) < 0) return falha('Frete indisponível');
    if (!valido(difal) || Number(difal) < 0 || Number(difal) > 1) return falha('DIFAL indisponível ou inválido');

    const descontoComissaoValido = valido(descontoComissao) && Number(descontoComissao) >= 0
        ? Number(descontoComissao) : 0;
    const comissaoEfetiva = Math.max(0, Number(comissao) * R.fatorComissao - descontoComissaoValido);
    const denominadorFrete = 1 - comissaoEfetiva - R.coparticipacao - Number(difal);
    if (denominadorFrete <= 0) return falha('Parâmetros inválidos para o frete COP');

    const freteCop = Number(frete) / denominadorFrete;
    const liquido = Number(preco) - R.taxaPlataformaFixa - freteCop;
    if (liquido <= 0) return falha('Taxa fixa e frete COP maiores que o preço');

    const margem = 1 - Number(custo) / liquido - comissaoEfetiva - R.taxaFixa - Number(difal);
    return {
        ...base,
        preco: Number(preco), custo: Number(custo), comissao: Number(comissao),
        frete: Number(frete), difal: Number(difal), freteCop, liquido,
        comissaoEfetiva, descontoComissao: descontoComissaoValido, margem,
    };
}

export function margemTipHtml(calc, titulo = 'Margem') {
    if (!calc || calc.margem === null) {
        return tipHtml(titulo, [['Status', calc?.motivo || 'Margem indisponível']]);
    }

    return tipHtml(titulo, [
        ['Preço · custo', `${money(calc.preco)} · ${money(calc.custo)}`],
        ['Frete marketplace · COP', `${money(calc.frete)} · ${money(calc.freteCop)}`],
        ['Comissão coletada · aplicada', `${pct(calc.comissao)} · ${pct(calc.comissaoEfetiva)}`],
        ...(calc.descontoComissao ? [['Benefício nos custos por venda', money(calc.preco * calc.descontoComissao)]] : []),
        ['Taxa fixa por venda', money(MARGIN_RULES.taxaPlataformaFixa)],
        ['Taxas fixas · DIFAL', `${pct(MARGIN_RULES.taxaFixa)} · ${pct(calc.difal)}${calc.difalIsento ? ' (isento Confaz)' : ' (média)'}`],
        ...(calc.rebate ? [['Rebate no custo', `${money(calc.custo + calc.rebate)} − ${money(calc.rebate)} = ${money(calc.custo)}`]] : []),
        ['Margem estimada', pct(calc.margem)],
        ['Fórmula', '1 − custo ÷ (preço − R$ 1,00 − frete COP) − comissão aplicada − taxas fixas − DIFAL'],
    ]);
}

export function margemHelpBtn(calc, titulo = 'Detalhes da margem') {
    return `<button type="button" class="help-btn margin-help" aria-label="${titulo}" title="Ver memória de cálculo" ${tipAttr(margemTipHtml(calc, titulo))}>?</button>`;
}

export function margemAmazonTipHtml(calc, titulo = 'Margem Amazon') {
    if (!calc || calc.margem === null) {
        return tipHtml(titulo, [['Status', calc?.motivo || 'Margem indisponível']]);
    }
    return tipHtml(titulo, [
        ['Preço · custo', `${money(calc.preco)} · ${money(calc.custo)}`],
        ['Comissão Amazon', pct(calc.comissao)],
        ['Taxas Amazon estimadas', money(calc.taxasAmazon)],
        ['Outros encargos incluídos', money(calc.outrosEncargosAmazon)],
        ['Líquido após taxas Amazon', money(calc.liquido)],
        ['Tributos fixos · DIFAL', `${pct(MARGIN_RULES.taxaFixa)} · ${pct(calc.difal)}${calc.difalIsento ? ' (isento Confaz)' : ' (média)'}`],
        ['Margem estimada', pct(calc.margem)],
        ['Fórmula', '1 − custo ÷ (preço − taxas Amazon) − 11,29% − DIFAL'],
    ]);
}

export function margemAmazonHelpBtn(calc, titulo = 'Detalhes da margem Amazon') {
    return `<button type="button" class="help-btn margin-help" aria-label="${titulo}" title="Ver memória de cálculo" ${tipAttr(margemAmazonTipHtml(calc, titulo))}>?</button>`;
}

export function recebimentoEstimado({ preco, comissao, frete }) {
    if (preco == null || comissao == null || frete == null) return null;
    const [p, c, f] = [Number(preco), Number(comissao), Number(frete)];
    if (![p, c, f].every(Number.isFinite)) return null;
    return p * (1 - c) - f;
}

