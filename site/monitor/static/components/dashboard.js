import { $, esc, money, number, pct } from '../js/core/formatters.js';

import { custoHtml } from '../domain/cost-display.js';
import { custoCampo } from '../domain/cost-display.js';
import { MARKET_KEYS } from '../domain/markets.js';
import { rebateBadges } from '../domain/rebate.js';
import { margemAmazonHelpBtn, margemHelpBtn } from '../domain/margin-core.js';
import { ocultoPorEstoque } from '../domain/display-config.js';
import { brandImg, marketBrand } from '../domain/icons.js';
import { categoriaPerda, MOTIVOS_PERDA } from '../domain/marketplace-rules.js';
import { appliedCampaignSummary, campaignChip } from '../domain/campaign-view.js';
import { MACROS, MACRO_ORDER, MICROS, microsDe, pertenceAoMacro } from '../domain/macro-filters.js';
import { STATES, STATE_ORDER, SUBESTADOS_DO_GRUPO, estadoPertence, rotuloFiltro } from '../domain/diagnosis.js';
import { inMarket, isVisibleListing, matchesPurchaser, matchesQuery, unitRepresentatives, visibleItems } from '../domain/filters.js';


import { estoquePorOperacao, listingsDoEstoque, formatarEstoque } from '../domain/stock.js';

const NAO_LISTADOS = ['nao_listado'];

function imageOf(item) { return item.image_url || item.ml_image_url || item.amazon_image_url || '' }
const nameOf = item => item.name || item.ml_title || item.amazon_title || 'Produto sem nome';
function skuOf(item) {
    const skus = [...(item.mlListings || []).map(listing => listing.sellerSku), item.amz?.sellerSku, item.shp?.sellerSku];
    return [...new Set(skus.map(sku => String(sku || '').trim()).filter(Boolean))].join(' / ');
}

function listingTypeLabel(diagnosis) {
    if (diagnosis.mk !== 'ml') return '';
    const type = String(diagnosis.mlListingType || '').trim().toLowerCase();
    if (['gold_special', 'clássico', 'classico', 'classic'].includes(type)) return 'Clássico';
    if (['gold_pro', 'premium'].includes(type)) return 'Premium';
    return diagnosis.mlListingType || '';
}

function campaignBadge(diagnosis) {
    if (diagnosis.mk !== 'ml') return '';
    if (!diagnosis.promocoesStatus) {
        return '<span class="badge s-none" title="Atualize a coleta para consultar campanhas">Campanhas aguardam coleta</span>';
    }
    if (diagnosis.promocoesStatus && diagnosis.promocoesStatus !== 'ok') {
        return '<span class="badge s-none" title="Não foi possível consultar as campanhas">Campanhas sem consulta</span>';
    }
    return campaignChip(diagnosis.promocoes, diagnosis.promocoesCandidatas);
}

function shopeeListingRow(d) {
    const title = 'Shopee · ES';
    const margem = d.marginDetail?.now?.margem;

    return `
        <div class="listing">
            ${brandImg('shopee', 'logo', { cls: 'market-icon shp', alt: title, title })}
            <div class="listing-main">            
                <span class="listing-market">${esc(title)}</span>
                <p class="listing-margin">
                    ${margem == null ? 'Margem indisponível' : `Margem <b>${pct(margem)}</b>`}
                </p>
            </div>
            <div class="listing-side">
                <span class="price">${money(d.price)}</span>
            </div>
        </div>`;
}

const NOME_ENVIO_AMZ = { 'fba-onsite': 'FBA Onsite', dba: 'DBA' };

/** Margem formatada; vermelha se negativa; traço com o motivo no tooltip se indisponível. */
function margemHtml(valor, motivo = '') {
    if (valor === null || valor === undefined) {
        return `<span class="lm-na"${motivo ? ` title="${esc(motivo)}"` : ''}>—</span>`;
    }
    return `<span class="${valor < 0 ? 'bad' : ''}">${pct(valor)}</span>`;
}

