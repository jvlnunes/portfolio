import { esc, money, number, num } from '../js/core/formatters.js';
import { mlOfferUrl, amazonOfferUrl } from './links.js';
import { isMaxcoName, brazilStateCode, logisticsCell } from './marketplace-rules.js';
import { tipAttr, tipHtml } from '../components/seller-tip.js';
import { brandImg, verifiedImg, externalLinkImg, ML_SELLER_MARKS } from './icons.js';

const AMAZON_MAXCO_SELLER_ID = 'A3DEMOLOJA000001';
const AMAZON_SELLER_ID = 'A1ZZFT5FULY4LN';

const ML_REPUTATION = {
    '1_red': 'Vermelha',
    '2_orange': 'Laranja',
    '3_yellow': 'Amarela',
    '4_light_green': 'Verde claro',
    '5_green': 'Verde',
};

const ML_POWER = {
    platinum: 'Platina',
    gold    : 'Ouro',
    silver  : 'Prata',
};

function mlSellerTip(o) {
    return tipHtml('Vendedor', [
        ['Nome', o.seller_name || '—'],
        ['ID', o.seller_id || '—'],
        ['Loja oficial', o.official_store_id ? `Sim (${o.official_store_id})` : 'Não'],
        ['Local', [o.seller_city, o.seller_state].filter(Boolean).join(' · ') || '—'],
        ['Reputação', ML_REPUTATION[o.seller_reputation_level] || o.seller_reputation_level || '—'],
        ['MercadoLíder', o.seller_power_status ? (ML_POWER[o.seller_power_status] || o.seller_power_status) : 'Não'],
        ['Vendas totais', o.seller_transactions != null ? number(o.seller_transactions) : '—'],
    ]);
}

function amazonSellerTip(o) {
    return tipHtml('Vendedor', [
        ['ID', o.seller_id || '—'],
        ['Atendimento', o.is_fulfilled_by_amazon === true ? 'FBA (Amazon)' : o.is_fulfilled_by_amazon === false ? 'FBM (vendedor)' : 'Não informado'],
        ['Prime', o.is_prime ? 'Sim' : 'Não'],
        ['Avaliação', num(o.feedback_rating) === null ? '—' : `${number(o.feedback_rating)}%`],
        ['Nº de avaliações', o.feedback_count == null ? '—' : number(o.feedback_count)],
        ['Condição', o.item_condition || '—'],
    ]);
}

const sellerMark = (brand, cls, size) => brandImg(brand, 'name', {
    cls: `seller-mark ${cls}`, size, alt: '',
});

export function mlRow(o, ctx) {
    const id = String(o.ml_item_id || '');
    const sellerId = String(o.seller_id || '');
    const isSelected = ctx.selectedItemId != null && id === String(ctx.selectedItemId);
    const isMine = isSelected || Boolean(sellerId && ctx.mineSellerIds.has(sellerId)) || isMaxcoName(o.seller_name);
    const url = mlOfferUrl(ctx.productUrl || o.url, ctx.catalogId, id);
    const sellerLabel = isMine
        ? (brazilStateCode(o.seller_state, o.seller_name) || 'Loja Demo')
        : (o.seller_name || o.seller_id || '—');

    const official = ML_SELLER_MARKS[sellerId];

    return {
        position: ctx.position,
        isMine,
        isSelected,
        tone: isSelected ? (ctx.selectedTone ?? null) : null,
        isWinner: ctx.winnerIds.has(id),
        listingHtml: url ? `<a href="${url}" target="_blank" rel="noopener">${externalLinkImg()}</a>` : esc(id || '—'),
        sellerHtml: `${isMine || official ? `<span class="seller-icon" ${tipAttr(mlSellerTip(o))} tabindex="0">`
            + `${isMine ? sellerMark('maxco', 'maxco-mark', { h: '25px', w: '40px' }) : ''}`
            + `${official ? sellerMark(official.brand, official.cls) : ''}</span>` : ''}`
            + `<span class="seller-id" ${tipAttr(mlSellerTip(o))}>${esc(sellerLabel)}</span>`
            + `${o.official_store_id ? verifiedImg('verified-icon', { h: '12px' }) : ''}`,
        listingTypeName: o.listing_type_name || o.listing_type_id,
        priceHtml: money(o.price, ctx.currency),
        freeShippingHtml: o.free_shipping ? 'Sim' : 'Não',
        logisticsHtml: logisticsCell(o.logistic_type),
        mlLiderHtml: o.seller_power_status
            ? esc(ML_POWER[o.seller_power_status] || o.seller_power_status)
            : 'Não',
    };
}

export function amazonRow(o, ctx) {
    const asin = ctx.asin || o.asin || '';
    const sellerId = String(o.seller_id || '');
    const isAmazonSeller = sellerId === String(ctx.amazonSellerId || AMAZON_SELLER_ID);
    const isMaxco = sellerId === AMAZON_MAXCO_SELLER_ID || Boolean(o.is_our_offer && !isAmazonSeller);
    const tip = tipAttr(amazonSellerTip(o));

    const listingUrl = asin ? amazonOfferUrl(asin, o.seller_id) : '';
    const listingHtml = listingUrl
        ? `<a class="offer-link" href="${listingUrl}" target="_blank" rel="noopener">${externalLinkImg('external-link-icon', { h: '16px' })}</a>`
        : '—';

    let sellerHtml;
    if (isMaxco) {
        sellerHtml = `<span class="seller-icon" ${tip} tabindex="0">${sellerMark('maxco', 'maxco-mark', { h: '25px', w: '40px' })}</span>`;
    } else if (isAmazonSeller) {
        sellerHtml = `<span class="seller-icon" ${tip} tabindex="0">${sellerMark('amazon', 'amazon-mark', { h: '25px', w: '40px' })}</span>`;
    } else {
        sellerHtml = `<span class="seller-id" ${tip} tabindex="0">${esc(o.seller_id || '—')}</span>`;
    }

    return {
        position: o.position,
        isMine: isMaxco,
        isSelected: isMaxco,
        tone: isMaxco ? (ctx.selectedTone ?? null) : null,
        isWinner: Boolean(o.is_buybox_winner),
        sellerHtml,
        priceHtml: money(o.item_price),
        shippingHtml: money(o.shipping_price),
        listingHtml,
        fulfillmentHtml: `${o.is_fulfilled_by_amazon === true ? 'FBA' : o.is_fulfilled_by_amazon === false ? 'FBM' : 'Não informado'}${o.is_prime ? ' · Prime' : ''}`,
        feedbackHtml: num(o.feedback_rating) === null
            ? '—'
            : `${number(o.feedback_rating)}% (${number(o.feedback_count)})`,
    };
}

