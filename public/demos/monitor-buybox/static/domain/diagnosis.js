import { money, num, pct, normStatus } from '../js/core/formatters.js';
import { MARGIN_RULES, calcularMargem, difalDoItem } from './margin-core.js';
import { estadoDisputaMl } from './ml/ml-estado.js';
import { calcularMargemShopee } from './shopee/shopee-fees.js';

export const STATES = {
    ganhando: { label: 'Ganhando', short: 'Ganhando', cls: 's-win' },
    perdendo_preco: { label: 'Perdendo por preço', short: 'Perdendo por preço', cls: 's-lose' },
    perdendo_outro: { label: 'Perdendo, outros motivos', short: 'Perdendo, outros motivos', cls: 's-other' },
    nao_incluido_buybox: { label: 'Buybox Disponível', short: 'Não incluído em Buy Box', cls: 's-share' },
    bloqueado_saude: { label: 'Buy Box limitada pela saúde do anúncio', short: 'Saúde do anúncio', cls: 's-lose' },
    outra_operacao_vencendo: { label: 'Outra operação vencendo a Buy Box', short: 'Operação ganhando', cls: 's-win-soft' },
    fora_disputa: { label: 'Fora da disputa de catálogo', short: 'Fora da disputa', cls: 's-other' },
    sem_dados: { label: 'Sem dados de buybox', short: 'Sem dados', cls: 's-none' },
    sem_estoque: { label: 'Sem estoque', short: 'Sem estoque', cls: 's-stock' },
    nao_listado_ativo: { label: 'Sem Buybox', short: 'Buy Box indisponível', cls: 's-none' },
    demais_anuncios: { label: 'Demais anúncios', short: 'Investigar', cls: 's-none' },
    nao_listado: { label: 'Anúncios não listados', short: 'Não listado', cls: 's-none' },
    listado_shopee: { label: 'Listado na Shopee', short: 'Listado', cls: 's-none' },
};

export const STATE_ORDER = Object.keys(STATES);
export const ESTADOS_NAO_LISTADOS = ['nao_listado'];
export const NEGATIVE_MARGIN = 'margem_negativa';

export const GRUPOS = {
    ganhando: {
        label: 'Vencendo Buybox',
        membros: ['ganhando', 'outra_operacao_vencendo']
    },
    perdendo_outro: {
        label: 'Perdendo, outros motivos',
        membros: ['perdendo_outro', 'fora_disputa', 'sem_estoque']
    },
};
export const SUBESTADOS_DO_GRUPO = new Set(['outra_operacao_vencendo', 'fora_disputa', 'sem_estoque', 'listado_shopee']);
export const estadoPertence = (state, filtro) => GRUPOS[filtro] ? GRUPOS[filtro].membros.includes(state) : state === filtro;
export const rotuloFiltro = id => GRUPOS[id]?.label ?? STATES[id]?.label ?? String(id);

export function stateInfo(state) {
    return STATES[state] || {
        label: String(state || 'Sem dados'),
        short: String(state || 'Sem dados'),
        cls: 's-none',
    };
}

function margin(price, cost, fee) {
    if (price === null || !cost) return null;
    return (price * (1 - fee) - cost) / price;
}

export function amazonMarginAt(d, preco) {
    const base = { preco, custo: d.cost, margem: null, motivo: null };
    if (preco === null || preco === undefined || !Number.isFinite(Number(preco)) || Number(preco) <= 0) {
        return { ...base, motivo: 'Preço indisponível' };
    }
    if (d.cost === null || d.cost === undefined || !Number.isFinite(Number(d.cost))) {
        return { ...base, motivo: 'Custo não encontrado' };
    }
    if (Number(d.cost) < 0) return { ...base, motivo: 'Rebate maior que o custo' };

    const estimate = d.amazonFeeEstimate;
    if (!estimate || estimate.status !== 'ok') {
        return { ...base, motivo: 'Taxas Amazon ainda não consultadas para este anúncio' };
    }
    if (Math.abs(Number(estimate.price) - Number(preco)) > 0.005) {
        return { ...base, motivo: 'Taxas Amazon consultadas para outro preço' };
    }
    if (estimate.fulfilled_by_amazon !== true) {
        return { ...base, motivo: 'Frete FBM ainda não identificado; margem completa indisponível' };
    }

    const totalFees = Number(estimate.total_fees);
    if (!Number.isFinite(totalFees) || totalFees < 0) {
        return { ...base, motivo: 'Estimativa de taxas Amazon inválida' };
    }
    const liquid = Number(preco) - totalFees;
    if (liquid <= 0) return { ...base, motivo: 'Taxas Amazon iguais ou maiores que o preço' };
    const difal = difalDoItem({ difal_isento: d.difalIsento === true });
    return {
        ...base,
        preco: Number(preco),
        custo: Number(d.cost),
        comissao: Number(estimate.referral_fee) / Number(estimate.price),
        taxasAmazon: totalFees,
        outrosEncargosAmazon: Number(estimate.other_fees),
        liquido: liquid,
        difal,
        difalIsento: d.difalIsento === true,
        tributacaoNcm: d.tributacaoNcm,
        margem: 1 - Number(d.cost) / liquid - MARGIN_RULES.taxaFixa - difal,
    };
}