/** Uma célula da grade: rótulo pequeno em cima, valor embaixo. */
const metrica = (rotulo, valor, { help = '', nota = '' } = {}) => `
    <div class="lm-item">
        <span class="lm-label">${esc(rotulo)}</span>
        <b class="lm-value">${valor}${help}</b>
        ${nota ? `<small class="lm-note">${esc(nota)}</small>` : ''}
    </div>`;

function metricasMl(d, activeCampaign) {
    const margemAtual = activeCampaign ? activeCampaign.calc?.margem ?? null : d.marginNow;
    const motivoAtual = (activeCampaign?.calc || d.marginDetail?.now)?.motivo;
    const helpAtual = margemHelpBtn(
        activeCampaign?.calc || d.marginDetail?.now,
        activeCampaign ? 'Memória da margem na campanha' : 'Memória da margem hoje',
    );

    const itens = [
        metrica(activeCampaign ? 'Margem na campanha' : 'Margem atual',
            margemHtml(margemAtual, motivoAtual), { help: helpAtual }),
    ];

    const semDisputa = d.state === 'nao_listado_ativo' || d.state === 'ganhando';
    if (!semDisputa) {
        const alvo = d.priceToWin;
        itens.push(
            metrica('Preço alvo', alvo != null ? money(alvo) : '—'),
            metrica('Margem no alvo', margemHtml(d.marginTarget, d.marginDetail?.target?.motivo), {
                help: d.target !== null ? margemHelpBtn(d.marginDetail?.target, 'Memória da margem no alvo') : '',
            }),
        );
    }
    return itens.join('');
}

function metricasAmazon(d) {
    const a = d.amazonMargem;
    const bb = a?.buybox;
    const envio = NOME_ENVIO_AMZ[a?.tipo_em_uso];
    const itens = [
        metrica('Margem listado', margemHtml(a?.margem, a?.motivo), { nota: envio || '' }),
    ];
    if (bb?.preco != null) {
        itens.push(
            metrica('Preço Buy Box', money(bb.preco)),
            metrica('FBA Onsite', margemHtml(bb.possibilidades?.['fba-onsite']?.margem,
                bb.possibilidades?.['fba-onsite']?.motivo)),
            metrica('DBA', margemHtml(bb.possibilidades?.dba?.margem, bb.possibilidades?.dba?.motivo)),
        );
    }
    return itens.join('');
}

function listingRow(diagnosis, item) {
    if (diagnosis.mk === 'shp') return shopeeListingRow(diagnosis);
    const accountLabel = diagnosis.mk === 'ml' ? diagnosis.accountName : 'Amazon';
    const typeLabel = listingTypeLabel(diagnosis);
    const title = typeLabel ? `${accountLabel} · ${typeLabel}` : accountLabel;

    const activeCampaign = diagnosis.mk === 'ml' ? appliedCampaignSummary(diagnosis) : null;
    const metricas = diagnosis.mk === 'ml'
        ? metricasMl(diagnosis, activeCampaign)
        : metricasAmazon(diagnosis);

    return `
        <div class="listing">
            ${brandImg(marketBrand(diagnosis.mk), 'logo', { cls: `market-icon ${diagnosis.mk}`, alt: title, title })}
            <div class="listing-main">
                <span class="listing-market">${esc(title)}</span>
                <span class="badge ${STATES[diagnosis.state].cls}">${STATES[diagnosis.state].short}</span>
                ${campaignBadge(diagnosis)}
                <div class="lm-grid">${metricas}</div>
            </div>
            <div class="listing-side">
                <span class="price">${money(activeCampaign?.price ?? diagnosis.price, diagnosis.mk === 'ml' ? item.ml_currency : 'BRL')}</span>
            </div>
        </div>`;
}

function estoqueInline(item, filters) {
    const porOperacao = estoquePorOperacao(listingsDoEstoque(item, filters.markets));
    if (!porOperacao.size) return '';
    return [...porOperacao].map(([op, qtd]) =>
        `<span class="stock-inline${qtd === 0 ? ' is-zero' : ''}" title="Estoque ${esc(op)}">${esc(op)} <b>${esc(formatarEstoque(qtd, op))}</b></span>`
    ).join('<span class="stock-sep">·</span>');
}

