export const MARKET_KEYS = Object.freeze(['amz', 'mg', 'es', 'ce', 'shp']);
export const ML_KEYS = Object.freeze(['mg', 'es', 'ce']);

export function marketAllowed(diagnosis, markets) {
    if (!markets) return true;
    if (diagnosis.mk === 'amz') return markets.has('amz');
    if (diagnosis.mk === 'shp') return markets.has('shp');
    if (diagnosis.mk === 'ml') return markets.has(String(diagnosis.accountCode || 'MG').toLowerCase());
    return false;
}
