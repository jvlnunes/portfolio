import { num } from '../js/core/formatters.js';
import { microsDe } from './macro-filters.js';
import { STATE_ORDER } from './diagnosis.js';
import { fimDoRebate } from './rebate.js';
import { marketAllowed } from './markets.js';
import { ocultoPorEstoque } from './display-config.js';
import { estoquePorOperacao, estoqueTotal, listingsDoEstoque } from './stock.js';


export const inMarket = (diagnosis, markets) => marketAllowed(diagnosis, markets);

export const NO_PURCHASER = '__nao_especificado__';
const UNLISTED = ['nao_listado'];
const rank = state => STATE_ORDER.indexOf(state);

export function matchesMacro(diagnosis, filters, ref = diagnosis) {
    const macro = filters.stateFilter;
    if (macro === 'all') return ref.state !== 'nao_listado';
    const micros = microsDe(macro, ref, diagnosis);
    if (!micros.length) return false;
    const micro = filters.reasonFilter;
    return !micro || micro === 'all' || micros.includes(micro);
}

export function matchesPurchaser(item, purchaserFilter) {
    if (purchaserFilter === 'all') return true;
    const purchaser = String(item.responsavel_compras || '').trim();
    if (purchaserFilter === NO_PURCHASER) return !purchaser;
    return purchaser === purchaserFilter;
}

export function matchesCommercial(item, commercialFilter) {
    if (commercialFilter === 'all') return true;
    return String(item.responsavel_comercial || '').trim() === commercialFilter;
}

export function matchesQuery(item, query) {
    const q = query.toLowerCase();
    if (!q) return true;
    return [item.name, item.brand, item.ean, item.gtin, item.responsavel_compras, item.responsavel_comercial, item.ml_title,
        item.amazon_title, item.asin, item.ml_item_id, item.amazon_seller_sku, item.sku,
        ...(item.ml_listings || []).flatMap(listing => [listing.ml_item_id, listing.account_code, listing.account_name, listing.seller_sku])]
        .some(value => String(value || '').toLowerCase().includes(q));
}

/**
 * Modo "Por SKU": por marketplace, o anúncio que representa o SKU,
 * isto é, o de pior situação entre os anúncios visíveis.
 * Devolve { [mk]: diagnosis }, com situação e motivo do próprio anúncio.
 */
export function unitRepresentatives(item, filters) {
    const out = {};
    item.listings
        .filter(d => !d.ocultoPorInseridoCatalogo
            && !ocultoPorEstoque(d)
            && inMarket(d, filters.markets) && !(filters.hideUnlisted && UNLISTED.includes(d.state)))
        .forEach(d => {
            if (!out[d.mk] || rank(d.state) < rank(out[d.mk].state)) out[d.mk] = d;
        });
    return out;
}

/** Anúncio que decide a situação para o filtro: ele mesmo, ou o representante do SKU no modo "Por SKU". */
export function referenceFor(diagnosis, item, filters) {
    if (filters.groupBy !== 'sku' || !item) return diagnosis;
    return unitRepresentatives(item, filters)[diagnosis.mk] ?? diagnosis;
}

export function isVisibleListing(diagnosis, filters, item = null) {
    if (ocultoPorEstoque(diagnosis)) return false;
    if (diagnosis.ocultoPorInseridoCatalogo) return false;
    if (filters.hideUnlisted && UNLISTED.includes(diagnosis.state)) return false;
    if (filters.rebateOnly && !(diagnosis.rebateUnitario > 0)) return false;
    const ref = referenceFor(diagnosis, item, filters);
    return inMarket(diagnosis, filters.markets) && matchesMacro(diagnosis, filters, ref);
}

/** Menor fim de rebate entre os anúncios visíveis do item (Infinity se não houver rebate). */
function fimMaisProximoDoRebate(item, filters) {
    const fins = item.listings
        .filter(d => d.rebateUnitario > 0 && isVisibleListing(d, filters, item))
        .map(d => fimDoRebate(d.rebateFim));
    return fins.length ? Math.min(...fins) : Infinity;
}

const compara = (x, y) => (x === y ? 0 : x < y ? -1 : 1);

export function visibleItems(items, filters, sortSpec = 'priority|asc') {
    const [sortBy = 'priority', dir = 'asc'] = String(sortSpec).split('|');

    const relevant = item => item.listings.filter(d => isVisibleListing(d, filters, item));
    const list = items.filter(item => relevant(item).length > 0 &&
        matchesQuery(item, filters.query) && matchesPurchaser(item, filters.purchaserFilter)
        && matchesCommercial(item, filters.commercialFilter));
    const priority  = item => Math.min(...relevant(item).map(d => rank(referenceFor(d, item, filters).state)));
    const maxGap    = item => Math.max(...relevant(item).map(d => d.gap ?? -Infinity));
    const minMargin = item => Math.min(...relevant(item).map(d => d.marginNow ?? Infinity));
    const estoque   = item => estoqueTotal(estoquePorOperacao(listingsDoEstoque(item, filters.markets)));
    const sorters = {
        priority: (a, b) => compara(priority(a), priority(b)) || compara(num(b.ml_sold) ?? 0, num(a.ml_sold) ?? 0),
        margin: (a, b) => compara(minMargin(a), minMargin(b)),
        name: (a, b) => String(a.name || a.ml_title || '').localeCompare(String(b.name || b.ml_title || ''), 'pt-BR'),
        gap: (a, b) => compara(maxGap(a), maxGap(b)),
        rebate: (a, b) => compara(fimMaisProximoDoRebate(a, filters), fimMaisProximoDoRebate(b, filters)),
        stock: (a, b) => compara(estoque(a), estoque(b)) || compara(priority(a), priority(b)),
    };
    const cmp = sorters[sortBy] || sorters.priority;
    const desc = dir === 'desc';
    return list.sort((a, b) => (desc ? cmp(b, a) : cmp(a, b)));
}