function card(item, filters, showPurchaser) {
    const rows = item.listings.filter(d => isVisibleListing(d, filters, item)).map(d => listingRow(d, item)).join('');
    const encalhado = item.listings.find(d => d.custoAntigo && isVisibleListing(d, filters, item));
    const image = imageOf(item);
    const sku = skuOf(item);
    const estoque = estoqueInline(item, filters);
    return `
        <article class="card" data-id="${esc(item.cardKey)}" tabindex="0" role="button" aria-label="Abrir ${esc(nameOf(item))}">
            <div class="card-head">
                ${image ? `<img src="${esc(image)}" alt="" onerror="this.style.visibility='hidden'">` : '<span class="img-fallback"></span>'}
                <div>
                    <h3>${esc(nameOf(item))}</h3>
                    <p>
                        ${esc(item.brand || 'Marca não informada')} · 
                        EAN ${esc(item.ean || item.gtin || '—')}${sku ? ` · 
                        SKU ${esc(sku)}` : ''}${estoque ? `<span class="stock-sep">·</span>${estoque}` : ''}
                        ${encalhado ? `<span class="badge s-other" title="Última compra há ${encalhado.custoIdadeDias} dias">Encalhado</span>` : ''} ${rebateBadges(item, anuncio => isVisibleListing(anuncio, filters, item))}</p>
                    ${showPurchaser && item.responsavel_compras ? `<p class="card-purchaser">Responsável compras: ${esc(item.responsavel_compras)}</p>` : ''}
                    ${showPurchaser && item.responsavel_comercial ? `<p class="card-purchaser">Responsável comercial: ${esc(item.responsavel_comercial)}</p>` : ''}
                </div>
            </div>
            ${rows}
        </article>`;
}

function listRow(item, filters, showPurchaser) {
    const listings = item.listings.filter(d => isVisibleListing(d, filters, item)).map(diagnosis => {
        const label = diagnosis.mk === 'ml' ? diagnosis.accountName : diagnosis.mk === 'shp' ? 'Shopee · ES' : 'Amazon';
        const currency = diagnosis.mk === 'ml' ? item.ml_currency : 'BRL';
        return `
            <span class="product-list-market">
                ${brandImg(marketBrand(diagnosis.mk), 'logo', { cls: `market-icon ${diagnosis.mk}`, alt: label, title: label })}
                <strong>${money(diagnosis.price, currency)}</strong>
                ${diagnosis.mk === 'ml' ? `<span class="market-account">${esc(diagnosis.accountCode)}</span>` : ''}
                ${diagnosis.mk === 'ml' && diagnosis.mlListingType ? `<span class="market-account">${esc(diagnosis.mlListingType)}</span>` : ''}
                ${diagnosis.mk === 'ml' && diagnosis.priceToWin !== null ? `<span class="market-target">Para ganhar ${money(diagnosis.priceToWin, currency)}</span>` : ''}
                <span class="badge ${STATES[diagnosis.state].cls}">${STATES[diagnosis.state].short}</span>
            </span>`;
    }).join('');

    const image = imageOf(item);
    const sku = skuOf(item);
    return `
        <article class="product-row" data-id="${esc(item.cardKey)}" tabindex="0" role="button" aria-label="Abrir ${esc(nameOf(item))}">
            <div class="product-row-identity">
                ${image ? `<img class="product-row-image" src="${esc(image)}" alt="" onerror="this.style.visibility='hidden'">` : '<span class="product-row-image img-fallback"></span>'}
                <div class="product-row-name">
                    <strong>${esc(nameOf(item))}</strong><small>${esc(item.brand || 'Marca não informada')} · EAN ${esc(item.ean || item.gtin || '—')}${sku ? ` · SKU ${esc(sku)}` : ''}</small>
                    ${showPurchaser && item.responsavel_compras ? `<small class="card-purchaser">Responsável compras: ${esc(item.responsavel_compras)}</small>` : ''}
                    ${showPurchaser && item.responsavel_comercial ? `<small class="card-purchaser">Responsável comercial: ${esc(item.responsavel_comercial)}</small>` : ''}
                </div>
            </div>
            <div class="product-row-markets">${listings}</div>
        </article>`;
}

