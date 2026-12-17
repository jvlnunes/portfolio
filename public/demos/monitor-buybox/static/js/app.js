import { Api } from './api.js';
import { bindEvents } from './events.js';
import { classify } from '../domain/diagnosis.js';
import { MARKET_KEYS } from '../domain/markets.js';
import { medir, medirAsync } from './core/perf.js';
import { applyTheme } from '../components/theme.js';
import { $, date, esc, money } from './core/formatters.js';
import { renderDashboard } from '../components/dashboard.js';
import { splitBySku, mergeBySku } from '../domain/sku-cards.js';
import { bindMarketFilter } from '../components/market-filter.js';
import { createProductModal } from '../components/product-modal.js';
import { orderedSelect, refreshOrderedSelect } from '../components/ordered-select.js';
import { bindChartInteractions } from '../components/charts/index.js';

bindChartInteractions();

let AMAZON_SELLER_ID = 'A1ZZFT5FULY4LN';

let items = [], fees = { mercado_livre: 0, amazon: 0 }, costsAvailable = true;
let stateFilter = 'all', markets = new Set(MARKET_KEYS), query = '', page = 0, reasonFilter = 'all', rebateOnly = false;
let purchaserFilter = 'all';
let commercialFilter = 'all';

const DISPLAY_SETTINGS_KEY = 'dashboard-display-settings';
function readDisplaySettings() {
    try {
        const saved = JSON.parse(localStorage.getItem(DISPLAY_SETTINGS_KEY) || '{}');
        return {
            groupBy: saved.groupBy === 'sku' ? 'sku' : 'anuncio',
            sortBy: ['priority', 'gap', 'margin', 'name', 'rebate', 'stock'].includes(saved.sortBy) ? saved.sortBy : 'priority',
            pageSize: [12, 24, 48].includes(Number(saved.pageSize)) ? Number(saved.pageSize) : 12,
            viewMode: saved.viewMode === 'list' || (!saved.viewMode && localStorage.getItem('dashboard-view-mode') === 'list') ? 'list' : 'cards',
            showPurchaser: typeof saved.showPurchaser === 'boolean' ? saved.showPurchaser : localStorage.getItem('show-purchaser') === 'true',
            hideUnlisted: typeof saved.hideUnlisted === 'boolean' ? saved.hideUnlisted : true,
            sortDir: saved.sortDir === 'desc' ? 'desc' : 'asc',
        };
    } catch { return { sortBy: 'priority', sortDir: 'asc', pageSize: 12, viewMode: 'cards', showPurchaser: false, hideUnlisted: true, groupBy: 'anuncio' }; }
}
const displaySettings = readDisplaySettings();
let { sortBy, sortDir, pageSize, viewMode, showPurchaser, hideUnlisted, groupBy } = displaySettings;
let updateCheckInFlight = false;
const UPDATE_CHECK_INTERVAL_MS = 30000;

function currentFilters() { return { markets, stateFilter, query, purchaserFilter, commercialFilter, hideUnlisted, reasonFilter, groupBy, rebateOnly }; }

function saveDisplaySettings() {
    try { localStorage.setItem(DISPLAY_SETTINGS_KEY, JSON.stringify({ sortBy, sortDir, pageSize, viewMode, showPurchaser, hideUnlisted, groupBy })) } catch { }
}

function setViewMode(mode) {
    viewMode = mode === 'list' ? 'list' : 'cards';
    saveDisplaySettings();
    render();
}

function setGroupBy(mode) {
    groupBy = mode === 'sku' ? 'sku' : 'anuncio';
    stateFilter = 'all';
    reasonFilter = 'all';
    page = 0;
    saveDisplaySettings();
    render();
}

function render() {
    renderDashboard({
        items, filters: currentFilters(), page, pageSize, viewMode, showPurchaser, sortBy: `${sortBy}|${sortDir}`, costsAvailable,
        onStateChange: nextState => { stateFilter = nextState; reasonFilter = 'all'; page = 0; render(); },
        onReasonChange: reason => { reasonFilter = reason; page = 0; render(); },
        onClearFilters: () => {
            stateFilter = 'all'; markets = new Set(MARKET_KEYS); query = ''; purchaserFilter = 'all'; commercialFilter = 'all'; page = 0; reasonFilter = 'all';
            rebateOnly = false; $('#rebateOnly').checked = false;
            render();
        },
        onOpenProduct: openProduct,
        onPageChange: nextPage => { page = nextPage; render(); },
    });
}

