import { $, date, esc, money, number, num, pct, normStatus } from '../js/core/formatters.js';

import { offersTable, ML_COLUMNS, AMAZON_COLUMNS } from './offers-table.js';

import { lineChart, clearCharts, barChart } from './charts/index.js';
import { desempenhoBlockHtml, bindDesempenho } from './desempenho-block.js';

import { ocultoPorEstoque } from '../domain/display-config.js';

import { ML_KEYS } from '../domain/markets.js';
import { registrar } from '../js/core/perf.js';
import { rebateBadges } from '../domain/rebate.js';
import { belongsToCard } from '../domain/sku-cards.js';
import { mlRow, amazonRow } from '../domain/offers.js';
import { brandImg, externalLinkImg } from '../domain/icons.js';
import { STATES, ESTADOS_NAO_LISTADOS, amazonMarginAt } from '../domain/diagnosis.js';
import { margemAmazonHelpBtn, margemHelpBtn, calcularMargem } from '../domain/margin-core.js';
import { appliedCampaignSummary, campaignPanel } from '../domain/campaign-view.js';
import { LOGISTICS, buyboxStatusText, buyboxReasonText } from '../domain/marketplace-rules.js';
import { mlOfferUrl, mlBuyboxUrl, mlManageUrl, mlPromotionsUrl } from '../domain/links.js';

import { custoCampo } from '../domain/cost-display.js';
import { variacoes, formatDelta } from '../domain/shopee/shopee-trends.js';

import { agregarVendasDia, agregarVendasHora, vendasPorIntervalo } from '../domain/ml/ml-vendas.js';
import { adaptarDesempenhoMl } from '../domain/ml/ml-desempenho.js';
import { adaptarDesempenhoAmazon } from '../domain/amazon/amazon-desempenho.js';

import { margemShopeeHelpBtn } from '../domain/shopee/shopee-margin-tip.js';
import { abrirAnalise, amazonAnaliseHtml } from './analise-view.js';


function custoInfo(d) {
    if (!d || d.cost == null) return { bruto: null, liquido: null, rebate: 0 };
    const rebate = d.rebateUnitario > 0 ? d.rebateUnitario : 0;
    return { bruto: d.custoOriginal ?? d.cost + rebate, liquido: d.cost, rebate };
}

function custoTexto(d) {
    const { bruto, liquido, rebate } = custoInfo(d);
    if (liquido == null) return 'Não encontrado';
    return rebate ? `${money(bruto)} - ${money(rebate)}` : money(liquido);
}

const foraDaBuybox = diagnosis => diagnosis?.state === 'nao_incluido_buybox';

function anuncioForaDaBuybox(item, listing) {
    return (item.mlListings || []).some(d =>
        String(d.mlItemId) === String(listing.ml_item_id) && foraDaBuybox(d));
}

