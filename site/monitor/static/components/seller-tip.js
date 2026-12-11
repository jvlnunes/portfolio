import { esc } from '../js/core/formatters.js';

const tip = document.createElement('div');
tip.className = 'help-tip seller-tip';
tip.setAttribute('role', 'tooltip');
document.body.append(tip);

export function tipAttr(html) {
    return `data-seller-tip="${esc(html)}"`;
}

export function tipHtml(title, rows) {
    return `<strong>${esc(title)}</strong>`
        + rows.map(([label, value]) => `<span>${esc(label)}: <b>${esc(value)}</b></span>`).join('');
}

function show(el) {
    tip.innerHTML = el.dataset.sellerTip;
    tip.style.display = 'block';
    const r = el.getBoundingClientRect();
    const w = tip.offsetWidth, h = tip.offsetHeight;
    const left = Math.max(8, Math.min(innerWidth - w - 8, r.left + r.width / 2 - w / 2));
    const below = r.bottom + 8 + h <= innerHeight;
    tip.style.left = `${left}px`;
    tip.style.top = `${below ? r.bottom + 8 : r.top - h - 8}px`;
}

function hide() {
    tip.style.display = 'none';
}

document.addEventListener('pointerover', e => {
    if (e.pointerType === 'touch') return;
    const el = e.target.closest?.('[data-seller-tip]');
    if (el) show(el);
});
document.addEventListener('pointerout', e => {
    if (e.target.closest?.('[data-seller-tip]')) hide();
});
document.addEventListener('focusin', e => {
    const el = e.target.closest?.('[data-seller-tip]');
    if (el) show(el);
});
document.addEventListener('focusout', e => {
    if (e.target.closest?.('[data-seller-tip]')) hide();
});