function build(marketplace, item, state, price, target, gap, buyboxPrice, fee, alvo) {
    const cost = num(item.cost);
    const marginNow = margin(price, cost, fee);
    const marginTarget = target !== null ? margin(target, cost, fee) : null;
    return {
        mk: marketplace, state, price, target, gap, buyboxPrice, cost, marginNow, marginTarget,
        alvo,
        fee,
        marginAlvo: alvo !== null && alvo !== undefined ? margin(alvo, cost, fee) : null,
        gapPct: gap !== null && target ? gap / target : null,
        belowCost: marginTarget !== null && marginTarget < 0,
        outOfTop5: marketplace === 'amz' && state === 'perdendo_outro' && num(item.amazon_our_price) === null,
    };
}

const motivosDe = listing => {
    const reason = listing?.buybox_reason;
    return Array.isArray(reason) ? reason : (reason ? [reason] : []);
};

/**
 * Agrega por catálogo, em todas as contas, o que a regra de disputa precisa:
 * se há vencedor, se o vencedor é nosso e se algum anúncio do catálogo tem limite de saúde.
 */
export function agregarCatalogos(items) {
    const nossos = new Set();
    items.forEach(item => (item.ml_listings || []).forEach(listing => {
        if (listing.ml_item_id) nossos.add(String(listing.ml_item_id));
    }));

    const porCatalogo = new Map();
    items.forEach(item => (item.ml_listings || []).forEach(listing => {
        const catalogo = listing.catalog_product_id;
        if (!catalogo) return;
        const chave = String(catalogo);
        const r = porCatalogo.get(chave) ?? { temVencedor: false, vencedorNosso: false, temReputacao: false };
        if (listing.buybox_winner_item_id) {
            r.temVencedor = true;
            if (nossos.has(String(listing.buybox_winner_item_id))) r.vencedorNosso = true;
        }
        if (motivosDe(listing).includes('reputation_limit_reached')) r.temReputacao = true;
        porCatalogo.set(chave, r);
    }));
    return porCatalogo;
}

