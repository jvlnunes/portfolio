import { esc, money, num, pct, date } from '../js/core/formatters.js';
import { promotionStatus, promotionLabel, promotionsOfStatus, TYPE_LABELS } from './promotions.js';
import { calcularMargem, MARGIN_RULES } from './margin-core.js';
import { campaignFacts, durationInfo, barraDuracao } from './campaign-profiles.js';
import { recebimentoEstimado } from './receipt.js';


export function normalizePromotion(promo) {
    const details = promo?.campaign_details && typeof promo.campaign_details === 'object'
        ? promo.campaign_details : {};
    return {
        ...details,
        ...promo,
        name: promo?.name || details.name,
        start_date: promo?.start_date || details.start_date,
        end_date: promo?.end_date || details.finish_date || details.end_date,
        finish_date: promo?.finish_date || details.finish_date || details.end_date,
        deadline_date: promo?.deadline_date || details.deadline_date,
        campaign_status: promo?.campaign_status || details.status,
    };
}

const TONE = {
    active: 's-win', started: 's-win',
    pending: 's-other', programmed: 's-other',
    candidate: 's-share',
};

function recebimentoNaCampanha(promo, d, price) {
    const comissao = num(d?.comissaoPct);
    const frete = num(d?.freteMarketplace);
    if (price === null || comissao === null || frete === null) return null;
    const efetiva = Math.max(0, comissao - reliefAmount(promo, d) / price);
    return recebimentoEstimado({ preco: price, comissao: efetiva, frete });
}

function typeName(promo) {
    const code = String(promo.type || '').toUpperCase();
    return TYPE_LABELS[code] || code || 'CAMPAIGN';
}

export function campaignChip(promotions, candidatasExternas = null) {
    const { active, scheduled, candidates } = campaignSummary(promotions);
    const nCandidatas = candidatasExternas ?? candidates.length;
    const main = active[0] || scheduled[0];
    if (main) {
        const isActive = Boolean(active[0]);
        const status = isActive ? promotionStatus(main) : 'pending';
        return `<span class="camp-chip ${TONE[status] || 's-none'}">Em campanha</span>`;
    }
    if (nCandidatas) {
        return `<span class="camp-chip s-share">${nCandidatas} Campanha${nCandidatas > 1 ? 's  disponíveis' : ' disponível'}</span>`;
    }
    return '<span class="camp-chip s-none">Sem campanha</span>';
}
const bankRelief = promo => {
    const original = num(promo.original_price);
    const meli = num(promo.meli_percentage);
    return original !== null && meli ? original * meli / 100 : 0;
};

function reliefAmount(promo, d) {
    if (String(promo.type || '').toUpperCase() === 'BANK') return bankRelief(promo);
    if (promo.boosted_offer !== true) return 0;
    return num(promo.discount_meli_boost_amount)
        ?? (num(promo.discount_meli_boosted_percentage) !== null && num(d.cost) !== null
            ? num(d.cost) * num(promo.discount_meli_boosted_percentage) / 100 : 0);
}

function marginAt(promo, d, priceOverride = null, reliefOverride = null) {
    const price = num(priceOverride) ?? num(promo.total_price_for_boosted_offer) ?? num(promo.price);
    if (!price || !d) return null;
    const boostAmount = reliefOverride ?? reliefAmount(promo, d);
    const commissionRelief = boostAmount > 0
        ? Math.min(boostAmount / price, num(d.comissaoPct) * MARGIN_RULES.fatorComissao)
        : 0;
    return calcularMargem({
        preco: price,
        custo: d.cost,
        comissao: d.comissaoPct, comissaoStatus: d.comissaoStatus, comissaoExposure: d.comissaoExposure,
        frete: d.freteMarketplace, freteStatus: d.freteStatus,
        difal: d.difalIsento ? 0 : MARGIN_RULES.difalMedio,
        difalIsento: d.difalIsento, tributacaoNcm: d.tributacaoNcm,
        descontoComissao: commissionRelief,
        promocoes: d.promocoes, promocoesStatus: d.promocoesStatus,
        rebate: d.rebateUnitario ?? 0,
    });
}

const positivo = value => (value !== null && value > 0 ? value : null);