export function renderDashboard({ items, filters, page, pageSize, viewMode, showPurchaser, sortBy, costsAvailable,
    onStateChange, onReasonChange, onClearFilters, onOpenProduct, onPageChange }) {
    const scoped = items.filter(item => matchesQuery(item, filters.query) && matchesPurchaser(item, filters.purchaserFilter));

    const baseListings = (filters.groupBy === 'sku'
        ? scoped.flatMap(item => Object.values(unitRepresentatives(item, filters)))
        : scoped.flatMap(item => item.listings).filter(d => !d.ocultoPorInseridoCatalogo && inMarket(d, filters.markets)))
        .filter(d => !d.ocultoPorInseridoCatalogo /* já existe no ramo anúncio */ )
        .filter(d => !filters.rebateOnly || d.rebateUnitario > 0)
        .filter(d => !ocultoPorEstoque(d))
        .filter(d => !(filters.hideUnlisted && NAO_LISTADOS.includes(d.state)));
    const counted = baseListings.filter(d => !NAO_LISTADOS.includes(d.state));

    const tituloTodos = filters.groupBy === 'sku' ? 'Produtos Listados' : 'Anúncios Listados';
    const states = [
        { id: 'all', label: tituloTodos, n: counted.length, cls: '' },
        ...MACRO_ORDER.map(id => ({
            id, label: MACROS[id].label, cls: MACROS[id].cls,
            n: baseListings.filter(d => pertenceAoMacro(id, d)).length,
        })),
    ];
    $('#states').innerHTML = states.map(state => `
        <button class="state-btn ${state.cls}" type="button" data-state="${state.id}" aria-pressed="${filters.stateFilter === state.id}"
            style="--c:${state.cls ? 'var(--c)' : '#2b5fd9'}">
            <strong>${number(state.n)}</strong><span>${esc(state.label)}</span>
        </button>`).join('');
    document.querySelectorAll('.state-btn').forEach(button => button.addEventListener('click', () => {
        onStateChange(filters.stateFilter === button.dataset.state ? 'all' : button.dataset.state);
    }));

    const reasonBar = $('#reasonBar');
    const macro = filters.stateFilter;
    if (MICROS[macro]) {
        const base = baseListings.filter(d => pertenceAoMacro(macro, d));
        const opcoes = MICROS[macro]
            .map(m => ({ ...m, n: base.filter(d => microsDe(macro, d).includes(m.key)).length }))
            .filter(m => m.n > 0 && !(m.key === 'nao_listado' && filters.hideUnlisted));
        reasonBar.hidden = false;
        reasonBar.innerHTML = `
        <span class="reason-title">${esc(MACROS[macro].microTitulo)}</span>
        <div class="seg" role="group" aria-label="${esc(MACROS[macro].microTitulo)}">
            <button type="button" data-reason="all" aria-pressed="${(filters.reasonFilter ?? 'all') === 'all'}">Todos · ${number(base.length)}</button>
            ${opcoes.map(m => `
                <button type="button" data-reason="${esc(m.key)}" aria-pressed="${filters.reasonFilter === m.key}">${esc(m.label)} · ${number(m.n)}</button>`).join('')}
        </div>`;
        reasonBar.onclick = event => {
            const button = event.target.closest('[data-reason]');
            if (!button) return;
            const next = button.dataset.reason;
            onReasonChange(next === filters.reasonFilter ? 'all' : next);
        };
    } else {
        reasonBar.hidden = true; reasonBar.innerHTML = ''; reasonBar.onclick = null;
    }

    const active = [];
    const marketNames = { amz: 'Amazon', mg: 'ML · MG', es: 'ML · ES', ce: 'ML · CE', shp: 'Shopee' };
    if (macro !== 'all') {
        active.push({ label: `Situação: ${MACROS[macro].label}` });
        if (filters.reasonFilter && filters.reasonFilter !== 'all') {
            const m = MICROS[macro].find(x => x.key === filters.reasonFilter);
            active.push({ label: `${MACROS[macro].microTitulo}: ${m?.label || filters.reasonFilter}` });
        }
    }
    if (filters.markets.size < MARKET_KEYS.length) {
        const nomes = MARKET_KEYS.filter(key => filters.markets.has(key)).map(key => marketNames[key]);
        active.push({ label: nomes.length ? `Marketplace: ${nomes.join(', ')}` : 'Nenhum marketplace' });
    }
    if (filters.stateFilter === 'perdendo_outro' && filters.reasonFilter && filters.reasonFilter !== 'all') {
        active.push({ label: `Motivo: ${MOTIVOS_PERDA.find(m => m.key === filters.reasonFilter)?.label || filters.reasonFilter}` });
    }
    if (filters.rebateOnly) active.push({ label: 'Somente com rebate' });
    if (filters.query) active.push({ label: `Busca: ${filters.query}` });
    if (filters.purchaserFilter !== 'all') active.push({ label: `Responsável: ${filters.purchaserFilter}` });
    if (filters.commercialFilter !== 'all') active.push({ label: `Responsável comercial: ${filters.commercialFilter}` });

    const filterBar = $('#activeFilters');
    filterBar.hidden = active.length === 0;
    filterBar.innerHTML = active.length ? `
        <span class="active-filters-title">Filtros aplicados</span>
        <div class="active-filter-chips">
            ${active.map(f => `<span class="filter-chip ${f.cls ? `has-state ${f.cls}` : ''}">${esc(f.label)}</span>`).join('')}
        </div>
        <button id="clearFilters" class="clear-filters" type="button"
            aria-label="Limpar todos os filtros" title="Limpar todos os filtros">Limpar Filtros</button>`
        : '';
    $('#clearFilters')?.addEventListener('click', onClearFilters);
    $('#search').value = filters.query;
    $('#purchaserFilter').value = filters.purchaserFilter;
    $('#commercialFilter').value = filters.commercialFilter;
    document.querySelectorAll('#marketSeg button').forEach(button =>
        button.setAttribute('aria-pressed', String(button.dataset.market === filters.markets)));
    document.querySelectorAll('#groupSeg button').forEach(button =>
        button.setAttribute('aria-pressed', String(button.dataset.group === filters.groupBy)));

    const visible = visibleItems(items, filters, sortBy);
    const total = visible.length;
    const slice = visible.slice(page * pageSize, page * pageSize + pageSize);
    const container = $('#cards');
    container.classList.toggle('list-mode', viewMode === 'list');
    container.innerHTML = slice.length
        ? slice.map(item => viewMode === 'list' ? listRow(item, filters, showPurchaser) : card(item, filters, showPurchaser)).join('')
        : '<div class="empty">Nenhum anúncio encontrado com estes filtros.</div>';
    container.querySelectorAll('[data-id]').forEach(element => {
        element.addEventListener('click', event => {
            if (event.target.closest?.('.help-btn, .campaign-info-trigger')) return;
            onOpenProduct(element.dataset.id);
        });
        element.addEventListener('keydown', event => {
            if (event.target.closest?.('.help-btn, .campaign-info-trigger')) return;
            if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault();
                onOpenProduct(element.dataset.id);
            }
        });
    });

    $('#viewCards').setAttribute('aria-pressed', String(viewMode === 'cards'));
    $('#viewList').setAttribute('aria-pressed', String(viewMode === 'list'));
    $('#resultCount').textContent = total
        ? `${page * pageSize + 1}–${page * pageSize + slice.length} de ${number(total)} produtos`
        : '0 produtos';
    $('#prev').disabled = page === 0;
    $('#prev').onclick = () => onPageChange(Math.max(0, page - 1));
    $('#next').disabled = (page + 1) * pageSize >= total;
    $('#next').onclick = () => onPageChange(page + 1);
    const notice = $('#notice');
    notice.hidden = costsAvailable;
    notice.textContent = costsAvailable ? '' : 'Nenhum custo foi encontrado no Supabase. As margens não podem ser calculadas.';
}