function diagnoseMl(item, listing, fees, catalogos = new Map()) {
    const DIAS_CUSTO_ANTIGO = 180;
    function idadeCustoDias(dataNota) {
        if (!dataNota) return null;
        const dias = (Date.now() - new Date(dataNota).getTime()) / 86400000;
        return Math.floor(dias);
    }

    const source = listing ? {
        ...item, ml_item_id: listing.ml_item_id, ml_title: listing.title,
        ml_price: listing.price, ml_currency: listing.currency_code,
        ml_stock: listing.available_quantity, ml_sold: listing.sold_quantity,
        ml_listing_type_name: listing.listing_type_name || listing.listing_type_id,
        ml_buybox_status: listing.buybox_status, ml_buybox_reason: listing.buybox_reason, ml_price_to_win: listing.price_to_win,
        ml_buybox_price: listing.current_buybox_price, ml_collected_at: listing.collected_at,
        buybox_active: listing.buybox_active,
        account_code: listing.account_code, account_name: listing.account_name,
        cost: listing.cost, cost_original: listing.cost_original, cost_cnpj: listing.cost_cnpj,
        cost_codigo: listing.cost_codigo, cost_data: listing.cost_data,
        rebate_unitario: listing.rebate_unitario, rebate_fim: listing.rebate_fim,
        comissao_pct: listing.comissao_pct, comissao_status: listing.comissao_status,
        comissao_exposure: listing.comissao_exposure,
        frete_marketplace: listing.frete_marketplace, frete_status: listing.frete_status,
        promocoes: listing.promocoes, promocoes_status: listing.promocoes_status,
        promocoes_candidatas: listing.promocoes_candidatas,
        tributacao_ncm: listing.tributacao_ncm, difal_isento: listing.difal_isento,
        seller_sku: listing.seller_sku, ml_image_url: listing.listing_image_url,
        ml_listing_status: listing.listing_status,
        ml_catalog_id: listing.catalog_product_id,
        ml_catalogo_404: listing.catalogo_404,
        ml_listing_type_id: listing.listing_type_id,
        ml_winner_item_id: listing.buybox_winner_item_id,
        ml_winner_price: listing.buybox_winner_price,
        ml_top10_geral: listing.top10_geral,
        ml_catalog_listing: listing.catalog_listing,
        ml_ptw_http: listing.ptw_http,
        ml_winner_listing_type_id: listing.winner_listing_type_id,
        ml_ofertas_status: listing.ofertas_status,
    } : item;
    if (!source.ml_item_id) return null;

    const catalogo = catalogos.get(String(source.ml_catalog_id || '')) ?? {};

    const price = num(source.ml_price);
    const status = normStatus(source.ml_buybox_status);
    const semCatalogo = !source.ml_catalog_id;
    const semCatalogoVenda = semCatalogo || Boolean(source.ml_catalogo_404);
    const priceToWin = semCatalogo ? null : num(source.ml_price_to_win);
    const apiWinnerId = source.ml_winner_item_id ? String(source.ml_winner_item_id) : null;
    const offers = Array.isArray(source.ml_top10_geral) ? source.ml_top10_geral : [];
    const winnerOffer = offers.find(offer => String(offer.item_id ?? offer.ml_item_id ?? '') === apiWinnerId)
        || offers.find(offer => offer.buybox_active === true)
        || null;
    const winnerId = apiWinnerId ?? (winnerOffer?.buybox_active
        ? String(winnerOffer.item_id ?? winnerOffer.ml_item_id ?? '') || null
        : null);
    const winnerPrice = num(source.ml_winner_price) ?? num(winnerOffer?.price) ?? num(source.ml_buybox_price);
    const ownBuyboxActive = offers.some(offer =>
        String(offer.item_id ?? offer.ml_item_id ?? '') === String(source.ml_item_id)
        && offer.buybox_active === true);

    const { state, gap } = estadoDisputaMl({
        stock: num(source.ml_stock),
        status,
        winnerId,
        itemId: String(source.ml_item_id),
        ownBuyboxActive,
        price,
        winnerPrice,
        semCatalogoVenda,
        catalogListing: source.ml_catalog_listing,
        reason: source.ml_buybox_reason,
        catalogoTemVencedor: catalogo.temVencedor === true,
        catalogoVencedorNosso: catalogo.vencedorNosso === true,
        catalogoTemReputacao: catalogo.temReputacao === true,
    });

    const targetForMargin = state === 'perdendo_preco' ? winnerPrice : null;
    const marginArgs = {
        custo: num(source.cost),
        comissao: num(source.comissao_pct),
        comissaoStatus: source.comissao_status,
        comissaoExposure: source.comissao_exposure,
        frete: num(source.frete_marketplace),
        freteStatus: source.frete_status,
        difal: difalDoItem(source),
        difalIsento: source.difal_isento === true,
        rebate: num(source.rebate_unitario) ?? 0,
        promocoes: Array.isArray(source.promocoes) ? source.promocoes : [],
        promocoesStatus: source.promocoes_status,
        tributacaoNcm: source.tributacao_ncm,
    };
    const calcNow = calcularMargem({ ...marginArgs, preco: price });
    const calcTarget = targetForMargin !== null
        ? calcularMargem({ ...marginArgs, preco: targetForMargin })
        : null;
    const diagnosis = build('ml', source, state, price, targetForMargin, gap,
        winnerPrice, fees.mercado_livre);

    return {
        ...diagnosis,
        marginNow: calcNow.margem,
        marginTarget: calcTarget?.margem ?? null,
        marginAlvo: calcTarget?.margem ?? null,
        marginDetail: { now: calcNow, target: calcTarget },
        marginArgs,
        belowCost: calcTarget?.margem !== null && calcTarget?.margem !== undefined && calcTarget.margem < 0,
        priceToWin,
        accountCode: source.account_code || 'MG',
        accountName: source.account_name || `Mercado Livre · ${source.account_code || 'MG'}`,
        mlItemId: source.ml_item_id, mlListingType: source.ml_listing_type_name,
        sellerSku: source.seller_sku,
        catalogId: source.ml_catalog_id,
        catalogo404: Boolean(source.ml_catalogo_404),
        stock: num(source.ml_stock), sold: num(source.ml_sold), buyboxReason: source.ml_buybox_reason,
        responsavel: source.responsavel_compras,
        custoIdadeDias: idadeCustoDias(source.cost_data),
        custoAntigo: (idadeCustoDias(source.cost_data) ?? -1) > DIAS_CUSTO_ANTIGO,
        custoOriginal: num(source.cost_original),
        rebateUnitario: num(source.rebate_unitario) ?? 0,
        rebateFim: source.rebate_fim ?? null,
        comissaoPct: num(source.comissao_pct),
        comissaoStatus: source.comissao_status,
        comissaoExposure: source.comissao_exposure,
        freteMarketplace: num(source.frete_marketplace),
        freteStatus: source.frete_status,
        tributacaoNcm: source.tributacao_ncm,
        difalIsento: source.difal_isento === true,
        promocoes: Array.isArray(source.promocoes) ? source.promocoes : [],
        promocoesCandidatas: source.promocoes_candidatas ?? 0,
        promocoesStatus: source.promocoes_status,
        buyboxWinnerId: winnerId,
        buyboxWinnerPrice: winnerPrice,
        buyboxStatus: status,
        catalogListing: source.ml_catalog_listing,
        ptwHttp: source.ml_ptw_http,
        top10General: offers,
        winnerListingTypeId: source.ml_winner_listing_type_id ?? null,
        ofertasStatus: source.ml_ofertas_status ?? null,
        listingTypeId: source.ml_listing_type_id ?? null,
        buyboxActive: source.buybox_active === true
            || ['winning', 'sharing_first_place'].includes(status),
        rebateOperacao: source.account_code || 'MG',
    };
}