function toast(message) {
    const t = $('#toast');
    t.textContent = message; t.style.display = 'block';
    setTimeout(() => t.style.display = 'none', 3500);
}

function syncDisplayControls() {
    const sortEl = $('#sort');
    sortEl.value = sortBy;
    sortEl.dataset.dir = sortDir;
    refreshOrderedSelect(sortEl);
    $('#pageSize').value = String(pageSize);
    $('#showPurchaser').checked = showPurchaser;
    $('#hideUnlisted').checked = hideUnlisted;
    $('#viewCards').setAttribute('aria-pressed', String(viewMode === 'cards'));
    $('#viewList').setAttribute('aria-pressed', String(viewMode === 'list'));
}

const { openProduct, closeModal } = createProductModal({
    Api,
    getItems: () => items,
    getMarkets: () => markets,
    getAmazonSellerId: () => AMAZON_SELLER_ID,
    getHideUnlisted: () => hideUnlisted,
    toast,
});

const IMPORT_NOTICE_KEY = 'last-import-notice';

/** Avisos de catálogos bloqueados pela política do ML: operacionais, não são exibidos ao usuário. */
const AVISO_OCULTO = /catálogos? bloqueadas? pela política do Mercado Livre/i;

function avisoVisivel(avisos) {
    if (!avisos) return null;
    const restantes = String(avisos)
        .split(';')
        .map(parte => parte.trim())
        .filter(parte => parte && !AVISO_OCULTO.test(parte));
    return restantes.length ? restantes.join('; ') : null;
}

const SEEN_RUNS_KEY = 'seen-import-runs';

function readSeenRuns() {
    try { return JSON.parse(localStorage.getItem(SEEN_RUNS_KEY) || '[]') }
    catch { return [] }
}

function markRunSeen(id) {
    const seen = readSeenRuns().filter(x => x !== id);
    seen.unshift(id);
    try { localStorage.setItem(SEEN_RUNS_KEY, JSON.stringify(seen.slice(0, 30))) } catch { }
}

let lastImport = readLastImport();

function readLastImport() {
    try { return JSON.parse(localStorage.getItem(IMPORT_NOTICE_KEY) || 'null'); }
    catch { return null; }
}

function saveLastImport() {
    try { localStorage.setItem(IMPORT_NOTICE_KEY, JSON.stringify(lastImport)); } catch { }
}

function runLabel(run) {
    if (run.marketplace === 'amazon') return 'Amazon';
    if (run.marketplace === 'shopee') return 'Shopee';
    if (run.marketplace === 'mercado_livre') {
        return `Mercado Livre${run.account_code && run.account_code !== 'all' ? ` · ${run.account_code}` : ''}`;
    }
    return 'Marketplaces';
}

function noticeFromRun(run) {
    const label = runLabel(run);
    const avisos = avisoVisivel(run.avisos);
    if (run.status === 'completed') {
        return { id: run.id, ok: true, read: false, avisos, relatorio: run.relatorio ?? null,
            title: `${label} · importação concluída`,
            detail: date(run.finished_at) };
    }
    return { id: run.id, ok: false, read: false, avisos, relatorio: run.relatorio ?? null,
        title: 'Erro na importação dos dados',
        detail: `${label} · ${date(run.finished_at)}. Aguarde a próxima importação.` };
}

function findReportCard(group) {
    const listingIds = new Set(group.products.map(product => String(product.ml_item_id)));
    const productIds = new Set(group.products.map(product => String(product.product_id || '')));
    return items.find(item =>
        (group.sku && String(item.sku || '').trim().toUpperCase() === group.sku.toUpperCase())
        || (item.productIds || []).some(id => productIds.has(String(id)))
        || productIds.has(String(item.id))
        || (item.mlListings || []).some(listing => listingIds.has(String(listing.mlItemId))));
}

