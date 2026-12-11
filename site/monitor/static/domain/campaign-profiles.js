import { money, num } from '../js/core/formatters.js';
import { promotionStatus } from './promotions.js';

const TZ = 'America/Sao_Paulo';
const DATE_TIME = { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' };
const SUB_TYPES = { FIXED_AMOUNT: 'Valor fixo', FLEXIBLE_PERCENTAGE: 'Percentual flexível' };

const validDate = value => (value && !Number.isNaN(new Date(value).getTime()) ? new Date(value) : null);

const fmtBR = (value, options) => {
    const d = validDate(value);
    return d ? new Intl.DateTimeFormat('pt-BR', { timeZone: TZ, ...options }).format(d) : null;
};

// Dia calendário no fuso de Brasília (YYYY-MM-DD), para contagem de dias sem erro de fuso.
const brDay = value => {
    const d = validDate(value);
    return d ? new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(d) : null;
};

const daysFromToday = value => {
    const day = brDay(value);
    if (!day) return null;
    return Math.round((Date.parse(day) - Date.parse(brDay(new Date()))) / 86400000);
};

const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

/* ------------------------------------------------------------------ *
 * Duração: destaque depende do status da campanha
 * ------------------------------------------------------------------ */
const HEADLINE = {
    candidate: {
        label: 'Aderir até', at: 'deadline_date',
        note: days => days === null ? null
            : days > 0 ? `faltam ${plural(days, 'dia', 'dias')}`
            : days === 0 ? 'último dia' : 'prazo encerrado',
    },
    pending: {
        label: 'Começa', at: 'start_date',
        note: days => days === null ? null
            : days > 0 ? `em ${plural(days, 'dia', 'dias')}`
            : days === 0 ? 'hoje' : null,
    },
    started: {
        label: 'Termina', at: 'end_date',
        note: days => days === null ? null
            : days > 0 ? `em ${plural(days, 'dia', 'dias')}`
            : days === 0 ? 'hoje' : null,
    },
};

export function durationInfo(data) {
    const status = promotionStatus(data);
    const rule = HEADLINE[status];
    const headline = rule && data[rule.at]
        ? {
            label: rule.label,
            value: fmtBR(data[rule.at], DATE_TIME),
            note: rule.note(daysFromToday(data[rule.at])),
        }
        : null;
    return { headline };
}

export function barraDuracao(data) {
    const start = validDate(data.start_date);
    const end = validDate(data.end_date || data.finish_date);
    if (!start || !end || end <= start) return null;

    const span = end - start;
    const pctOf = d => Math.min(100, Math.max(0, (d - start) / span * 100));
    const deadline = validDate(data.deadline_date);
    const deadlineDiffers = deadline && brDay(deadline) !== brDay(end);

    return {
        startLabel: fmtBR(start, DATE_TIME),
        endLabel: fmtBR(end, DATE_TIME),
        progress: pctOf(Date.now()),
        deadline: deadlineDiffers
            ? { pct: pctOf(deadline), label: `Aderir até ${fmtBR(deadline, DATE_TIME)}` }
            : null,
    };
}

/* ------------------------------------------------------------------ *
 * Campos disponíveis. Só entra o que a API trouxe (null não gera linha).
 * ------------------------------------------------------------------ */
const FACT = {
    original: ({ originalPrice: op, c }) =>
        op ? { label: 'Preço original', value: money(op, c) } : null,

    discount: ({ p, price, originalPrice: op }) => {
        const calc = op && price && op > price ? Math.round((1 - price / op) * 100) : null;
        const off = num(p.discount_percentage) ?? calc;
        return off ? { label: 'Desconto', value: `${off}%` } : null;
    },

    financing: ({ p }) => {
        const meli = num(p.meli_percentage), seller = num(p.seller_percentage);
        if (meli === null && seller === null) return null;
        return {
            label: 'Quem financia',
            value: `ML ${meli ?? 0}% · Vendedor ${seller ?? 0}%`,
            note: seller ? 'O desconto do vendedor reduz a margem' : '',
        };
    },

    mlCovered: ({ p, originalPrice: op, c }) => {
        const meli = num(p.meli_percentage);
        return op && meli ? { label: 'Valor coberto pelo ML', value: money(op * meli / 100, c) } : null;
    },

    range: ({ p, c }) => {
        const min = num(p.min_discounted_price), max = num(p.max_discounted_price);
        if (min === null && max === null) return null;
        const value = min !== null && max !== null ? `${money(min, c)} a ${money(max, c)}`
            : min !== null ? `a partir de ${money(min, c)}`
            : `até ${money(max, c)}`;
        return { label: 'Faixa de preço', value };
    },

    suggested: ({ p, c }) => {
        const v = num(p.suggested_discounted_price);
        return v ? { label: 'Preço sugerido', value: money(v, c) } : null;
    },

    subType: ({ p }) =>
        p.sub_type ? { label: 'Tipo de desconto', value: SUB_TYPES[p.sub_type] ?? String(p.sub_type) } : null,

    stock: ({ p }) => {
        if (p.stock == null) return null;
        const value = typeof p.stock === 'object'
            ? [p.stock.min != null ? `mín. ${p.stock.min}` : '', p.stock.max != null ? `máx. ${p.stock.max}` : '']
                .filter(Boolean).join(' · ')
            : String(p.stock);
        return value ? { label: 'Estoque na campanha', value } : null;
    },

    boost: ({ p, c }) => {
        const amount = num(p.discount_meli_boost_amount);
        const pct = num(p.discount_meli_boosted_percentage);
        if (amount === null && pct === null) return null;
        return {
            label: 'Benefício do Mercado Livre',
            value: amount !== null ? money(amount, c) : `${pct}% adicional`,
        };
    },

    finalPrice: ({ p, c }) => {
        const v = num(p.total_price_for_boosted_offer);
        return v ? { label: 'Preço final com benefício', value: money(v, c) } : null;
    },

    topDeal: ({ p, c }) => {
        const v = num(p.top_deal_price);
        return v ? { label: 'Preço Mercado Pontos', value: money(v, c) } : null;
    },

    coupon: ({ p, c }) => {
        const pct = num(p.fixed_percentage), amt = num(p.fixed_amount);
        if (pct === null && amt === null) return null;
        return { label: 'Cupom', value: pct !== null ? `${pct}% de desconto` : money(amt, c) };
    },

    minPurchase: ({ p, c }) => {
        const v = num(p.min_purchase_amount);
        return v ? { label: 'Compra mínima', value: money(v, c) } : null;
    },

    volume: ({ p }) => {
        const buy = num(p.buy_quantity), pay = num(p.pay_quantity);
        if (buy === null || pay === null) return null;
        return {
            label: 'Leve e pague',
            value: `Leve ${buy}, pague ${pay}`,
            note: p.allow_combination === true ? 'Pode combinar itens' : '',
        };
    },

    receives: ({ receives, c }) => receives !== null ? { label: 'Você recebe', value: money(receives, c) } : null,

    payment: ({ p }) => p.payment_method ? { label: 'Forma de pagamento', value: String(p.payment_method) } : null,
};

const FIELDS = {
    BANK:                   ['original', 'discount', 'receives', 'financing', 'mlCovered'],
    DEAL:                   ['original', 'discount', 'receives', 'range', 'suggested', 'boost', 'topDeal', 'financing'],
    SELLER_CAMPAIGN:        ['receives', 'range', 'suggested', 'subType'],
    PRICE_DISCOUNT:         ['original', 'discount', 'receives', 'range', 'suggested', 'boost'],
    LIGHTNING:              ['original', 'discount', 'receives', 'range', 'stock', 'boost'],
    SMART:                  ['original', 'receives', 'financing', 'boost', 'finalPrice'],
    PRICE_MATCHING:         ['original', 'receives', 'financing', 'boost', 'finalPrice', 'range'],
    MARKETPLACE_CAMPAIGN:   ['receives', 'financing', 'boost', 'range'],
    PRE_NEGOTIATED:         ['receives', 'financing', 'boost', 'range'],
    SELLER_COUPON_CAMPAIGN: ['receives', 'coupon', 'minPurchase'],
    VOLUME:                 ['receives', 'volume'],
    DEFAULT:                ['original', 'discount', 'receives', 'range', 'boost'],
};

export function campaignFacts(data, { currency = 'BRL', price = null, originalPrice = null, receives = null } = {}) {
    const type = String(data.type || '').toUpperCase();
    const keys = FIELDS[type] || FIELDS.DEFAULT;
    const ctx = { p: data, c: currency, price, originalPrice, receives };
    return keys.map(key => FACT[key]?.(ctx)).filter(Boolean);
}