function diagnoseAmazon(item, fees) {
    if (!item.asin) return null;
    const ours = num(item.amazon_our_price), winner = num(item.amazon_winner_price);
    let state, gap = null;
    if (winner === null && ours === null) state = 'sem_dados';
    else if (item.amazon_winner_is_ours) state = 'ganhando';
    else if (ours === null) state = 'perdendo_outro';
    else {
        gap = winner !== null ? ours - winner : null;
        state = gap !== null && gap > 0.005 ? 'perdendo_preco' : 'perdendo_outro';
    }
    const diagnosis = build('amz', item, state, ours, state === 'perdendo_preco' ? winner : null, gap, winner, fees.amazon, winner);
    const marginArgs = {
        cost: num(item.cost),
        amazonFeeEstimate: item.amazon_fee_estimate,
        difalIsento: item.amazon_difal_isento === true,
        tributacaoNcm: item.amazon_tributacao_ncm,
    };
    const marginNow = amazonMarginAt(marginArgs, ours);
    return {
        ...diagnosis,
        amazonMargem: item.amazon_margem ?? null,
        marginNow: marginNow.margem,
        marginTarget: null,
        marginAlvo: null,
        marginDetail: { now: marginNow, target: null },
        amazonFeeEstimate: item.amazon_fee_estimate,
        amazonFulfilledByAmazon: item.amazon_is_fulfilled_by_amazon,
        difalIsento: marginArgs.difalIsento,
        tributacaoNcm: marginArgs.tributacaoNcm,
        stock: num(item.amazon_stock),
        custoOriginal: num(item.amazon_cost_original),
        rebateUnitario: num(item.amazon_rebate_unitario) ?? 0,
        rebateFim: item.amazon_rebate_fim ?? null,
        rebateOperacao: 'ES',
    };
}

const DIAS_CUSTO_ANTIGO_SHOPEE = 180;

