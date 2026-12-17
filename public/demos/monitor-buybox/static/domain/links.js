import { esc, safeUrl } from '../js/core/formatters.js';

export function mlOfferUrl(productUrl, catalogId, itemId) {
    if (!itemId) return '';
    try {
        if (productUrl) {
            const canonical = new URL(productUrl);
            if (canonical.pathname.includes('/p/')) {
                canonical.search = '';
                canonical.searchParams.set('pdp_filters', `item_id:${itemId}`);
                return esc(canonical.toString());
            }
        }
    } catch { }
    if (catalogId) {
        const canonical = new URL(`https://www.mercadolivre.com.br/p/${encodeURIComponent(catalogId)}`);
        canonical.searchParams.set('pdp_filters', `item_id:${itemId}`);
        return esc(canonical.toString());
    }
    return safeUrl(productUrl);
}

export function mlBuyboxUrl(catalogId) {
    if (!catalogId) return '';
    return esc(`https://www.mercadolivre.com.br/buybox/p/${encodeURIComponent(catalogId)}/s?`);
}

/** Tela de gerenciamento de anúncios do vendedor, pesquisada pelo SKU. */
export function mlManageUrl(sku) {
    const value = String(sku || '').trim();
    if (!value) return '';
    const url = new URL('https://vendedores.mercadolivre.com.br/anuncios');
    url.searchParams.set('page', '1');
    url.searchParams.set('sort', 'DEFAULT');
    url.searchParams.set('search', value);
    return esc(url.toString());
}

export function amazonOfferUrl(asin, sellerId) {
    if (!asin) return '';
    const url = new URL(`https://www.amazon.com.br/dp/${encodeURIComponent(asin)}`);
    if (sellerId) url.searchParams.set('m', sellerId);
    return esc(url.toString());
}

/** Tela de promoções do anúncio no Mercado Livre, pesquisada pelo ID do item. */
export function mlPromotionsUrl(itemId) {
    const value = String(itemId || '').trim();
    if (!value) return '';
    const url = new URL('https://vendedores.mercadolivre.com.br/anuncios/lista/promos');
    url.searchParams.set('page', '1');
    url.searchParams.set('search', value.toLowerCase());
    return esc(url.toString());
}
