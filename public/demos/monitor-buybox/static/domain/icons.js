import { esc } from '../js/core/formatters.js';

export const BRAND_ICONS = {
    ml: {
        label: 'Mercado Livre',
        logo: {
            light: 'static/img/ml/mercado-livre-logo.png',
            dark:  'static/img/ml/mercado-livre-logo.png',
        },
        name: {
            light: 'static/img/ml/mercado-livre-logo.png',
            dark:  'static/img/ml/mercado-livre-logo.png',
        },
    },
    amazon: {
        label: 'Amazon',
        logo: {
            light: 'static/img/amazon/amazon-logo-preto.png',
            dark:  'static/img/amazon/amazon-logo-branco.svg',
        },
        name: {
            light: 'static/img/amazon/amazon-nome-colorido.png',
            dark:  'static/img/amazon/amazon-nome-cinza.png',
        },
    },
    maxco: {
        label: 'Loja Demo',
        logo: {
            light: 'static/demo/marca/monitor-buybox-icon.svg',
            dark:  'static/demo/marca/monitor-buybox-icon.svg',
        },
        name: {
            light: 'static/demo/marca/monitor-buybox-logo.svg',
            dark:  'static/demo/marca/monitor-buybox-logo.svg',
        },
    },
    gocase: { label: 'Loja Demo', logo: { light: 'static/demo/marca/monitor-buybox-icon.svg', dark: 'static/demo/marca/monitor-buybox-icon.svg' }, name: { light: 'static/demo/marca/monitor-buybox-logo.svg', dark: 'static/demo/marca/monitor-buybox-logo.svg' } },
    shopee: {
        label: 'Shopee',
        logo: { light: 'static/img/shopee/shopee_logo.webp', dark: 'static/img/shopee/shopee_logo.webp' },
        name: { light: 'static/img/shopee/shopee_logo.webp', dark: 'static/img/shopee/shopee_logo.webp' },
    },
};

export const MARKET_BRAND = {
    ml: 'ml',
    amz: 'amazon',
    shp: 'shopee',
};

export const ML_SELLER_MARKS = {};

export const GENERAL_ICONS = {
    verified: 'static/img/general/icone-verificado-azul.png',
    externalLink:{
        light: 'static/img/general/link-externo-verde-arredondado.png',
        dark:  'static/img/general/link-externo-claro-arredondado.svg',
    } 
};

export function externalLinkImg(cls = 'external-link-icon', size = null) {
    // Icone quadrado: fixe a dimensão no próprio elemento para manter o
    // padrão mesmo fora das tabelas ou diante de regras CSS mais específicas.
    const dimension = size?.h || '16px';
    const style = ` style="height:${dimension};width:${size?.w || dimension};max-width:${dimension};object-fit:contain;vertical-align:middle"`;
    const title = 'Abrir link externo';
    return `<img class="brand-light ${cls}"${style} src="${GENERAL_ICONS.externalLink.light}" alt="${title}" title="${title}">`
         + `<img class="brand-dark ${cls}"${style}  src="${GENERAL_ICONS.externalLink.dark}" alt="" aria-hidden="true">`;
}


export function marketBrand(mk) {
    return MARKET_BRAND[mk] || mk;
}

/** Gera o estilo inline com o tamanho do ícone, se informado. */
function sizeStyle(size) {
    if (!size) return '';
    const vars = [];
    if (size.h) vars.push(`--icon-h:${size.h}`);
    if (size.w) vars.push(`--icon-w:${size.w}`);
    return vars.length ? ` style="${vars.join(';')}"` : '';
}

export function brandImg(brand, kind = 'logo', { cls = '', alt = '', title = '', size = null } = {}) {
    const set = BRAND_ICONS[brand]?.[kind];
    if (!set) return '';
    const extra = cls ? ` ${cls}` : '';
    const titleAttr = title ? ` title="${esc(title)}"` : '';
    const style = sizeStyle(size);
    return `<img class="brand-icon brand-light${extra}"${style} src="${set.light}" alt="${esc(alt)}"${titleAttr}>`
         + `<img class="brand-icon brand-dark${extra}"${style}  src="${set.dark}" alt="" aria-hidden="true">`;
}

export function brandName(brand, cls = '', size = null) {
    const label = BRAND_ICONS[brand]?.label || brand;
    return brandImg(brand, 'name', { cls, alt: label, title: label, size });
}

export function verifiedImg(cls = 'verified-icon', size = null) {
    return `<img class="${cls}"${sizeStyle(size)} src="${GENERAL_ICONS.verified}" alt="Loja oficial" title="Loja oficial">`;
}