export function precoDaCampanha(data, precoBase) {
    const informado = positivo(num(data.total_price_for_boosted_offer)) ?? positivo(num(data.price));
    if (informado !== null) return { valor: informado, estimado: false, origem: 'informado' };

    const base = num(data.original_price) ?? num(precoBase);
    const desconto = (num(data.meli_percentage) ?? 0) + (num(data.seller_percentage) ?? 0);
    if (base !== null && desconto > 0) {
        return { valor: Math.round(base * (1 - desconto / 100) * 100) / 100, estimado: true, origem: 'desconto' };
    }

    const sugerido = positivo(num(data.suggested_discounted_price));
    if (sugerido !== null) return { valor: sugerido, estimado: true, origem: 'sugerido' };

    return { valor: null, estimado: false, origem: null };
}

export function effectiveStatus(promo) {
    const item = promotionStatus(promo);
    const campanha = String(promo?.campaign_status || '').trim().toLowerCase();
    if (['active', 'started'].includes(item) && ['pending', 'programmed'].includes(campanha)) {
        return 'programmed';
    }
    return item;
}

export const isBenefit = p => String(p?.ref_id || '').startsWith('OFFER-');

const STARTED = ['active', 'started'];
const SCHEDULED = ['pending', 'programmed'];

const startTime = promo => {
    const t = Date.parse(normalizePromotion(promo).start_date);
    return Number.isNaN(t) ? Infinity : t;
};

const idOf = promo => String(promo.promotion_id || promo.id || '');

export function classifyCampaigns(promotions) {
    const campaigns = (promotions || []).filter(p => !isBenefit(p));
    const started = campaigns
        .filter(p => STARTED.includes(promotionStatus(p)))
        .sort((a, b) => {
            const diff = startTime(a) - startTime(b);
            return Number.isNaN(diff) ? idOf(a).localeCompare(idOf(b)) : diff;
        });
    const ativa = started[0] ?? null;
    const nomeAtiva = ativa ? (normalizePromotion(ativa).name || 'outra campanha') : '';

    return campaigns.flatMap(promo => {
        const status = promotionStatus(promo);
        if (promo === ativa) return [{ promo, grupo: 'active' }];
        if (STARTED.includes(status)) {
            return [{ promo, grupo: 'scheduled', nota: `Aguardando: "${nomeAtiva}" já está ativa neste anúncio.` }];
        }
        if (SCHEDULED.includes(status)) return [{ promo, grupo: 'scheduled' }];
        if (status === 'candidate') return [{ promo, grupo: 'candidate' }];
        return [];
    });
}

export function campaignSummary(promotions) {
    const all = promotions || [];
    const grupos = classifyCampaigns(all);
    const de = grupo => grupos.filter(x => x.grupo === grupo).map(x => x.promo);
    return {
        active: de('active'),
        scheduled: de('scheduled'),
        candidates: de('candidate'),
        benefits: promotionsOfStatus(all.filter(isBenefit), STARTED),
        notas: new Map(grupos.filter(x => x.nota).map(x => [x.promo, x.nota])),
    };
}

export function appliedCampaignSummary(diagnosis) {
    const { active, benefits } = campaignSummary(diagnosis?.promocoes || []);
    if (active.length !== 1) return null;

    const promo = active[0];
    const data = normalizePromotion(promo);
    const { valor, estimado } = precoDaCampanha(data, diagnosis.price);
    const benefit = benefits[0] ? normalizePromotion(benefits[0]) : null;
    const meliPrice = num(benefit?.price);
    const meliRelief = valor !== null && num(benefit?.meli_percentage)
        ? valor * num(benefit.meli_percentage) / 100 : null;

    return {
        name: data.name || typeName(data),
        type: typeName(data),
        pagamento: data.payment_method ?? null,
        price: valor,
        estimado,
        calc: valor !== null ? marginAt(data, diagnosis, valor) : null,
        meliPrice,
        meliCalc: meliPrice !== null && meliRelief !== null
            ? marginAt(data, diagnosis, meliPrice, meliRelief) : null,
    };
}

const dentroDaFaixa = (p, min, max) => (min === null || p >= min) && (max === null || p <= max);

function precosReferencia(data, d) {
    const min = positivo(num(data.min_discounted_price));
    const max = positivo(num(data.max_discounted_price));
    const candidatos = [
        {
            key: 'sugerido', label: 'Preço sugerido', sub: 'da campanha',
            price: positivo(num(data.suggested_discounted_price)),
        },
        {
            key: 'buybox', label: 'Vencer Buy Box', sub: 'empatar com o vencedor',
            price: positivo(num(d?.buyboxWinnerPrice ?? d?.buyboxPrice)),
        },
        {
            key: 'mercado', label: 'Vencer mercado', sub: 'price to win',
            price: positivo(num(d?.priceToWin)),
        },
        {
            key: 'entrada', label: 'Preço para entrar', sub: 'maior preço da faixa',
            price: max,
        },
    ];
    return candidatos
        .filter(r => r.price !== null)
        .map(r => ({
            ...r,
            dentro: dentroDaFaixa(r.price, min, max),
            margin: marginAt(data, d, r.price)?.margem ?? null,
        }));
}

