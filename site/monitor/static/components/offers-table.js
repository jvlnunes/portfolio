import { esc } from '../js/core/formatters.js';
import { verifiedImg } from '../domain/icons.js';

const WINNER_MARK = '<span class="winner-crown" title="Vencedor da buybox" aria-label="Vencedor da buybox">👑</span>';

const CELLS = {
    position:     { label: 'Posição',            cell: r => `${r.position == null ? '—' : `${r.position}º`}${r.isWinner ? WINNER_MARK : ''}` },
    listing:      { label: 'Anúncio',            cell: r => r.listingHtml },
    seller:       { label: 'Vendedor',           cell: r => r.sellerHtml },
    listingType:  { label: 'Tipo de anúncio',    cell: r => esc(r.listingTypeName || '—') },
    price:        { label: 'Preço',              cell: r => r.priceHtml },
    freeShipping: { label: 'Frete grátis',       cell: r => r.freeShippingHtml },
    shipping:     { label: 'Frete',              cell: r => r.shippingHtml },
    logistics:    { label: 'Logística',          cell: r => r.logisticsHtml },
    fulfillment:  { label: 'Envio',              cell: r => r.fulfillmentHtml },
    feedback:     { label: 'Avaliação Vendedor', cell: r => r.feedbackHtml },
    mlLider:      { label: 'MercadoLíder'      , cell: r => r.mlLiderHtml },
};

export const ML_COLUMNS = ['position', 'seller', 'mlLider', 'listingType', 'price', 'freeShipping', 'logistics', 'listing'];
export const AMAZON_COLUMNS = ['position', 'seller', 'feedback','price', 'shipping', 'fulfillment', 'listing'];

const rowClass = r => r.isWinner ? 'winner' : '';

const LEGEND = `
    <div class="offers-legend" aria-label="Legenda da tabela">
        <span><span class="legend-crown">👑</span> Vencedor da buybox</span>
        <span>${verifiedImg('verified-icon legend-verified')} Loja oficial</span>
    </div>`;

const CELL_CLASS = {
    seller: 'seller-cell',
};

export function offersTable(columns, rows, emptyText = 'Sem ofertas nesta coleta.') {
    const head = columns.map(key => `<th class="${CELL_CLASS[key] || ''}">${esc(CELLS[key].label)}</th>`).join('');
    const body = rows.length
        ? rows.map(row => `
            <tr class="${rowClass(row)}">
                ${columns.map(key => `<td class="${CELL_CLASS[key] || ''}">${CELLS[key].cell(row)}</td>`).join('')}
            </tr>`).join('')
        : `<tr><td colspan="${columns.length}">${esc(emptyText)}</td></tr>`;

    return `${LEGEND}<div class="table-wrap"><table class="offers">
        <thead><tr>${head}</tr></thead><tbody>${body}</tbody>
    </table></div>`;
}