function groupReportProducts(rows = []) {
    const groups = new Map();
    rows.forEach(product => {
        const sku = String(product.seller_sku || '').trim();
        const key = sku ? `sku:${sku.toUpperCase()}` : product.product_id
            ? `product:${product.product_id}` : `listing:${product.ml_item_id}`;
        if (!groups.has(key)) groups.set(key, { key, sku, products: [] });
        groups.get(key).products.push(product);
    });
    return [...groups.values()].map(group => {
        const card = findReportCard(group);
        return {
            ...group,
            name: card?.name || group.products[0]?.title || 'Produto sem nome',
            image: card?.image_url || card?.ml_image_url || card?.amazon_image_url
                || group.products.find(product => product.listing_image_url)?.listing_image_url || '',
            cardKey: card?.cardKey,
        };
    });
}

function renderNotifications() {
    const savedProducts = lastImport?.relatorio?.produtos;
    const healthProducts = groupReportProducts(Array.isArray(savedProducts) ? savedProducts : savedProducts?.saude || []);
    const importNaoLido = Boolean(lastImport && !lastImport.read);
    $('#notificationBadge').hidden = !importNaoLido;
    $('#notificationBadge').textContent = importNaoLido ? '1' : '0';

    $('#notificationCount').textContent = `${healthProducts.length} ${healthProducts.length === 1 ? 'produto' : 'produtos'}`;

    const perigo = Boolean(lastImport && (!lastImport.ok || lastImport.pendingRefresh));
    const importacao = lastImport ? `
        <li class="notification-item${importNaoLido ? ' is-unread' : ''}${lastImport.ok ? '' : ' is-error'}${lastImport.relatorio ? ' is-clickable' : ''}"${lastImport.relatorio ? ' data-open-report="import"' : ''}>
            <span class="notification-title">${perigo ? '<span class="notification-icon" aria-hidden="true">!</span>' : ''}${esc(lastImport.title)}</span>
            <span>${esc(lastImport.detail)}</span>
            ${lastImport.relatorio ? `<span class="health-low-count"><b>${lastImport.relatorio.saude}</b> anúncios com reputação baixa</span>` : ''}
            ${lastImport.avisos ? `<span class="notification-title">⚠ ${esc(lastImport.avisos)}</span>` : ''}
            ${lastImport.pendingRefresh ? '<button type="button" class="notification-product" data-report="refresh">Atualizar painel agora</button>' : ''}
        </li>` : '';
    $('#notificationList').innerHTML = importacao
        || '<li class="notification-empty">Nenhuma notificação.</li>';
}

function markNotificationsRead() {
    if (lastImport) { lastImport.read = true; saveLastImport(); }
    renderNotifications();
}

/** Ordena as opções de responsável em ordem alfabética, mantendo "Todos" no topo. */
function ordenarOpcoes(select) {
    const atual = select.value;
    const todos = [...select.options].filter(o => o.value === 'all');
    const outras = [...select.options].filter(o => o.value !== 'all')
        .sort((a, b) => a.text.localeCompare(b.text, 'pt-BR'));
    select.replaceChildren(...todos, ...outras);
    select.value = atual;
}

function openImportReport(report) {
    const savedProducts = report?.produtos;
    const produtos = Array.isArray(savedProducts) ? savedProducts : savedProducts?.saude || [];
    const grupos = groupReportProducts(produtos);
    const renderRows = () => grupos.length ? grupos.map((group, index) => `
            <li class="health-report-row" role="button" tabindex="0" data-report-product="${index}">
                ${group.image ? `<img class="health-report-image" src="${esc(group.image)}" alt="" loading="lazy">` : '<span class="health-report-image-placeholder" aria-hidden="true"></span>'}
                <div class="health-report-info">
                    <strong>${esc(group.name)}</strong>
                    <span>${group.products.map(item => `${esc(item.account_name || `Mercado Livre · ${item.account_code}`)} · ${esc(item.ml_item_id)} · estoque ${esc(item.available_quantity ?? '—')} · preço ${money(item.price)}`).join('<br>')}</span>
                </div>
            </li>`).join('')
        : '<li class="notification-empty">Nenhum produto com saúde baixa nesta importação.</li>';
    $('#overlay').classList.add('open');
    $('#drawer').innerHTML = `
        <div class="modal-head"><div class="grow"><h1>Relatório da importação:</h1></div>
        <button class="close" id="close" type="button" aria-label="Fechar">x</button></div>
        <h3>Anúncios com Reputação baixa:</h3>
        <ul class="buybox-report-list">${renderRows()}</ul>`;
    $('#drawer').focus();
    $('#close').onclick = closeModal;
    const openReportProduct = row => {
        const group = grupos[Number(row.dataset.reportProduct)];
        const card = group && findReportCard(group);
        if (!card?.cardKey) {
            toast('Este produto não está disponível no painel agora. Atualize os dados e tente novamente.');
            return;
        }
        closeModal();
        openProduct(card.cardKey);
    };
    $('#drawer').querySelectorAll('[data-report-product]').forEach(row => row.addEventListener('click', () => openReportProduct(row)));
    $('#drawer').addEventListener('keydown', event => {
        if (event.target.matches('[data-report-product]') && ['Enter', ' '].includes(event.key)) {
            event.preventDefault();
            openReportProduct(event.target);
        }
    });
}

