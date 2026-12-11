export const $ = selector => document.querySelector(selector);

export const esc = value => String(value ?? '').replace(/[&<>"']/g, character => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
}[character]));

export const num = value => ( value === null || value === undefined || value === '' || isNaN(Number(value)) ) ? null : Number(value);

export const money = (value, currency = 'BRL') => num(value) === null ? '—' : new Intl.NumberFormat('pt-BR', { style: 'currency', currency: currency || 'BRL' }).format(Number(value));

export const number = value => num(value) === null ? '—' : new Intl.NumberFormat('pt-BR').format(Number(value));

export const pct = value => value === null ? '—' : `${(value * 100).toFixed(1).replace('.', ',')}%`;

export const date = value => value ? new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' }).format(new Date(value)) : '—';

export const safeUrl = value => /^https?:\/\//i.test(String(value || '')) ? esc(value) : '';

export const cssVar = name => getComputedStyle(document.documentElement).getPropertyValue(name).trim();

export const normStatus = s => String(s || '').trim().toLowerCase().replace(/[ -]+/g, '_');


