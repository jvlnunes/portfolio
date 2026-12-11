import { money, pct } from '../../js/core/formatters.js';
import { tipAttr, tipHtml } from '../../components/seller-tip.js';
import { SHOPEE_IMPOSTOS, SHOPEE_FATOR_COMISSAO, SHOPEE_COPARTICIPACAO } from './shopee-fees.js';

export function margemShopeeTipHtml(calc, titulo = 'Margem Shopee') {
    if (!calc || calc.margem === null) {
        return tipHtml(titulo, [['Status', calc?.motivo || 'Margem indisponível']]);
    }
    return tipHtml(titulo, [
        ['Preço · custo', `${money(calc.preco)} · ${money(calc.custo)}`],
        ['Comissão percentual', `${pct(calc.comissaoPct)} = ${money(calc.comissaoPercentualRs)}`],
        ['Desconto na comissão percentual', `${pct(1 - SHOPEE_FATOR_COMISSAO)} = −${money(calc.comissaoDesconto)}`],
        ['Comissão efetiva percentual', `${pct(calc.comissaoEfetivaPct)} = ${money(calc.comissaoEfetiva)}`],
        ['Automática · taxa fixa', money(calc.comissaoFixa)],
        ['Frete com imposto', `${money(calc.freteComImposto)} (inclui ${pct(SHOPEE_COPARTICIPACAO)} de coparticipação)`],
        ['Impostos', `${pct(SHOPEE_IMPOSTOS)} = ${money(calc.impostosRs)}`],
        ['DIFAL', `${pct(calc.difal)} = ${money(calc.difalRs)}${calc.difalIsento ? ' (isento Confaz)' : ''}`],
        ['Margem estimada', pct(calc.margem)],
        ['Fórmula', '1 − custo ÷ (preço − frete com imposto) − comissão efetiva percentual − impostos − DIFAL'],
    ]);
}

export function margemShopeeHelpBtn(calc, titulo = 'Detalhes da margem Shopee') {
    return `<button type="button" class="help-btn margin-help" aria-label="${titulo}" title="Ver memória de cálculo" ${tipAttr(margemShopeeTipHtml(calc, titulo))}>?</button>`;
}