function melhorReferencia(refs) {
    return refs
        .filter(r => r.dentro && r.margin !== null)
        .reduce((melhor, r) => (!melhor || r.margin > melhor.margin ? r : melhor), null);
}

const pctOrDash = value => (value === null || value === undefined ? '—' : pct(value));

function campaignRow(promo, d, currency, { candidate = false, ativa = false, benefit = null, statusEfetivo = null, nota = null } = {}) {
    const data = normalizePromotion(promo);
    const status = statusEfetivo ?? promotionStatus(data);
    const { headline } = durationInfo({ ...data, status });
    const originalPrice = num(data.original_price);
    const base = precoDaCampanha(data, d?.price);

    const refs = candidate || ativa ? precosReferencia(data, d) : [];

    const melhor = candidate ? melhorReferencia(refs) : null;

    const price = melhor ? melhor.price : base.valor;
    const estimado = melhor ? false : base.estimado;
    const margin = melhor
        ? melhor.margin
        : (price !== null ? marginAt(data, d, price)?.margem ?? null : null);
    const receives = recebimentoNaCampanha(data, d, price);
    const bar = barraDuracao(data);

    const extras = [];
    if (benefit && price !== null) {
        const meliPrice = num(benefit.price);
        const meliRelief = num(benefit.meli_percentage) ? price * num(benefit.meli_percentage) / 100 : null;
        const meliMargin = meliPrice !== null && meliRelief !== null
            ? marginAt(data, d, meliPrice, meliRelief)?.margem ?? null : null;
        if (meliPrice !== null) {
            extras.push({
                label: 'Preço Meli+', value: money(meliPrice, currency),
                note: `margem ${pctOrDash(meliMargin)}`,
            });
        }
    }

    let facts = campaignFacts(data, { currency, price, originalPrice, receives });

    if (refs.length) facts = facts.filter(f => f.label !== 'Preço sugerido');
    if (candidate) {
        facts = facts.filter(f => !['Faixa de preço', 'Você recebe'].includes(f.label));
    }
    const fields = [...facts, ...extras].filter(Boolean);

    const rangeText = (() => {
        const min = num(data.min_discounted_price), max = num(data.max_discounted_price);
        return min !== null && max !== null ? `${money(min, currency)} a ${money(max, currency)}` : null;
    })();
    const metaParts = candidate
        ? [rangeText && `faixa ${rangeText}`, receives !== null && `você recebe ${money(receives, currency)}`].filter(Boolean)
        : [];

    const deadlineChip = candidate && headline
        ? `<span class="camp-deadline-chip">Aderir até ${esc(headline.value ?? '—')}${headline.note ? ` · ${esc(headline.note)}` : ''}</span>`
        : '';
    const headlineHtml = headline && !candidate ? `
        <div class="camp-duration">
            <span>${esc(headline.label)}</span>
            <strong>${esc(headline.value ?? '—')}</strong>
            ${headline.note ? `<small>${esc(headline.note)}</small>` : ''}
        </div>` : '';

    const barHtml = bar ? `
        <div class="camp-timeline" role="img" aria-label="Período da campanha">
            ${bar.deadline ? `<span class="camp-deadline-label" style="left:${bar.deadline.pct.toFixed(1)}%">${esc(bar.deadline.label)}</span>` : ''}
            <div class="camp-track">
                <i style="width:${bar.progress.toFixed(1)}%"></i>
                ${bar.deadline ? `<span class="camp-deadline" style="left:${bar.deadline.pct.toFixed(1)}%"></span>` : ''}
            </div>
            <div class="camp-track-labels">
                <span>${esc(bar.startLabel)}</span>
                <span>${esc(bar.endLabel)}</span>
            </div>
        </div>` : '';

    const faixaTxt = (() => {
        const min = num(data.min_discounted_price), max = num(data.max_discounted_price);
        if (min === null && max === null) return null;
        if (min !== null && max !== null) return `Faixa da campanha: ${money(min, currency)} a ${money(max, currency)}`;
        return min !== null
            ? `Faixa da campanha: a partir de ${money(min, currency)}`
            : `Faixa da campanha: até ${money(max, currency)}`;
    })();

    const refsHtml = refs.length ? `
        <div class="camp-refs">
            <h5>Preços de referência</h5>
            ${faixaTxt ? `<p class="camp-faixa">${esc(faixaTxt)}</p>` : ''}
            <table class="price-table">
                <thead>
                    <tr><th>Preço</th><th>Valor</th><th>Margem</th></tr>
                </thead>
                <tbody>
                    ${refs.map(r => {
                        const classes = [
                            melhor && r.key === melhor.key ? 'pt-campanha' : '',
                            r.dentro ? '' : 'fora',
                        ].filter(Boolean).join(' ');
                        return `
                    <tr class="${classes}">
                        <th scope="row">${esc(r.label)}<small>${esc(r.dentro ? r.sub : 'fora da faixa da campanha')}</small></th>
                        <td>${money(r.price, currency)}</td>
                        <td class="${r.margin !== null && r.margin < 0 ? 'bad' : ''}">${pctOrDash(r.margin)}</td>
                    </tr>`;
                    }).join('')}
                </tbody>
            </table>
        </div>` : '';

    const fieldsHtml = fields.length ? `
        <dl class="camp-fields">
            ${fields.map(f => `
            <div>
                <dt>${esc(f.label)}</dt>
                <dd>${esc(f.value)}${f.note ? `<small>${esc(f.note)}</small>` : ''}</dd>
            </div>`).join('')}
        </dl>` : '';

    const priceTag = melhor
        ? `melhor: ${melhor.label.toLowerCase()}`
        : (base.origem === 'sugerido' ? 'sugerido' : 'estimado');

    return `
    <li class="camp-row${candidate ? ' is-candidate' : ''}">
        <details>
            <summary class="camp-summary">
                <span class="camp-top">
                    <span class="badge ${TONE[status] || 's-none'}">${esc(promotionLabel(data))}</span>
                    <span class="camp-type">${esc(typeName(data))}</span>
                    ${deadlineChip}
                </span>
                <span class="camp-line">
                    <span class="camp-name">${esc(data.name || 'Campanha')}</span>
                    <span class="camp-price">
                        ${originalPrice && price !== null && price < originalPrice ? `<s>${money(originalPrice, currency)}</s>` : ''}
                        <b>${price === null ? '—' : money(price, currency)}</b>
                        ${estimado || melhor ? `<small>${esc(priceTag)}</small>` : ''}
                    </span>
                    <span class="camp-margin ${margin !== null && margin < 0 ? 'bad' : ''}">${candidate ? 'Melhor margem' : 'Margem'} ${pctOrDash(margin)}</span>
                </span>
                ${metaParts.length ? `<span class="camp-meta">${metaParts.map(esc).join(' · ')}</span>` : ''}
            </summary>
            <div class="camp-body">
                ${nota ? `<p class="camp-nota">${esc(nota)}</p>` : ''}
                ${headlineHtml}
                ${barHtml}
                ${refsHtml}
                ${fieldsHtml}
            </div>
        </details>
    </li>`;
}


