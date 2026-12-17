// Regras puras de estado de disputa do Mercado Livre.
// Sem imports e sem DOM: pode ser testado em Node (teste/ml-estado.mjs).

export const MOTIVO_NAO_INCLUIDO = 'item_not_opted_in';
export const MOTIVO_SAUDE = 'reputation_limit_reached';

const temMotivo = (reason, motivo) =>
    (Array.isArray(reason) ? reason : [reason]).includes(motivo);

/**
 * Decide o estado de disputa de um anúncio do Mercado Livre.
 *
 * @param {object}  d
 * @param {number|null} d.stock                 estoque disponível
 * @param {string}  d.status                    buybox_status normalizado (minúsculo, com _)
 * @param {string|null} d.winnerId              item_id do vencedor da Buy Box
 * @param {string}  d.itemId                    item_id deste anúncio
 * @param {boolean} d.ownBuyboxActive           este anúncio aparece como buybox_active no top10
 * @param {number|null} d.price                 preço deste anúncio
 * @param {number|null} d.winnerPrice           preço do vencedor
 * @param {boolean} d.semCatalogoVenda          sem catalog_product_id ou catálogo 404
 * @param {boolean|null} d.catalogListing       catalog_listing vindo da coleta
 * @param {string|string[]|null} d.reason       buybox_reason do próprio anúncio
 * @param {boolean} d.catalogoTemVencedor       algum anúncio do catálogo tem buybox_winner_item_id
 * @param {boolean} d.catalogoVencedorNosso     o vencedor do catálogo é um anúncio nosso
 * @param {boolean} d.catalogoTemReputacao      algum anúncio do catálogo tem reputation_limit_reached
 * @returns {{ state: string, gap: number|null }}
 */
export function estadoDisputaMl(d) {
    let gap = null;

    if (d.stock === 0) return { state: 'sem_estoque', gap };

    if (d.winnerId === d.itemId
        || d.ownBuyboxActive
        || (d.status === 'winning' && !d.winnerId)) {
        return { state: 'ganhando', gap };
    }

    // Sem catálogo: não há Buy Box para disputar.
    if (d.semCatalogoVenda) return { state: 'nao_listado_ativo', gap };

    // Saúde do próprio anúncio: o ML tira o anúncio da disputa, mesmo com a Buy Box existindo.
    if (temMotivo(d.reason, MOTIVO_SAUDE)) return { state: 'bloqueado_saude', gap };

    if (d.catalogListing === false && temMotivo(d.reason, MOTIVO_NAO_INCLUIDO)) {
        if (!d.catalogoTemVencedor) {
            // Sem vencedor no catálogo: se há anúncios irmãos com saúde limitada, a disputa está travada;
            // caso contrário, o catálogo não tem disputa nenhuma.
            return { state: d.catalogoTemReputacao ? 'bloqueado_saude' : 'nao_listado_ativo', gap };
        }
        if (d.catalogoVencedorNosso) return { state: 'outra_operacao_vencendo', gap };
        return { state: 'nao_incluido_buybox', gap };
    }

    if (d.price !== null && d.winnerPrice !== null) {
        gap = d.price - d.winnerPrice;
        return { state: gap > 0.005 ? 'perdendo_preco' : 'perdendo_outro', gap };
    }

    if (['competing', 'sharing_first_place'].includes(d.status)) {
        return { state: 'perdendo_outro', gap };
    }

    return { state: 'demais_anuncios', gap };
}
