import { esc, money, pct, num } from '../js/core/formatters.js';
import { calcularMargem } from './margin-core.js';
import { appliedCampaignSummary } from './campaign-view.js';

/** Linhas da comparação de preços de um anúncio ML: campanha, listado, price to win e Buy Box. */
export function priceRows(d) {
    if (!d || d.mk !== 'ml') return [];

    const margemEm = preco => preco == null ? null : calcularMargem({ ...d.marginArgs, preco });
    const linha = (key, label, sub, preco) => {
        const p = num(preco);
        if (p === null) return null;
        return { key, label, sub, price: p, cost: num(d.cost), margin: margemEm(p)?.margem ?? null };
    };

    const campanha = appliedCampaignSummary(d);
    return [
        campanha && {
            key: 'campanha', label: 'Preço na campanha', sub: campanha.name,
            price: campanha.price, cost: num(d.cost), margin: campanha.calc?.margem ?? null,
        },
        linha('listado', 'Preço listado', campanha ? 'preço base' : null, d.price),
        linha('ptw', 'Preço para vencer', 'price to win', d.priceToWin),
        linha('buybox', 'Buy Box atual', 'preço do vencedor', d.buyboxPrice),
    ].filter(Boolean);
}

export function priceTableHtml(rows) {
    if (!rows.length) return '<p class="sub">Sem preços para comparar nesta coleta.</p>';
    return `
    <table class="price-table">
        <thead>
            <tr>
                <th>Preço</th>
                <th>Valor</th>
                <th>Margem</th>
            </tr>
        </thead>
        <tbody>
        ${rows.map(r => `
            <tr class="pt-${r.key}">
                <th scope="row">${esc(r.label)}${r.sub ? `<small>${esc(r.sub)}</small>` : ''}</th>
                <td>${money(r.price)}</td>
                <td class="${r.margin !== null && r.margin < 0 ? 'bad' : ''}">${r.margin === null ? '—' : pct(r.margin)}</td>
            </tr>`).join('')}
        </tbody>
    </table>`;
}