export function createProductModal({ Api, getItems, getMarkets, getAmazonSellerId, getHideUnlisted, toast }) {
    let previouslyFocused = null;

    const kpi = (label, value, note = '') => `
        <div class="kpi">
            <strong><span>${esc(label)}</span></strong>
            <strong>${value}</strong>
            ${note ? `<small>${note}</small>` : ''}
        </div>`;

    function priceBalloons(d, extras = []) {
        if (!d) return '';
        const isMl = d.mk === 'ml';
        const isAmazon = d.mk === 'amz';
        const margemEm = preco => isMl
            ? calcularMargem({ ...d.marginArgs, preco })
            : isAmazon ? amazonMarginAt(d, preco)
                : { margem: null };
        const campanha = isMl ? appliedCampaignSummary(d) : null;
        const balloons = [];

        const add = (label, preco, note = '', calcOverride = null) => {
            if (preco === null || preco === undefined) return;
            const calc = calcOverride ?? margemEm(preco);
            const margem = calc?.margem ?? null;
            const margemTxt = margem === null
                ? '—'
                : `<b class="kpi-margin${margem < 0 ? ' bad' : ''}">${pct(margem)}</b>`;
            const valor = `<b class="kpi-line">`
                + `<b class="kpi-price">${money(preco)}</b>`
                + `<em class="kpi-margin-label">-> Margem:</em>${margemTxt}`
                + `${isMl ? margemHelpBtn(calc, `Margem: ${label}`) : isAmazon && margem !== null ? margemAmazonHelpBtn(calc, `Margem Amazon: ${label}`) : ''}`
                + `</b>`;
            const notaFonte = note || (isAmazon && calc?.motivo ? esc(calc.motivo) : '');
            const nota = String(notaFonte).replace(/\s*·\s*$/, '');
            balloons.push(kpi(label, valor, nota));
        };

        if (campanha && campanha.price !== null) {
            const rotulo = campanha.pagamento === 'PIX' ? 'Preço no PIX' : 'Preço na campanha';
            add(campanha.estimado ? `${rotulo} (estimado)` : rotulo,
                num(campanha.price), esc(campanha.name), campanha.calc);
        } else {
            add('Preço listado', num(d.price), campanha ? `${esc(campanha.name)} sem preço na API` : '');
        }

        add('Vencer Buy Box', num(d.buyboxPrice), 'preço atual da Buy Box');

        const padrao = isMl ? [{ label: 'Vencer mercado', value: d.priceToWin, note: 'price to win' }] : [];
        [...padrao, ...extras].forEach(x => add(x.label, num(x.value), x.note || ''));

        return balloons.length
            ? `<div class="kpis">${balloons.join('')}</div>`
            : '<p class="sub">Sem preços para comparar nesta coleta.</p>';
    }

    /**
     * Campos de informação. O valor pode ser texto (escapado) ou { html } para conteúdo
     * já seguro, como o link de gerenciamento.
     */
    function infoSection(title, fields, titleAddon = '') {
        return `
        <section class="section">
            <div class="section-title-row">
                <h3>${esc(title)}</h3>${titleAddon}
            </div>
            <dl class="general-info">${fields.map(([label, value]) => `
                <div>
                    <dt>${esc(label)}</dt>
                    <dd>${value && typeof value === 'object' && 'html' in value ? value.html : esc(value ?? '—')}</dd>
                </div>`).join('')}
            </dl>
        </section>`;
    }

    /* ------------------------------------------------------------------ *
     * Tooltip único da logística (delegado ao document)
     * ------------------------------------------------------------------ */
    const helpTip = document.createElement('div');
    helpTip.className = 'help-tip';
    helpTip.setAttribute('role', 'tooltip');
    document.body.append(helpTip);
    let helpOwner = null;

    function showHelp(btn) {
        const l = LOGISTICS[btn.dataset.help];
        if (!l) return;
        helpOwner = btn;
        helpTip.innerHTML = `<strong>${esc(l.label)}</strong>${esc(l.info)}`;
        helpTip.style.display = 'block';
        const r = btn.getBoundingClientRect();
        const w = helpTip.offsetWidth, h = helpTip.offsetHeight;
        const left = Math.max(8, Math.min(innerWidth - w - 8, r.left + r.width / 2 - w / 2));
        const below = r.bottom + 8 + h <= innerHeight;
        helpTip.style.left = `${left}px`;
        helpTip.style.top = `${below ? r.bottom + 8 : r.top - h - 8}px`;
    }
    function hideHelp() { helpTip.style.display = 'none'; helpOwner = null }

    document.addEventListener('pointerover', e => {
        if (e.pointerType === 'touch') return;
        const b = e.target.closest?.('.help-btn'); if (b) showHelp(b);
    });
    document.addEventListener('pointerout', e => { if (e.target.closest?.('.help-btn')) hideHelp() });
    document.addEventListener('focusin', e => { const b = e.target.closest?.('.help-btn'); if (b) showHelp(b) });
    document.addEventListener('focusout', e => { if (e.target.closest?.('.help-btn')) hideHelp() });
    document.addEventListener('click', e => {
        const b = e.target.closest?.('.help-btn');
        if (b) { helpOwner === b ? hideHelp() : showHelp(b); return }
        hideHelp();
    });
    document.addEventListener('click', e => {
        const b = e.target.closest?.('[data-shp-metric], [data-shp-gran]');
        if (!b) return;
        const view = b.closest('.shp-view');
        if (b.dataset.shpMetric) {
            view.querySelectorAll('[data-shp-metric]')
                .forEach(x => x.setAttribute('aria-pressed', String(x === b)));
            view.querySelector('[data-shp-gran-group]').hidden = b.dataset.shpMetric !== 'sold_quantity';
            view.querySelector('[data-shp-sales-note]').hidden = b.dataset.shpMetric !== 'sold_quantity';
        } else {
            shpGranularidade = b.dataset.shpGran;
            view.querySelectorAll('[data-shp-gran]')
                .forEach(x => x.setAttribute('aria-pressed', String(x === b)));
        }
        const metric = view.querySelector('[data-shp-metric][aria-pressed="true"]').dataset.shpMetric;
        view.querySelector('.shp-chart').innerHTML = shopeeGrafico(metric);
    });

    /* ------------------------------------------------------------------ *
     * Históricos: notas dos pontos do gráfico
     * ------------------------------------------------------------------ */
    function mlHistoryNotes(historyAsc, itemId) {
        return historyAsc.map(h => {
            const status = normStatus(h.buybox_status);
            const winnerId = h.catalog_winner_item_id || h.buybox_winner_item_id;
            const winnerPrice = num(h.catalog_winner_price) ?? num(h.buybox_winner_price);
            if (String(winnerId || '') === String(itemId)) {
                return { win: true, text: `Buybox é sua ${winnerPrice !== null ? ` · ${money(winnerPrice, h.currency_code)}` : ''}` };
            }
            if (status === 'winning' && !winnerId) return { win: true, text: 'Buybox é sua' };
            if (status === 'sharing_first_place') return { win: true, text: 'Dividindo 1º lugar' };
            if (winnerId) {
                const winnerName = h.catalog_winner_name || 'Vendedor não identificado';
                return { text: `Vencedor: ${winnerName}` };
            }
            if (!status) return { text: 'Sem dados de buybox' };
            if (status === 'listed' || status === 'not_listed') return { text: 'Fora da disputa deste anúncio' };
            return { text: buyboxStatusText(h.buybox_status) };
        });
    }

    function amazonHistoryNotes(historyAsc) {
        return historyAsc.map(h => {
            if (h.buybox_is_ours) return { win: true, text: 'Buybox é sua' };
            if (!h.buybox_seller_id) return { text: 'Sem buybox nesta coleta' };
            if (String(h.buybox_seller_id) === getAmazonSellerId()) return { text: 'Vencedor: Amazon' };
            return { text: `Vencedor: ${h.buybox_seller_id}` };
        });
    }

    function mlTop10Panel(item, details) {
        const ok = details.filter(d => !d.error && !anuncioForaDaBuybox(item, d.listing));
        if (!ok.length) return null;

        const byItem = new Map();
        const mineSellerIds = new Set(ok.map(d => String(d.listing.seller_id || '')).filter(Boolean));
        const winnerIds = new Set();

        ok.forEach(({ listing, offers }) => {
            const winnerId = String(offers.winner_item_id || listing.buybox_winner_item_id || '');
            if (winnerId) winnerIds.add(winnerId);
            if (['winning', 'sharing_first_place'].includes(normStatus(listing.buybox_status))) {
                winnerIds.add(String(listing.ml_item_id));
            }
            const source = offers.top10_geral?.length ? offers.top10_geral : (offers.offers || []);
            source.forEach(o => {
                const id = String(o.ml_item_id || '');
                if (!id) return;
                if (o.buybox_active) winnerIds.add(id);
                if (!byItem.has(id)) {
                    byItem.set(id, {
                        ...o,
                        currency: listing.currency_code,
                        catalogId: listing.catalog_product_id,
                        productUrl: listing.url,
                    });
                }
            });
        });

        const sorted = [...byItem.values()]
            .filter(o => num(o.price) !== null)
            .sort((a, b) => num(a.price) - num(b.price));
        const top = sorted.slice(0, 10);
        // Vencedor fora das 10 primeiras posições: sempre exibido, sem posição.
        const winnersOutside = sorted.filter(o => winnerIds.has(String(o.ml_item_id)) && !top.includes(o));

        const entries = [
            ...top.map((o, index) => ({ o, position: index + 1 })),
            ...winnersOutside.map(o => ({ o, position: null })),
        ];

        const rows = entries.map(({ o, position }) => mlRow(o, {
            position,
            winnerIds,
            mineSellerIds,
            selectedItemId: null,
            currency: o.currency,
            catalogId: o.catalogId,
            productUrl: o.productUrl,
        }));
        if (!rows.length) return null;

        // Uma entrada por operação (MG/ES): custo e estoque são iguais entre os tipos de anúncio.
        const porOperacao = new Map();
        ok.forEach(({ listing }) => {
            const code = listing.account_code || 'MG';
            if (porOperacao.has(code)) return;
            const diag = (item.mlListings || []).find(d => String(d.mlItemId) === String(listing.ml_item_id));
            porOperacao.set(code, { diag, estoque: listing.available_quantity });
        });

        const catalogos = [...new Set(ok.map(d => d.listing.catalog_product_id).filter(Boolean))];
        const ultimaColeta = ok.map(d => d.listing.collected_at).filter(Boolean).sort().pop();

        const geral = [
            ['Catálogo', catalogos.join(' / ') || 'Sem catálogo'],
            ...[...porOperacao].map(([code, { diag }]) => [
                `Custo com rebate · ${code}`,
                custoTexto(diag),
            ]),
            ...[...porOperacao].map(([code, { estoque }]) => [
                `Estoque · ${code}`,
                num(estoque) === null ? 'Não informado' : number(estoque),
            ]),
            ['Última coleta', date(ultimaColeta)],
        ];

        return {
            panelId: 'ml-listing-panel-top10',
            label: 'Top 10 · Geral',
            listingKpis: '',
            stateClass: 's-none',
            content: `
            ${infoSection('Informações do produto', geral)}
            <section class="section">
                <h3>Top 10 · Todos os tipos</h3>
                <p class="sub">Mostra o top 10 por preço. O vencedor da Buy Box aparece sempre, mesmo fora das 10 primeiras posições. Anúncios fora da Buy Box não entram nesta lista.</p>
                ${offersTable(ML_COLUMNS, rows, 'Sem ofertas nesta coleta.')}
            </section>`,
        };
    }

    function metricaCard(titulo, valorAtual, campo, historico, formatar) {
        const linhas = variacoes(historico, campo);
        const porJanela = key => linhas.find(x => x.key === key);
        const linha = (key, label) => {
            const x = porJanela(key);
            const f = formatDelta(x?.delta ?? null);
            const base = x?.desde ? `Comparado com a coleta de ${date(x.desde)}` : '';
            return `<div class="performance-period ${f.dir}">
                <span class="performance-change"><span>${esc(label)}</span><b>${x?.delta == null ? '' : esc(f.text)}</b></span>
                ${base ? `<small>${esc(base)}</small>` : ''}
            </div>`;
        };
        return `
        <article class="metric-card">
            <span class="metric-title">${esc(titulo)}</span>
            <strong class="metric-value">${esc(formatar(valorAtual))}</strong>
            <small class="metric-context">Total acumulado</small>
            <div class="performance-periods">
                ${linha('dia', 'Últimas 24 h')}
                ${linha('semana', 'Últimos 7 dias')}
            </div>
        </article>`;
    }

    function avaliacaoCard(nota, quantidade, formatar) {
        return `<article class="metric-card">
            <span class="metric-title">Avaliação</span>
            <strong class="metric-value">${esc(formatar(nota))}</strong>
            <small class="metric-context">${quantidade == null ? '' : `${esc(number(quantidade))} avaliações`}</small>
        </article>`;
    }

    let shpHistorico = [];   // histórico da Shopee atualmente no modal
    let shpGranularidade = 'dia';

    const SHP_SERIES = {
        price: { label: 'Preço', color: '#ee4d2d', fmt: v => money(v) },
        sold_quantity: { label: 'Vendidos', color: '#2b5fd9', fmt: v => number(v) },
        views: { label: 'Visualizações', color: '#14804f', fmt: v => number(v) },
    };

    const JANELA_MESMO_HORARIO_MS = 90 * 60e3;
    const HORA_BR = { hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' };

    function mesmoHorarioOntem(history, campo) {
        const [atual, ...anteriores] = history || [];
        if (!atual) return null;
        const alvo = Date.parse(atual.collected_at) - 24 * 60 * 60e3;
        let melhor = null, melhorDist = Infinity;
        for (const h of anteriores) {
            const dist = Math.abs(Date.parse(h.collected_at) - alvo);
            if (dist < melhorDist) { melhor = h; melhorDist = dist; }
        }
        if (!melhor || melhorDist > JANELA_MESMO_HORARIO_MS) return null;
        const a = num(atual[campo]), b = num(melhor[campo]);
        return {
            delta: a !== null && b !== null ? a - b : null,
            referencia: melhor.collected_at,
        };
    }

    function variacaoTexto(cmp, fmt) {
        if (!cmp) return { dir: 'vazio', texto: '' };
        if (cmp.delta === null) return { dir: 'vazio', texto: 'sem dado para comparar' };
        if (Math.abs(cmp.delta) < 1e-9) return { dir: 'igual', texto: '■ sem alteração' };
        const hora = new Date(cmp.referencia).toLocaleTimeString('pt-BR', HORA_BR);
        const sobe = cmp.delta > 0;
        return {
            dir: sobe ? 'sobe' : 'desce',
            texto: `${sobe ? '▲ +' : '▼ -'}${fmt(Math.abs(cmp.delta))} vs ontem ${hora}`,
        };
    }

    const fmtBucket = granularidade => ms => {
        const opts = granularidade === 'hora'
            ? { day: '2-digit', month: '2-digit', hour: '2-digit' }
            : { day: '2-digit', month: '2-digit' };
        const txt = new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', ...opts })
            .format(new Date(ms)).replace(', ', ' ');
        return granularidade === 'hora' ? `${txt}h` : txt;
    };

    const VENDAS_DIAS = 14;
    const VENDAS_HORAS_DIAS = 3;

    function vendasGrafico(intervalos, granularidade) {
        if (!intervalos.length) return '<div class="chart-empty">Sem histórico suficiente para calcular as vendas por período.</div>';
        const barras = granularidade === 'hora'
            ? agregarVendasHora(intervalos, { inicioHora: 0, fimHora: 24, limiteDias: VENDAS_HORAS_DIAS }).barras
            : agregarVendasDia(intervalos, VENDAS_DIAS);
        return barChart(
            barras.map(barra => barra.inicio),
            barras.map(barra => barra.unidades),
            {
                fmtLabel: fmtBucket(granularidade),
                fmtValue: value => `${number(value)} un.`,
                showZeroBars: true,
                hourTickStep: 6,
            },
        );
    }

    const desempenhoConfigs = new Map();

    /** Seção de desempenho do anúncio ML. historyDesc: mais recente primeiro (como vem da API). */
    function desempenhoSecaoMl(listing, serie, precoChart) {
        const config = adaptarDesempenhoMl(
            { id: `ml-${listing.ml_item_id}`, listing, serie, precoChart },
            { barChart },
        );
        desempenhoConfigs.set(config.id, config);
        return desempenhoBlockHtml(config);
    }

    function shopeeGrafico(metric) {
        if (metric === 'sold_quantity') {
            return vendasGrafico(vendasPorIntervalo(shpHistorico), shpGranularidade);
        }
        const serie = SHP_SERIES[metric];
        const asc = [...shpHistorico].reverse();
        return lineChart(
            asc.map(h => h.collected_at),
            [{ name: serie.label, color: serie.color, fmt: serie.fmt, values: asc.map(h => num(h[metric])) }],
        );
    }

    function shopeeStat(label, valor, campo, hist, fmt) {
        const dia = variacoes(hist, campo).find(x => x.key === 'dia');
        const nota = dia?.delta == null ? 'sem base de comparação' : `${formatDelta(dia.delta).text} nas últimas 24 h`;
        return `
            <div class="shp-stat">
                <span>${esc(label)}</span>
                <strong>${valor == null ? '—' : fmt(valor)}</strong>
                <small>${esc(nota)}</small>
            </div>`;
    }

    function shopeePanel(item, p, shpHist) {
        const shp = (p.shopee || [])[0];
        const d = item.shp || {};
        if (!shp && !item.shp) return null;
        shpHistorico = shpHist;
        shpGranularidade = 'dia';

        const preco = num(d.price ?? shp?.price);
        const margem = d.marginDetail?.now;
        const precoHtml = margem?.margem == null
            ? `<b class="kpi-price">${money(preco)}</b>`
            : `<b class="kpi-line"><b class="kpi-price">${money(preco)}</b>`
            + `<em class="kpi-margin-label">-> Margem:</em><b class="kpi-margin">${pct(margem.margem)}</b>`
            + `${margemShopeeHelpBtn(margem, 'Margem: preço listado Shopee')}</b>`;

        const models = Array.isArray(shp?.models) ? shp.models : [];
        const modelCards = models.map(m => {
            const price = m.price_info?.[0]?.current_price;
            const stock = m.stock_info_v2?.summary_info?.total_available_stock;
            return kpi(m.model_name || 'Variação',
                `<b class="kpi-price">${price == null ? '—' : money(price)}</b>`,
                `SKU ${esc(m.model_sku || '—')} · estoque ${stock == null ? '—' : number(stock)}`);
        }).join('');

        const custo = custoCampo(d);

        const card = (label, valor, campo, fmt) => {
            const v = variacaoTexto(mesmoHorarioOntem(shpHist, campo), fmt);
            return `
                <div class="shp-stat">
                    <span>${esc(label)}</span>
                    <strong>${valor == null ? '—' : fmt(valor)}</strong>
                    <small class="shp-var ${v.dir}">${esc(v.texto)}</small>
                </div>`;
        };
        const rating = shp?.rating_star == null ? '—' : number(shp.rating_star);

        return `
            <div class="shp-view">
                ${infoSection('Informações do anúncio', [
            ['ID do anúncio', shp?.item_id ?? d.shopeeItemId],
            // ['SKU', shp?.item_sku ?? d.sellerSku],
            ['Categoria', shp?.category_id],
            // ['Status', shp?.listing_status ?? d.listingStatus],
            ['Estoque disponível', d.stock == null ? '—' : number(d.stock)],
            // ['Promoção', d.hasPromotion ? 'Sim' : 'Não'],
            [custo.label, custo.value],
            ['Última coleta', date(shp?.collected_at ?? d.collectedAt)],
        ])}

                <div class="shp-block">
                    <h3>Preços</h3>
                    <div class="kpis">
                        ${kpi('Preço listado Shopee', precoHtml, 'Shopee · ES')}
                    </div>
                </div>

                <div class="shp-block">
                    <h3>Desempenho</h3>
                    <div class="shp-stats">
                        ${card('Preço', preco, 'price', SHP_SERIES.price.fmt)}
                        ${card('Vendidos', d.sold ?? shp?.sold_quantity, 'sold_quantity', SHP_SERIES.sold_quantity.fmt)}
                        ${card('Visualizações', shp?.views, 'views', SHP_SERIES.views.fmt)}
                        <div class="shp-stat">
                            <span>Avaliação</span>
                            <strong>${rating}</strong>
                            <small>${shp?.comment_count == null ? '' : `${number(shp.comment_count)} avaliações`}</small>
                        </div>
                    </div>
                    <p class="shp-foot">Variação comparada à coleta mais próxima de 24 h atrás (tolerância de ±1h30).</p>

                    <div class="shp-chart-head">
                        <div class="seg" role="group" aria-label="Métrica do gráfico">
                            ${Object.entries(SHP_SERIES).map(([key, s], n) => `
                                <button type="button" data-shp-metric="${key}" aria-pressed="${n === 0}">${esc(s.label)}</button>`).join('')}
                        </div>
                        <div class="seg" role="group" aria-label="Agrupamento das vendas Shopee" data-shp-gran-group hidden>
                            <button type="button" data-shp-gran="hora" aria-pressed="false">Por hora</button>
                            <button type="button" data-shp-gran="dia" aria-pressed="true">Por dia</button>
                        </div>
                    </div>
                    <div class="shp-chart">${shpHist.length ? shopeeGrafico('price') : '<p class="sub">Sem histórico nesta coleta.</p>'}</div>
                    <p class="shp-foot" data-shp-sales-note hidden>As vendas são atribuídas ao horário da coleta que identificou o aumento no contador acumulado.</p>
                </div>

                ${models.length ? `
                <div class="shp-block">
                    <h3>Variações</h3>
                    <div class="kpis">${modelCards}</div>
                </div>` : ''}
            </div>`;
    }

    /* ------------------------------------------------------------------ *
     * Modal do produto
     * ------------------------------------------------------------------ */
    async function openProduct(cardKey) {
        clearCharts();
        desempenhoConfigs.clear();
        previouslyFocused = document.activeElement;

        const t0 = performance.now();

        $('#overlay').classList.add('open');
        $('#drawer').innerHTML = '<div class="loading">Carregando produto…</div>';
        $('#drawer').focus();
        try {
            const item = getItems().find(x => x.cardKey === String(cardKey)) || { listings: [] };
            const encalhado = item.listings.find(d => d.custoAntigo);
            const p = await Api.getProduct(item.id);

            registrar('1 getProduct', performance.now() - t0);

            const mlListings = (p.mercado_livre || []).filter(l => belongsToCard(item, l));
            const amz = p.amazon?.find(a => item.asin && a.asin === item.asin);
            const ml = mlListings[0];
            const sellerSkus = [...new Set([
                ...mlListings.map(listing => listing.seller_sku),
                ...(p.amazon || []).map(listing => listing.seller_sku),
            ].map(sku => String(sku || '').trim()).filter(Boolean))];

            const amzDiag = item.amz;
            const showAmazon = Boolean(amz) && !ocultoPorEstoque(amzDiag);
            const mlRef = (item.mlListings || []).find(l => l.priceToWin !== null && l.priceToWin !== undefined);

            const diagDo = listing => (item.mlListings || [])
                .find(d => String(d.mlItemId) === String(listing.ml_item_id));
            const ocultosMl = mlListings.filter(l => {
                const d = diagDo(l);
                if (!d) return false;
                if (ocultoPorEstoque(d)) return true;
                if (d.ocultoPorInseridoCatalogo) return true;
                return getHideUnlisted() && ESTADOS_NAO_LISTADOS.includes(d.state);
            });
            const visibleMlListings = mlListings.filter(l => !ocultosMl.includes(l));

            const mlDetails = await Promise.all(visibleMlListings.map(async listing => {
                try {
                    const [offers, serie, campanhas] = await Promise.all([
                        Api.getMlOffers(listing.ml_item_id),
                        Api.getMlSerie(listing.ml_item_id),
                        Api.getMlCampanhas(listing.ml_item_id),
                    ]);
                    return { listing, offers, serie, campanhas };
                } catch (error) {
                    return { listing, error };
                }
            }));

            registrar('2 ML offers+serie+campanhas', performance.now() - t0);

            const [amzOffers, amzHist, amzAnalise, amzMetrics] = await Promise.all([
                showAmazon ? Api.getAmazonBuybox(amz.asin) : { offers: [] },
                showAmazon ? Api.getAmazonHistory(amz.asin) : [],
                showAmazon
                    ? (amz.seller_sku
                        ? Api.getAnaliseAmazon(amz.seller_sku).catch(e => ({ status: 'erro', motivo: e.message }))
                        : Promise.resolve({ status: 'erro', motivo: 'SKU Amazon não informado' }))
                    : null,
                showAmazon ? Api.getAmazonMetrics(amz.asin).catch(() => ({ registros: [], job: null })) : null,
            ]);

            const shp = (p.shopee || [])[0];
            const shpHist = shp
                ? await Api.getShopeeFullHistory(shp.item_id, shp.shop_id).catch(e => { console.warn('Histórico Shopee:', e); return []; })
                : [];
            const shpHistAsc = [...shpHist].reverse();
            const shpChart = lineChart(
                shpHistAsc.map(h => h.collected_at),
                [{ name: 'Seu preço', color: '#ee4d2d', values: shpHistAsc.map(h => num(h.price)) }],
            );
            const shopeeContent = shopeePanel(item, p, shpHist, shp ? shpChart : '<p class="sub">Sem histórico nesta coleta.</p>');
            const shopeeTab = { id: 'shp', label: 'Shopee', brand: 'shopee' };

            const mlPanels = mlDetails.map(({ listing, offers: mlOffers, serie, campanhas, error }, listingIndex) => {
                const semCatalogo = !listing.catalog_product_id;

                const panelId = `ml-listing-panel-${listingIndex}`;
                const typeLabel = listing.listing_type_name || listing.listing_type_id || 'Tipo não informado';
                const label = `${listing.account_code || 'MG'} · ${typeLabel}`;
                const listingDiagnostics = (item.mlListings || []).filter(d => String(d.mlItemId) === String(listing.ml_item_id));
                const diag = listingDiagnostics[0];
                const listingKpis = '';
                const stateClass = STATES[diag?.state]?.cls || 's-none';
                const semTopOfertas = foraDaBuybox(diag);

                if (error) return {
                    panelId, label, listingKpis, stateClass,
                    content: `<section class="section"><h3>${esc(label)}</h3><div class="error">Não foi possível carregar este anúncio: ${esc(error.message)}</div></section>`,
                };
                const ultimoEstado = serie.precos.at(-1) ?? {};

                /* ---- Quem está com a buybox ---- */
                const winnerId = String(mlOffers.winner_item_id || listing.buybox_winner_item_id || '');
                const winnerPrice = mlOffers.winner_price ?? listing.buybox_winner_price;
                const offersList = mlOffers.offers || [];
                const winnerOffer = offersList.find(o => String(o.ml_item_id) === winnerId);
                const currentListingType = normStatus(listing.listing_type_id);
                const winnerMatchesListingType = Boolean(
                    winnerOffer?.listing_type_id && currentListingType
                    && normStatus(winnerOffer.listing_type_id) === currentListingType
                );
                const winnerListed = Boolean(winnerOffer);
                const showWinnerLink = Boolean(winnerId) && (!winnerListed || !winnerMatchesListingType);

                /* ---- Tabela de ofertas ---- */
                const mineSellerIds = new Set([listing.seller_id].filter(Boolean).map(String));
                const winnerSet = new Set(winnerMatchesListingType && winnerId ? [winnerId] : []);
                const oursInTop = offersList.some(o => String(o.ml_item_id) === String(listing.ml_item_id));
                const winnerInTop = offersList.some(o => String(o.ml_item_id) === winnerId);

                // Linha do vencedor só quando o anúncio do vendedor não está no top de ofertas.
                const winnerRow = !oursInTop && winnerId && !winnerInTop ? {
                    ...(winnerOffer || {}),
                    ml_item_id: winnerId,
                    price: winnerPrice ?? winnerOffer?.price,
                    listing_type_name: winnerOffer?.listing_type_name
                        || mlOffers.winner_listing_type_name || mlOffers.winner_listing_type_id,
                    seller_name: winnerOffer?.seller_name
                        ?? (ultimoEstado.catalog_winner_item_id === winnerId ? ultimoEstado.catalog_winner_name : undefined),
                } : null;

                const rowCtx = {
                    winnerIds: winnerSet,
                    mineSellerIds,
                    selectedItemId: listing.ml_item_id,
                    currency: listing.currency_code,
                    catalogId: listing.catalog_product_id,
                    productUrl: listing.url,
                };
                const offerRows = [
                    ...(winnerRow ? [mlRow(winnerRow, { ...rowCtx, position: null })] : []),
                    ...offersList
                        .filter(o => !(String(o.ml_item_id) === winnerId && !winnerMatchesListingType))
                        .map((o, index) => mlRow(o, { ...rowCtx, position: index + 1 })),
                ];
                const mlTable = offersTable(ML_COLUMNS, offerRows, 'Sem ofertas detalhadas nesta coleta.');

                const ultimosDias = (asc, dias = 30) => {
                    const corte = Date.now() - dias * 864e5;
                    return asc.filter(h => Date.parse(h.collected_at) >= corte);
                };
                const mlHistAsc = serie.precos;
                const mlChart = lineChart(
                    mlHistAsc.map(h => h.collected_at),
                    [
                        { name: 'Seu preço', color: '#2b5fd9', values: mlHistAsc.map(h => num(h.price)) },
                        { name: 'Preço para ganhar', color: '#b93a32', dash: true, values: mlHistAsc.map(h => num(h.price_to_win)) },
                        { name: 'Preço do vencedor', color: '#d28a00', values: mlHistAsc.map(h => num(h.catalog_winner_price) ?? num(h.buybox_winner_price)) },
                    ],
                    mlHistoryNotes(mlHistAsc, listing.ml_item_id),
                );

                /* ---- Informações do anúncio ---- */
                const status = normStatus(listing.buybox_status);
                const reasonText = (semCatalogo || status === 'winning' || status === 'sharing_first_place')
                    ? null : buyboxReasonText(listing.buybox_reason);

                const winnerName = winnerOffer?.seller_name
                    ?? ultimoEstado.catalog_winner_name
                    ?? null;

                const vencedorTexto = (() => {
                    if (!winnerId) return 'Sem vencedor nesta coleta';
                    if (winnerId === String(listing.ml_item_id)) return 'Este Anúncio';
                    const nome = winnerName ?? winnerId;
                    const preco = num(winnerPrice) === null
                        ? ''
                        : ` - ${money(winnerPrice, listing.currency_code)}`;
                    return `${nome}${preco}`;
                })();

                const buyboxUrl = mlBuyboxUrl(listing.catalog_product_id);
                const buyboxBloco = semCatalogo ? '' : `
                    ${buyboxUrl
                        ? `<a class="external-link" href="${buyboxUrl}" target="_blank" rel="noopener">Observar Buybox no Mercado Livre</a>`
                        : ''}
                    <span class="winner-meta">Vencedor da buybox: <strong>${esc(vencedorTexto)}</strong></span>`;

                const winnerUrl = showWinnerLink ? mlOfferUrl(listing.url, listing.catalog_product_id, winnerId) : '';
                const winnerType = winnerOffer?.listing_type_name || winnerOffer?.listing_type_id
                    || mlOffers.winner_listing_type_name || mlOffers.winner_listing_type_id || 'Tipo não informado';
                const promoStatus = diag?.promocoesStatus;
                const campaignContent = promoStatus && promoStatus !== 'ok'
                    ? '<p class="sub">Não foi possível consultar as campanhas nesta coleta.</p>'
                    : !promoStatus
                        ? '<p class="sub">Atualize a coleta para consultar campanhas.</p>'
                        : campaignPanel(
                            campanhas?.promocoes ?? listing.promocoes ?? diag?.promocoes ?? [],
                            {
                                ...diag,
                                priceToWin: num(diag?.priceToWin) ?? num(listing.price_to_win),
                                buyboxWinnerPrice: num(winnerPrice),
                            },
                            listing.currency_code,
                        );

                const sku = listing.seller_sku || diag?.sellerSku;
                const manageUrl = mlManageUrl(sku);
                const manageLink = manageUrl
                    ? `<a class="offer-link section-link" href="${manageUrl}" target="_blank" rel="noopener" aria-label="Gerenciar anúncio ${esc(sku)} no Mercado Livre">Gerenciar anúncio ${externalLinkImg('external-link-icon', { h: '14px' })}</a>`
                    : '';

                const infoFields = [
                    ['ID do anúncio', listing.ml_item_id],
                    ['Tipo do anúncio', listing.listing_type_name || listing.listing_type_id],
                    ['Catálogo', listing.catalog_product_id],
                    ['Custo do produto', custoInfo(diag).bruto == null ? 'Não encontrado' : money(custoInfo(diag).bruto)],
                    ['Custo com rebate', custoInfo(diag).liquido == null ? 'Não encontrado' : money(custoInfo(diag).liquido)],
                    ['Estoque disponível', num(listing.available_quantity) === null ? 'Não informado' : number(listing.available_quantity)],
                    ['Unidades vendidas', num(listing.sold_quantity) === null ? '—' : number(listing.sold_quantity)],
                    ['Última coleta', date(listing.collected_at)],
                ];

                const tabelaOuAviso = semTopOfertas
                    ? '<p class="sub">Este anúncio está fora da Buy Box. O top de ofertas não é exibido, porque não representa a disputa dele. Para ver os concorrentes, consulte a Buy Box do catálogo no Mercado Livre.</p>'
                    : mlTable;

                const ofertasSecao = semCatalogo ? '' : `
                    <section class="section">
                        <h3>Principais ofertas · ${esc(listing.listing_type_name || listing.listing_type_id || 'Tipo não informado')}</h3>
                        <div class="offers-meta">
                            <span>Última coleta: <strong>${date(mlOffers.collected_at)}</strong></span>
                            ${buyboxUrl ? `<a href="${buyboxUrl}" target="_blank" rel="noopener">Observar Buybox no Mercado Livre</a>` : ''}
                            ${winnerId && !winnerMatchesListingType ? `<span class="winner-meta">Vencedor: ${winnerUrl ? `<a href="${winnerUrl}" target="_blank" rel="noopener">${esc(winnerId)}</a>` : esc(winnerId)} <span class="winner-type">${esc(winnerType)}</span>${num(winnerPrice) !== null ? ` · ${money(winnerPrice, listing.currency_code)}` : ''}</span>` : ''}
                        </div>
                        ${tabelaOuAviso}
                    </section>`;

                const historicoSecao = `
                    <section class="section">
                        <h3>${semCatalogo ? 'Histórico de preço do anúncio' : 'Histórico de preço'}</h3>
                        ${semCatalogo
                        ? '<p class="sub">Anúncio fora do catálogo: o gráfico mostra só o seu preço.</p>'
                        : '<p class="sub">Histórico do seu preço, do preço para ganhar e do preço do vencedor na Buy Box do catálogo. Marcas verdes indicam coletas em que você venceu.</p>'}
                        ${semCatalogo
                        ? lineChart(mlHistAsc.map(h => h.collected_at), [{ name: 'Seu preço', color: '#2b5fd9', values: mlHistAsc.map(h => num(h.price)) }])
                        : mlChart}
                        <button class="history-full-btn" type="button" data-full-history="ml" data-history-id="${esc(listing.ml_item_id)}">Ver histórico completo</button>
                    </section>`;

                const promoUrl = mlPromotionsUrl(listing.ml_item_id);
                const precoOwnChart = lineChart(
                    mlHistAsc.map(h => h.collected_at),
                    [{ name: 'Seu preço', color: '#2b5fd9', step: true, values: mlHistAsc.map(h => num(h.price)) }],
                );
                const content = `
                ${infoSection('Informações do anúncio', infoFields,
                    `<span class="badge ${STATES[diag?.state]?.cls || 's-none'}">${esc(STATES[diag?.state]?.short || 'Sem dados')}</span>${reasonText ? `<span class="situation-reason">${esc(reasonText)}</span>` : ''}${manageLink}`)}
                        <section class="section">
                            <div class="section-title-row offers-meta" style="margin:0 0 12px">
                                <h3 class="titulo-precos">Preços</h3>
                                ${buyboxBloco}
                                
                            </div>
                            ${priceBalloons(diag)}
                        </section>
                        <section class="section">
                            <div class="section-title-row">
                                <h3>Campanhas do anúncio</h3>
                                ${promoUrl ? `<a class="offer-link section-link" href="${promoUrl}" target="_blank" rel="noopener">Gerenciar campanhas ${externalLinkImg('external-link-icon', { h: '14px' })}</a>` : ''}
                            </div>
                            ${campaignContent}
                        </section>
                        ${desempenhoSecaoMl(listing, serie, semCatalogo ? precoOwnChart : mlChart)}
                        `;

                return { panelId, label, itemId: listing.ml_item_id, listingKpis, stateClass, content };
            });

            const mlPanel = mlPanels.length ? `
            <div class="listing-tabs" role="group" aria-label="Anúncios do Mercado Livre">
                ${mlPanels.map((panel, n) => `
                    <button
                        class="listing-tab ${panel.stateClass}"
                        type="button"
                        data-listing-target="${panel.panelId}"
                        aria-pressed="${n === 0}"
                        title="${esc(`${panel.label}${panel.itemId ? ` · ${panel.itemId}` : ''}`)}"
                    >
                        ${esc(panel.label)}
                    </button>`).join('')}
            </div>
            ${mlPanels.map((panel, n) => `<div class="listing-panel" id="${panel.panelId}" ${n === 0 ? '' : 'hidden'}>${panel.listingKpis}${panel.content}</div>`).join('')}`
                : '<div class="chart-empty">Nenhum anúncio do Mercado Livre para este produto.</div>';

            /* ---- Amazon ---- */
            const amzTable = offersTable(
                AMAZON_COLUMNS,
                (amzOffers.offers || []).map(o => amazonRow(o, {
                    asin: amz?.asin,
                    amazonSellerId: getAmazonSellerId(),
                })),
                'Sem ofertas detalhadas nesta coleta.',
            );

            const amzHistAsc = [...amzHist].reverse();
            const amzChart = lineChart(
                amzHistAsc.map(h => h.collected_at),
                [
                    { name: 'Seu preço', color: '#2b5fd9', values: amzHistAsc.map(h => num(h.our_price)) },
                    { name: 'Preço do vencedor', color: '#ff9900', dash: true, values: amzHistAsc.map(h => num(h.buybox_price)) },
                ],
                amazonHistoryNotes(amzHistAsc),
            );
            const amazonDesempenho = showAmazon
                ? adaptarDesempenhoAmazon({
                    id: `amazon-${amz.asin}`,
                    listing: amz,
                    historico: amzHistAsc,
                    metricas: amzMetrics?.registros || [],
                    precoChart: amzChart,
                    lineChart,
                })
                : null;
            if (amazonDesempenho) desempenhoConfigs.set(amazonDesempenho.id, amazonDesempenho);

            const tabs = [];
            const mlFirst = ML_KEYS.some(key => getMarkets().has(key));
            const mlTab = { id: 'ml', label: 'Mercado Livre', brand: 'ml' };
            const amazonTab = { id: 'amz', label: 'Amazon', brand: 'amazon' };
            if (mlFirst && mlPanels.length) tabs.push(mlTab);
            if (showAmazon) tabs.push(amazonTab);
            if (shopeeContent && !ocultoPorEstoque(item.shp)) tabs.push(shopeeTab);
            if (!mlFirst && mlPanels.length) tabs.push(mlTab);

            const panels = {
                ml: mlPanel,
                amz: showAmazon ? `
                    ${infoSection('Informações do anúncio', [
                    ['ASIN', amz.asin],
                    ['Part number', amz.part_number],
                    ['Custo', custoInfo(amzDiag).bruto == null ? 'Não encontrado' : money(custoInfo(amzDiag).bruto)],
                    ['Custo com rebate', custoInfo(amzDiag).liquido == null ? 'Não encontrado' : money(custoInfo(amzDiag).liquido)],
                    ['Estoque disponível', num(amz.available_quantity) === null ? 'Não informado' : number(amz.available_quantity)],
                    ['Ofertas no total', amz.total_offer_count == null ? '—' : number(amz.total_offer_count)],
                    ['Última coleta', date(amz.collected_at)],
                ], `<span class="badge ${STATES[amzDiag?.state]?.cls || 's-none'}">${esc(STATES[amzDiag?.state]?.short || 'Sem dados')}</span>`)}
                    <section class="section">
                        <h3>Preços</h3>
                        ${amazonAnaliseHtml(amzAnalise)}
                    </section>
                    <section class="section"><h3>Top 5 Ofertas</h3>
                        <p class="sub">Coletado ${date(amz.collected_at)} · ${number(amz.total_offer_count)} ofertas no total </p>
                        ${amzTable}
                    </section>
                    ${amazonDesempenho ? desempenhoBlockHtml(amazonDesempenho) : ''}
                    <button class="history-full-btn" type="button" data-full-history="amazon" data-history-id="${esc(amz.asin)}">Ver histórico completo</button>` : '',
                shp: shopeeContent ?? '',
            };

            const img = p.image_url || ml?.image_url || amz?.image_url || shp?.image_url || '';
            $('#drawer').innerHTML = `
            <div class="modal-head">
                ${img ? `<img src="${esc(img)}" alt="" onerror="this.style.visibility='hidden'">` : '<span class="img-fallback"></span>'}
                <div class="grow">
                    <h2>${esc(p.name || ml?.title || amz?.title || 'Produto')}</h2>
                    <p>${esc(p.brand || 'Marca não informada')} · EAN ${esc(p.ean || p.gtin || '—')} ${sellerSkus.length ? ` <span class="product-title-sku">· SKU ${esc(sellerSkus.join(' / '))}</span>` : ''} ${encalhado ? `<span class="badge s-other" title="Última compra há ${encalhado.custoIdadeDias} dias">Produto encalhado</span>` : ''} ${rebateBadges(item)}</p>
                </div>
                <button class="close" id="close" type="button" aria-label="Fechar">Fechar</button>
            </div>
            ${tabs.length ? `
                <div class="tabs" role="tablist" aria-label="Informações do produto">
                    ${tabs.map((t, n) => `
                        <button
                            class="tab"
                            type="button"
                            role="tab"
                            id="tab-${t.id}"
                            aria-label="${esc(t.label)}"
                            title="${esc(t.label)}"
                            aria-selected="${n === 0}"
                            aria-controls="panel-${t.id}"
                            tabindex="${n === 0 ? 0 : -1}"
                            data-tab="${t.id}"
                        >
                            ${brandImg(t.brand, 'logo', { cls: 'tab-icon' })}
                            <span class="tab-label">${esc(t.label)}</span>
                        </button>`).join('')}
                </div>
                ${tabs.map((t, n) => `
                    <div class="tab-panel" role="tabpanel" id="panel-${t.id}" aria-labelledby="tab-${t.id}" ${n === 0 ? '' : 'hidden'}>
                        ${panels[t.id]}
                    </div>`).join('')}`
                    : '<div class="chart-empty">Este produto ainda não tem anúncios nos marketplaces.</div>'}`;

            $('#drawer').querySelectorAll('[data-desemp-id]').forEach(root => {
                const config = desempenhoConfigs.get(root.dataset.desempId);
                if (!config) throw new Error(`Configuração de desempenho ausente: ${root.dataset.desempId}`);
                bindDesempenho(root, config);
            });

            registrar('3 html montado', performance.now() - t0);

            $('#close').onclick = closeModal;

            const tabButtons = [...$('#drawer').querySelectorAll('[role="tab"]')];
            tabButtons.forEach((btn, n) => {
                btn.addEventListener('click', () => activateTab(btn));
                btn.addEventListener('keydown', e => {
                    if (!['ArrowLeft', 'ArrowRight'].includes(e.key)) return;
                    e.preventDefault();
                    const next = (n + (e.key === 'ArrowRight' ? 1 : tabButtons.length - 1)) % tabButtons.length;
                    tabButtons[next].focus();
                    activateTab(tabButtons[next]);
                });
            });

            $('#drawer').querySelectorAll('[data-listing-target]').forEach(button => {
                button.addEventListener('click', () => {
                    $('#drawer').querySelectorAll('[data-listing-target]').forEach(tab => {
                        tab.setAttribute('aria-pressed', String(tab === button));
                    });
                    $('#drawer').querySelectorAll('.listing-panel').forEach(panel => {
                        panel.hidden = panel.id !== button.dataset.listingTarget;
                    });
                });
            });

            $('#close').focus();
        } catch (e) {
            $('#drawer').innerHTML = `
            <div class="modal-head">
                <div class="grow">
                    <h2>Não foi possível carregar</h2>
                </div>
                <button class="close" id="close" type="button">Fechar</button>
            </div>
            <div class="error">
                ${esc(e.message)}
            </div>`;
            $('#close').onclick = closeModal;
        }
    }

    function activateTab(button) {
        $('#drawer').querySelectorAll('[role="tab"]').forEach(t => {
            const on = t === button;
            t.setAttribute('aria-selected', String(on));
            t.tabIndex = on ? 0 : -1;
        });
        $('#drawer').querySelectorAll('[role="tabpanel"]').forEach(p => {
            p.hidden = p.id !== button.getAttribute('aria-controls');
        });
    }

    function closeModal() {
        $('#overlay').classList.remove('open');
        previouslyFocused?.focus();
    }

    async function openFullHistory(button) {
        const marketplace = button.dataset.fullHistory;
        const id = button.dataset.historyId;
        const originalText = button.textContent;
        button.disabled = true;
        button.textContent = 'Carregando histórico…';
        try {
            const history = marketplace === 'ml' ? await Api.getMlFullHistory(id) : await Api.getAmazonFullHistory(id);
            const asc = [...history].reverse();
            const isMl = marketplace === 'ml';
            const chart = lineChart(asc.map(h => h.collected_at), isMl ? [
                { name: 'Seu preço', color: '#2b5fd9', values: asc.map(h => num(h.price)) },
                { name: 'Preço para ganhar', color: '#b93a32', dash: true, values: asc.map(h => num(h.price_to_win)) },
                { name: 'Preço do vencedor', color: '#d28a00', values: asc.map(h => num(h.catalog_winner_price) ?? num(h.buybox_winner_price)) },
            ] : [
                { name: 'Seu preço', color: '#2b5fd9', values: asc.map(h => num(h.our_price)) },
                { name: 'Preço do vencedor', color: '#ff9900', dash: true, values: asc.map(h => num(h.buybox_price)) },
            ], isMl ? mlHistoryNotes(asc, id) : amazonHistoryNotes(asc));

            const dialog = document.createElement('div');
            dialog.className = 'history-overlay';
            dialog.innerHTML = `<section class="history-dialog" role="dialog" aria-modal="true" aria-labelledby="full-history-title">
            <header><div><h2 id="full-history-title">Histórico completo de preço</h2>
            <p>${history.length.toLocaleString('pt-BR')} coletas · ${history.length ? date(asc[0].collected_at) + ' a ' + date(asc.at(-1).collected_at) : 'sem coletas'}</p></div>
            <button type="button" class="close" aria-label="Fechar histórico">Fechar</button></header>
            ${history.length ? chart : '<div class="chart-empty">Nenhuma coleta encontrada para este anúncio.</div>'}</section>`;
            document.body.append(dialog);

            const close = () => dialog.remove();
            dialog.querySelector('.close').addEventListener('click', close);
            dialog.addEventListener('click', e => { if (e.target === dialog) close() });
            dialog.addEventListener('keydown', e => { if (e.key === 'Escape') close() });
            dialog.querySelector('.close').focus();
        } catch (error) {
            toast(`Não foi possível carregar o histórico: ${error.message}`);
        } finally {
            button.disabled = false;
            button.textContent = originalText;
        }
    }

    document.addEventListener('click', e => {
        const button = e.target.closest?.('[data-full-history]');
        if (button) openFullHistory(button);
    });
    document.addEventListener('click', e => {
        const b = e.target.closest?.('[data-analise-item]');
        if (b) abrirAnalise(b.dataset.analiseItem, b.dataset.analiseNome);
    });

    return { openProduct, closeModal, openFullHistory };
}