/** Anúncio Shopee: sem Buy Box, a margem depende da taxa da Shopee, ainda não configurada. */
function diagnoseShopee(item) {
    if (!item.shopee_item_id) return null;

    const price = num(item.shopee_price);
    const cost = num(item.shopee_cost);
    const difalIsento = item.shopee_difal_isento === true;
    const difal = difalDoItem({ difal_isento: difalIsento });
    const calcNow = calcularMargemShopee({ preco: price, custo: cost, difal, difalIsento });

    const referencias = [
        ...(item.mlListings || [])
            .filter(d => d.priceToWin !== null && d.priceToWin !== undefined)
            .map(d => ({ label: `Vencer ML · ${d.accountCode}`, price: num(d.priceToWin) })),
        ...(item.amz && item.amz.buyboxPrice !== null && item.amz.buyboxPrice !== undefined
            ? [{ label: 'Buy Box Amazon', price: num(item.amz.buyboxPrice) }] : []),
    ].filter(r => r.price !== null);

    const idade = item.shopee_cost_data
        ? Math.floor((Date.now() - new Date(item.shopee_cost_data).getTime()) / 86400000)
        : null;

    return {
        mk: 'shp',
        state: 'listado_shopee',
        price,
        cost,
        target: null,
        gap: null,
        buyboxPrice: null,
        marginNow: calcNow.margem,
        marginTarget: null,
        marginAlvo: null,
        alvo: null,
        fee: null,
        gapPct: null,
        belowCost: false,
        outOfTop5: false,
        marginDetail: { now: calcNow, target: null },
        referencias,
        accountCode: 'ES',
        accountName: 'Shopee · ES',
        shopeeItemId: item.shopee_item_id,
        shopeeShopId: item.shopee_shop_id,
        sellerSku: item.shopee_sku,
        listingStatus: item.shopee_status,
        stock: num(item.shopee_stock),
        sold: num(item.shopee_sold),
        hasPromotion: item.shopee_has_promotion === true,
        custoOriginal: num(item.shopee_cost_original),
        rebateUnitario: num(item.shopee_rebate_unitario) ?? 0,
        rebateFim: item.shopee_rebate_fim ?? null,
        rebateOperacao: 'ES',
        custoIdadeDias: idade,
        custoAntigo: (idade ?? -1) > DIAS_CUSTO_ANTIGO_SHOPEE,
        collectedAt: item.shopee_collected_at,
        buyboxActive: false,
    };
}

export function diagnosisText(diagnosis) {
    switch (diagnosis.state) {
        case 'ganhando': return `Você está vencendo a buybox${diagnosis.price !== null ? ` a ${money(diagnosis.price)}` : ''}.`;
        case 'perdendo_preco':
            return `Seu preço está ${money(diagnosis.gap)} (${pct(diagnosis.gapPct)}) acima do vencedor: ${money(diagnosis.buyboxWinnerPrice)}.`;
        case 'nao_incluido_buybox':
            return 'A Buy Box deste catálogo está disponível e este anúncio não está incluído na disputa. Avalie o Top 5 para entrar.';
        case 'bloqueado_saude':
            return 'A Buy Box existe, mas o Mercado Livre tirou este anúncio da disputa pela saúde do anúncio (reputação limitada). Corrigir o anúncio é o caminho para voltar a disputar.';
        case 'fora_disputa': return 'O anúncio está fora da disputa de catálogo; a API ainda pode retornar ofertas do produto.';
        case 'sem_buybox': return 'O catálogo não tem uma Buy Box disponível nesta coleta.';
        case 'perdendo_outro':
            return diagnosis.outOfTop5
                ? 'Sua oferta não aparece no Top 5.'
                : 'A API indica que sua oferta não está vencendo, mas os dados não apontam preço como causa.';

        case 'nao_listado':
            return 'O anúncio não está listado no catálogo do Mercado Livre.';

        case 'nao_listado_ativo':
            return 'Este anúncio não tem catálogo no Mercado Livre, ou o catálogo não tem disputa de Buy Box. O preço e a margem vêm do próprio anúncio e das campanhas.';

        case 'outra_operacao_vencendo':
            return 'Outra operação sua está vencendo a Buy Box deste SKU.';
        case 'demais_anuncios':
            return 'Ainda não foi possível classificar este anúncio com os dados atuais; precisa de investigação.';

        default: return 'A API não retornou dados de disputa para este anúncio.';
    }
}

export function marginText(diagnosis) {
    if (!diagnosis.cost) return 'Custo não encontrado no Supabase.';
    const now = diagnosis.marginNow === null ? '—' : pct(diagnosis.marginNow);
    if (diagnosis.marginTarget === null) return `Margem hoje <b>${now}</b> · custo ${money(diagnosis.cost)}`;
    const target = diagnosis.belowCost
        ? `<span class="bad">${pct(diagnosis.marginTarget)} (abaixo do custo)</span>`
        : `<b>${pct(diagnosis.marginTarget)}</b>`;
    return `Margem hoje <b>${now}</b> · no preço-alvo ${target}`;
}