const deadlineTime = promo => {
    const t = Date.parse(normalizePromotion(promo).deadline_date);
    return Number.isNaN(t) ? Infinity : t;
};

export function campaignPanel(promotions, diagnosis, currency = 'BRL') {
    const { active, scheduled, candidates, benefits, notas } = campaignSummary(promotions);
    const benefit = active.length === 1 ? (benefits[0] || null) : null;
    const group = (title, list, optsFor) => list.length
        ? `<h4 class="camp-group">${title} <span>${list.length}</span></h4>
           <ul class="camp-list">${list.map(p => campaignRow(p, diagnosis, currency, optsFor(p))).join('')}</ul>`
        : '';

    const sortedCandidates = [...candidates].sort((a, b) => deadlineTime(a) - deadlineTime(b));
    const candidateBlock = sortedCandidates.length
        ? `<details class="camp-candidates">
               <summary class="camp-candidates-head">
                   <h4>${sortedCandidates.length} ${sortedCandidates.length === 1 ? 'campanha' : 'campanhas'} Disponíveis para adesão</h4>
               </summary>
               <ul class="camp-list">${sortedCandidates.map(p => campaignRow(p, diagnosis, currency, { candidate: true })).join('')}</ul>
           </details>`
        : '';

    const body = group('Em andamento', active, () => ({ benefit, ativa: true }))
        + group('Programadas', scheduled, p => ({ statusEfetivo: 'pending', nota: notas.get(p) ?? null }))
        + candidateBlock;

    return body || '<p class="sub">Nenhuma campanha ativa, programada ou disponível.</p>';
}


