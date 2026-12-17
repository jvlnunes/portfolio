export const skuKey = value => String(value || '').trim().toUpperCase();

// Copia os campos com o prefixo. Com keep=false, zera todos (o card não é da Shopee).
const fieldsWithPrefix = (source, prefix, keep = true) => Object.fromEntries(
    Object.keys(source)
        .filter(k => k.startsWith(prefix))
        .map(k => [k, keep ? source[k] : null])
);

export function splitBySku(items) {
    const idsBySku = new Map();
    for (const item of items) {
        for (const listing of item.ml_listings || []) {
            const sku = skuKey(listing.seller_sku);
            if (!sku) continue;
            if (!idsBySku.has(sku)) idsBySku.set(sku, new Set());
            idsBySku.get(sku).add(String(listing.ml_item_id));
        }
    }

    return items.flatMap(item => {
        const cards = new Map();
        const card = (key, sku) => {
            if (!cards.has(key)) cards.set(key, { key, sku, ml_listings: [], amazon: false, shopee: false });
            return cards.get(key);
        };

        for (const listing of item.ml_listings || []) {
            const sku = skuKey(listing.seller_sku);
            card(sku || `ML:${listing.ml_item_id}`, sku).ml_listings.push(listing);
        }
        if (item.asin) {
            const sku = skuKey(item.amazon_seller_sku);
            card(sku || `AMZ:${item.asin}`, sku).amazon = true;
        }
        if (item.shopee_item_id) {
            const sku = skuKey(item.shopee_sku);
            card(sku || `SHP:${item.shopee_item_id}`, sku).shopee = true;
        }

        return [...cards.values()].map(c => ({
            ...item,
            ...fieldsWithPrefix(item, 'shopee_', c.shopee),
            cardKey: `${item.id}|${c.key}`,
            sku: c.sku,
            all_ml_item_ids: c.sku
                ? [...(idsBySku.get(c.sku) || [])]
                : c.ml_listings.map(l => String(l.ml_item_id)),
            name: c.ml_listings[0]?.title || item.name || item.ml_title || item.amazon_title || item.shopee_title,
            ml_listings: c.ml_listings,
            ml_item_id: null,
            asin: c.amazon ? item.asin : null,
            amazon_seller_sku: c.amazon ? item.amazon_seller_sku : null,
        }));
    });
}

export function belongsToCard(card, listing) {
    if (card.sku) return skuKey(listing.seller_sku) === card.sku;
    return card.ml_listings.some(l => String(l.ml_item_id) === String(listing.ml_item_id));
}

const amazonFields = card => Object.fromEntries(
    Object.entries(card).filter(([k]) => k === 'asin' || k === 'cost' || k.startsWith('amazon_'))
);

export function mergeBySku(cards) {
    const porSku = new Map();
    const out = [];

    for (const card of cards) {
        if (!card.sku) { out.push(card); continue; }

        const atual = porSku.get(card.sku);
        if (!atual) {
            const novo = {
                ...card,
                cardKey: `sku|${card.sku}`,
                productIds: [card.id],
                eans: [card.ean].filter(Boolean),
                ml_listings: [...(card.ml_listings || [])],
                all_ml_item_ids: [...(card.all_ml_item_ids || [])],
            };
            porSku.set(card.sku, novo);
            out.push(novo);
            continue;
        }

        if (!atual.productIds.includes(card.id)) atual.productIds.push(card.id);
        if (card.ean && !atual.eans.includes(card.ean)) atual.eans.push(card.ean);
        atual.ml_listings.push(...(card.ml_listings || []));
        atual.all_ml_item_ids = [...new Set([...atual.all_ml_item_ids, ...(card.all_ml_item_ids || [])])];
        if (card.asin && !atual.asin) Object.assign(atual, amazonFields(card));
        if (card.shopee_item_id && !atual.shopee_item_id) Object.assign(atual, fieldsWithPrefix(card, 'shopee_'));
        atual.name = atual.name || card.name;
        atual.brand = atual.brand || card.brand;
        atual.image_url = atual.image_url || card.image_url;
        atual.responsavel_compras = atual.responsavel_compras || card.responsavel_compras;
        atual.responsavel_comercial = atual.responsavel_comercial || card.responsavel_comercial;
    }
    return out;
}