export function classify(items, fees) {
    const catalogos = agregarCatalogos(items);

    items.forEach(item => {
        item.mlListings = (item.ml_listings || []).map(listing => diagnoseMl(item, listing, fees, catalogos)).filter(Boolean);
        if (!item.mlListings.length && item.ml_item_id) item.mlListings = [diagnoseMl(item, null, fees, catalogos)];
        item.ml = item.mlListings[0] || null;
        item.amz = diagnoseAmazon(item, fees);
        item.shp = diagnoseShopee(item);
        if (item.amz) item.amz.sellerSku = item.amazon_seller_sku;
        item.listings = [...item.mlListings, item.amz, item.shp].filter(Boolean);
    });

    const catalogosGanhando = new Set(
        items.flatMap(item => item.mlListings)
            .filter(d => d.state === 'ganhando' && d.catalogId)
            .map(d => String(d.catalogId))
    );

    return items.map(item => {
        const propria = new Set(item.all_ml_item_ids || item.mlListings.map(d => String(d.mlItemId)));
        const keyCatalog = d => String(d.catalogId || '');
        const keyCatalogType = d => `${keyCatalog(d)}|${d.listingTypeId || ''}`;
        const catalogsWithOwnInserted = new Set(item.mlListings
            .filter(d => d.catalogId && d.catalogListing === true)
            .map(keyCatalog));
        const insertedWinners = new Map();

        for (const d of item.mlListings) {
            if (d.catalogListing !== true || !d.catalogId || !d.buyboxWinnerId) continue;
            const key = keyCatalogType(d);
            const current = insertedWinners.get(key);
            const isWinner = d.buyboxWinnerId === String(d.mlItemId) || d.buyboxStatus === 'winning';
            if (!current || (isWinner && !current.isWinner)) {
                insertedWinners.set(key, {
                    itemId: d.buyboxWinnerId,
                    price: d.buyboxWinnerPrice,
                    sourceItemId: String(d.mlItemId),
                    isWinner,
                });
            }
        }

        item.mlListings.forEach(d => {
            if (d.catalogId && d.catalogListing === false && catalogsWithOwnInserted.has(keyCatalog(d))) {
                d.ocultoPorInseridoCatalogo = true;
            }

            if (!d.buyboxWinnerId && d.catalogId && d.state !== 'nao_incluido_buybox') {
                const siblingWinner = insertedWinners.get(keyCatalogType(d));
                if (siblingWinner) {
                    d.buyboxWinnerId = siblingWinner.itemId;
                    d.buyboxWinnerPrice = siblingWinner.price;
                    d.buyboxPrice = siblingWinner.price;
                    d.winnerDataSourceItemId = siblingWinner.sourceItemId;
                    // Só reclassifica pelo preço quando a regra não teve dados suficientes para decidir.
                    if (d.price !== null && siblingWinner.price !== null
                        && ['demais_anuncios', 'perdendo_outro'].includes(d.state)) {
                        d.gap = d.price - siblingWinner.price;
                        d.target = siblingWinner.price;
                        d.gapPct = siblingWinner.price ? d.gap / siblingWinner.price : null;
                        d.state = d.gap > 0.005 ? 'perdendo_preco' : 'perdendo_outro';
                    }
                }
            }

            d.catalogoComVencedor = Boolean(d.catalogId && d.buyboxWinnerId && !d.catalogo404);
            d.emDisputa = d.catalogListing === true
                || !d.catalogoComVencedor
                || d.buyboxWinnerId === String(d.mlItemId)
                || d.buyboxActive === true;
            if (['ganhando', 'bloqueado_saude'].includes(d.state)) return;

            if (d.buyboxWinnerId && d.buyboxWinnerId !== String(d.mlItemId) && propria.has(d.buyboxWinnerId)) {
                d.state = 'outra_operacao_vencendo';
            }

            if (d.catalogId
                && catalogosGanhando.has(String(d.catalogId))
                && !['sem_estoque', 'nao_incluido_buybox', 'bloqueado_saude'].includes(d.state)) {
                d.state = 'outra_operacao_vencendo';
            }
        });

        return item;
    });
}

