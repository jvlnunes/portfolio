import { $ } from '../js/core/formatters.js';
import { MARKET_KEYS, ML_KEYS } from '../domain/markets.js';

const LEAF_KEYS = ['amz', ...ML_KEYS, 'shp'];
const NAMES = { amz: 'Amazon', mg: 'ML · MG', es: 'ML · ES', ce: 'ML · CE', shp: 'Shopee' };
const menu = () => $('#marketMenu');
const box = key => menu().querySelector(`input[data-market="${key}"]`);

// Filtro aplicado (o que está valendo na lista) e seleção em andamento no menu.
let applied = new Set(MARKET_KEYS);
let pending = new Set();

const isFull = set => MARKET_KEYS.every(key => set.has(key));

/** Reflete a seleção em andamento nos checkboxes e no botão Aplicar. */
function renderPending() {
    LEAF_KEYS.forEach(key => { box(key).checked = pending.has(key); });

    const mlCount = ML_KEYS.filter(key => pending.has(key)).length;
    const mlParent = box('ml');
    mlParent.checked = mlCount === ML_KEYS.length;
    mlParent.indeterminate = mlCount > 0 && mlCount < ML_KEYS.length;

    box('all').checked = isFull(pending);
    $('#marketApply').disabled = pending.size === 0;
}

/** Abrir zera a seleção em andamento: o usuário escolhe do zero. */
function setMenu(open) {
    if (open) {
        pending = new Set();
        renderPending();
    }
    menu().hidden = !open;
    $('#marketTrigger').setAttribute('aria-expanded', String(open));
}

/**
 * Liga o menu. onChange recebe o Set com os marketplaces aplicados.
 * Nada é aplicado até o clique em "Aplicar".
 */
export function bindMarketFilter(onChange) {
    $('#marketTrigger').addEventListener('click', () => setMenu(menu().hidden));

    menu().addEventListener('change', event => {
        const key = event.target.dataset.market;
        const on = event.target.checked;

        if (key === 'all') {
            pending = on ? new Set(MARKET_KEYS) : new Set();
        } else {
            const targets = key === 'ml' ? ML_KEYS : [key];
            targets.forEach(target => {
                if (on) pending.add(target);
                else pending.delete(target);
            });
        }
        renderPending();
    });

    $('#marketApply').addEventListener('click', () => {
        if (!pending.size) return;
        setMenu(false);
        onChange(new Set(pending));
    });
    $('#marketCancel').addEventListener('click', () => setMenu(false));

    document.addEventListener('click', event => {
        if (!event.target.closest?.('#marketSeg')) setMenu(false);
    });
    document.addEventListener('keydown', event => {
        if (event.key === 'Escape') setMenu(false);
    });
}

/** Atualiza o texto do botão com o filtro aplicado. Não mexe nos checkboxes do menu. */
export function syncMarketFilter(markets) {
    applied = new Set(markets);
    const label = isFull(applied)
        ? 'todos'
        : MARKET_KEYS.filter(key => applied.has(key)).map(key => NAMES[key]).join(', ') || 'nenhum';
    $('#marketSummary').textContent = `Marketplace: ${label}`;
}
