import { esc, normStatus } from '../js/core/formatters.js';

export function normalizedSellerName(sellerName) {
    return String(sellerName || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase();
}

export function isMaxcoName(sellerName) {
    return normalizedSellerName(sellerName).startsWith('LOJA DEMO');
}

const BR_STATES = {
    'acre': 'AC', 'alagoas': 'AL', 'amapá': 'AP', 'amazonas': 'AM', 'bahia': 'BA',
    'ceara': 'CE', 'distrito federal': 'DF', 'espirito santo': 'ES', 'goias': 'GO',
    'maranhao': 'MA', 'mato grosso': 'MT', 'mato grosso do sul': 'MS', 'minas gerais': 'MG',
    'para': 'PA', 'paraiba': 'PB', 'parana': 'PR', 'pernambuco': 'PE', 'piaui': 'PI',
    'rio de janeiro': 'RJ', 'rio grande do norte': 'RN', 'rio grande do sul': 'RS',
    'rondonia': 'RO', 'roraima': 'RR', 'santa catarina': 'SC', 'sao paulo': 'SP',
    'sergipe': 'SE', 'tocantins': 'TO',
};

export function brazilStateCode(state, sellerName) {
    if (normalizedSellerName(sellerName).includes('LOJA DEMO CEARA')) return 'CE';
    const value = String(state || '').trim();
    if (!value) return '';
    const code = value.match(/(?:^|[-\s])([A-Z]{2})$/i)?.[1]?.toUpperCase();
    if (code) return code;
    return BR_STATES[value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()] || '';
}

export const LOGISTICS = {
    fulfillment: {
        label: 'Full',
        info: 'O produto fica armazenado no centro de distribuição do Mercado Livre, que cuida de embalagem, envio e atendimento da entrega.',
    },
    cross_docking: {
        label: 'Coleta',
        info: 'O vendedor embala o produto e o Mercado Livre coleta no endereço dele. O pacote passa por um centro de triagem antes de seguir para o comprador.',
    },
    xd_drop_off: {
        label: 'Agência',
        info: 'O vendedor leva o pacote até uma agência ou ponto de postagem credenciado. De lá ele entra na rede do Mercado Livre e segue para o comprador.',
    },
    drop_off: {
        label: 'Correios',
        info: 'O vendedor posta o pacote em uma agência dos Correios convencional para o envio.',
    },
    self_service: {
        label: 'Flex',
        info: 'O próprio vendedor entrega ao comprador, em geral no mesmo dia ou no dia seguinte, dentro da região atendida.',
    },
    not_specified: {
        label: 'Não especificado',
        info: 'Mercado Livre não identificou o tipo de logística do anúncio.',
    },
};

export function logisticsCell(type) {
    if (!type) return '—';
    const l = LOGISTICS[type];
    if (!l) return esc(type);
    return `<span class="logistics-label">${esc(l.label)}</span>` +
        `<button type="button" class="help-btn" data-help="${esc(type)}" aria-label="O que é ${esc(l.label)}?">?</button>`;
}

export function buyboxStatusText(status) {
    switch (normStatus(status)) {
        case 'sharing_first_place': return 'Dividindo 1º lugar';
        case 'winning': return 'Ganhando';
        case 'competing':
        case 'competting': return 'Disputando';
        case 'listed':
        case 'not_listed': return 'Fora da disputa';
        case '': return 'Sem dados';
        default: return String(status);
    }
}

export const BUYBOX_REASONS = {
    no_improvement_price: 'Atingiu preço mínimo',
    item_not_opted_in: 'Não incluído pelo vendedor',
    reputation_limit_reached: 'Reputação baixa no anúncio',
};

export function motivoKey(reason) {
    const lista = Array.isArray(reason) ? reason : [reason];
    return lista.find(r => r && BUYBOX_REASONS[r] !== undefined) || 'outros';
}

export const MOTIVOS_PERDA = [
    { key: 'sem_estoque', label: 'Sem estoque' },
    { key: 'fora_disputa', label: 'Fora da disputa' },
    ...Object.entries(BUYBOX_REASONS).map(([key, label]) => ({ key, label })),
    { key: 'outros', label: 'Outros' },
];

export function categoriaPerda(d) {
    if (d.state === 'sem_estoque') return 'sem_estoque';
    const motivo = motivoKey(d.buyboxReason);
    if (motivo !== 'outros') return motivo;
    return d.state === 'fora_disputa' ? 'fora_disputa' : 'outros';
}

export function buyboxReasonText(reason) {
    if (reason === null || reason === undefined || reason === '') return null;
    const parts = (Array.isArray(reason) ? reason : [reason]).map(r => BUYBOX_REASONS[r] || String(r));
    return parts.join(', ');
}