async function load() {
    $('#cards').innerHTML = '<div class="loading">Carregando diagnóstico…</div>';
    try {
        const data = await medirAsync('rede + json /diagnostico', () => Api.getDiagnosis());
        items = data.items; fees = data.fees; costsAvailable = data.costs_available;
        const purchaserSelect = $('#purchaserFilter');
        const previousPurchaser = purchaserFilter;
        const purchasers = [...new Set(items.map(i => String(i.responsavel_compras || '').trim()).filter(Boolean))]
            .sort((a, b) => a.localeCompare(b, 'pt-BR'));
        purchaserSelect.innerHTML = '<option value="all">Todos</option>' + purchasers.map(name => `<option value="${esc(name)}">${esc(name)}</option>`).join('');
        purchaserFilter = purchasers.includes(previousPurchaser) ? previousPurchaser : 'all';
        purchaserSelect.value = purchaserFilter;
        const commercialSelect = $('#commercialFilter');
        const previousCommercial = commercialFilter;
        const commercials = [...new Set(items.map(i => String(i.responsavel_comercial || '').trim()).filter(Boolean))]
            .sort((a, b) => a.localeCompare(b, 'pt-BR'));
        commercialSelect.innerHTML = '<option value="all">Todos</option>' + commercials.map(name => `<option value="${esc(name)}">${esc(name)}</option>`).join('');
        commercialFilter = commercials.includes(previousCommercial) ? previousCommercial : 'all';
        commercialSelect.value = commercialFilter;
        AMAZON_SELLER_ID = data.amazon_seller_id || AMAZON_SELLER_ID;
        items = mergeBySku(splitBySku(data.items));
        const amzResumo = await Api.getAmazonResumo().catch(() => ({}));
        items.forEach(item => {
            if (!item.asin) return;
            const sku = String(item.amazon_seller_sku || '').trim().toUpperCase();
            item.amazon_margem = sku ? (amzResumo[sku] ?? null) : null;
        });
        items = medir('classify', () => classify(items, fees));
        renderNotifications();
        const last = items.map(i => i.ml_collected_at || i.amazon_collected_at).filter(Boolean).sort().pop();
        $('#lastRun').textContent = last ? `Última coleta ${date(last)}` : 'Sem coleta';
        $('#apiDot').className = 'dot ok';
        // render();
        medir('render', () => render());
        return true;
    } catch (e) {
        $('#lastRun').textContent = 'API indisponível';
        $('#apiDot').className = 'dot off';
        $('#cards').innerHTML = `<div class="error">${esc(e.message)}. Confira a conexão com o banco e se o schema foi aplicado.</div>`;
        toast(e.message);
        return false;
    }
}

async function hardRefresh() {
    if (lastImport) { lastImport.pendingRefresh = false; saveLastImport(); }
    try {
        if ('caches' in window) {
            await Promise.all((await caches.keys()).map(key => caches.delete(key)));
        }
        if ('serviceWorker' in navigator) {
            await Promise.all((await navigator.serviceWorker.getRegistrations()).map(r => r.unregister()));
        }
    } catch { }
    const url = new URL(location.href);
    url.searchParams.set('_hard', Date.now().toString());
    location.replace(url.toString());
}

function openNotificationPanel() {
    $('#notificationPanel').hidden = false;
    $('#notificationToggle').setAttribute('aria-expanded', 'true');
}

function dismissUpdateAlert() {
    $('#updateAlert').hidden = true;
    openNotificationPanel();
    renderNotifications();
}

