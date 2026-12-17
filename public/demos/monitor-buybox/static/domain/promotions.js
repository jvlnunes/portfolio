export function promotionStatus(promotion) {
    return String(promotion?.status?.id || promotion?.status || '').trim().toLowerCase();
}

export function promotionsOfStatus(promotions, statuses) {
    const accepted = new Set(statuses);
    return (promotions || []).filter(promotion => accepted.has(promotionStatus(promotion)));
}

export function promotionLabel(promotion) {
    const status = promotionStatus(promotion);
    return ({
        active: 'Ativa', started: 'Ativa', candidate: 'Disponível',
        programmed: 'Programada', pending: 'Programada', inactive: 'Inativa',
        finished: 'Encerrada',
    })[status] || status || 'Status não informado';
}

export const TYPE_LABELS = Object.freeze({
    BANK: 'Desconto no PIX',
    DEAL: 'Campanha tradicional',
    SELLER_CAMPAIGN: 'Campanha do vendedor',
    PRICE_DISCOUNT: 'Desconto individual',
    LIGHTNING: 'Oferta relâmpago',
    SMART: 'Campanha SMART',
    PRICE_MATCHING: 'Preço competitivo',
    MARKETPLACE_CAMPAIGN: 'Campanha cofinanciada',
    PRE_NEGOTIATED: 'Desconto pré-acordado',
    VOLUME: 'Desconto por quantidade',
    DOD: 'Oferta do dia',
    UNHEALTHY_STOCK: 'Liquidação de estoque Full',
    SELLER_COUPON_CAMPAIGN: 'Cupom do vendedor',
});

