import { money } from '../js/core/formatters.js';
import { mostraRebate } from './display-config.js';

export function custoHtml(d) {
    if (!d || d.cost == null) return '—';
    const temRebate = Number(d.rebateUnitario) > 0;
    if (!temRebate) return money(d.cost);

    const original = d.custoOriginal ?? d.cost + d.rebateUnitario;
    if (!mostraRebate(d.mk)) return money(original);

    return `${money(original)} <span class="bad">- ${money(d.rebateUnitario)}</span>`;
}

export function custoCampo(d) {
    if (!d || d.cost == null) return { label: 'Custo', value: '—' };
    const temRebate = Number(d.rebateUnitario) > 0;
    if (temRebate && mostraRebate(d.mk)) {
        return { label: 'Custo com rebate', value: money(d.cost) };
    }
    const original = temRebate ? (d.custoOriginal ?? d.cost + d.rebateUnitario) : d.cost;
    return { label: 'Custo', value: money(original) };
}