async function syncLatestRun() {
    if (updateCheckInFlight) return;
    updateCheckInFlight = true;
    try {
        const run = await Api.getLatestUpdate();
        if (!run) return;

        const seen = readSeenRuns();
        if (!lastImport && !seen.length) {
            // Primeira visita neste navegador: registra a importação atual sem avisar.
            markRunSeen(run.id);
            lastImport = { ...noticeFromRun(run), read: true };
            saveLastImport();
            return;
        }
        if (run.id === lastImport?.id || seen.includes(run.id)) return;

        markRunSeen(run.id);
        lastImport = { ...noticeFromRun(run), pendingRefresh: run.status === 'completed' };
        saveLastImport();
        renderNotifications();

        if (run.status === 'completed') {
            const comAvisos = avisoVisivel(run.avisos) ? ' Há avisos na importação.' : '';
            $('#updateAlertText').textContent =
                `${runLabel(run)} · importação concluída em ${date(run.finished_at)}.${comAvisos} Atualize para carregar os dados.`;
            $('#updateAlert').hidden = false;
        }
    } catch { /* A próxima verificação tentará novamente. */ }
    finally { updateCheckInFlight = false; }
}

bindEvents({
    onSortChange: (value, dir) => { sortBy = value; sortDir = dir === 'desc' ? 'desc' : 'asc'; saveDisplaySettings(); page = 0; render(); },
    onQueryChange: value => { query = value; page = 0; render(); },
    onPageSizeChange: value => { pageSize = value; saveDisplaySettings(); page = 0; render(); },
    onShowPurchaserChange: value => {
        showPurchaser = value;
        saveDisplaySettings();
        render();
    },
    onViewChange: setViewMode,
    onCloseModal: closeModal,
    onRefresh: hardRefresh,
    onDismissUpdate: dismissUpdateAlert,
    onThemeChange: () => applyTheme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark', true),
    onSystemThemeChange: event => {
        try { if (localStorage.getItem('theme')) return } catch { }
        applyTheme(event.matches ? 'dark' : 'light');
    },
    isModalOpen: () => $('#overlay').classList.contains('open'),
    onHideUnlistedChange: value => {
        hideUnlisted = value;
        if (value && reasonFilter === 'nao_listado') reasonFilter = 'all';
        saveDisplaySettings();
        page = 0;
        render();
    },
    onGroupByChange: setGroupBy,
    onRebateOnlyChange: value => { rebateOnly = value; page = 0; render(); },
    onPurchaserChange: value => { purchaserFilter = value; page = 0; render(); },
    onCommercialChange: value => { commercialFilter = value; page = 0; render(); },
});
bindMarketFilter(value => { markets = value; page = 0; render(); });
applyTheme(document.documentElement.dataset.theme || 'light');
orderedSelect($('#sort'));
syncDisplayControls();

$('#notificationToggle').addEventListener('click', () => {
    const panel = $('#notificationPanel');
    if (panel.hidden) {
        openNotificationPanel();
        markNotificationsRead();
    } else {
        panel.hidden = true;
        $('#notificationToggle').setAttribute('aria-expanded', 'false');
    }
});
$('#markNotificationsRead').addEventListener('click', markNotificationsRead);
$('#notificationList').addEventListener('click', event => {
    if (event.target.closest('[data-report="refresh"]')) {
        hardRefresh();
        return;
    }
    if (event.target.closest('[data-open-report="import"]')) {
        $('#notificationPanel').hidden = true;
        $('#notificationToggle').setAttribute('aria-expanded', 'false');
        markNotificationsRead();
        openImportReport(lastImport?.relatorio);
    }
});
document.addEventListener('click', event => {
    if (event.target.closest?.('.notification-wrap, #updateAlert')) return;
    $('#notificationPanel').hidden = true;
    $('#notificationToggle').setAttribute('aria-expanded', 'false');
});

document.addEventListener('click', event => {
    if (!event.target.closest('.notification-wrap')) {
        $('#notificationPanel').hidden = true;
        $('#notificationToggle').setAttribute('aria-expanded', 'false');
    }
});

syncLatestRun().finally(load);
setInterval(syncLatestRun, UPDATE_CHECK_INTERVAL_MS);

