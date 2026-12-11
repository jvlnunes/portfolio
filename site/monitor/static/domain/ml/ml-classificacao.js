export const GRUPOS_ML = Object.freeze({
    inserido: 'inserido',
    padrao_oculto: 'padrao_oculto',
    padrao_nao_inserido: 'padrao_nao_inserido',
    padrao_sem_buybox: 'padrao_sem_buybox',
});

export function resumoCatalogo(anuncios) {
    const porCatalogo = new Map();
    for (const a of anuncios) {
        if (!a.catalogId) continue;
        const r = porCatalogo.get(a.catalogId) ?? { temInserido: false, vencedor: null, ofertasOutros: 0 };
        if (a.catalogListing === true) {
            r.temInserido = true;
            r.vencedor ??= a.ptwWinnerId ?? null;
        }
        porCatalogo.set(a.catalogId, r);
    }
    return porCatalogo;
}

export function classificarAnuncioML(a, resumo, minhasIds) {
    if (a.catalogListing === true) {
        const vencedor = resumo?.vencedor;
        const outraOperacao = Boolean(vencedor && vencedor !== a.itemId && minhasIds.has(vencedor));
        return { grupo: GRUPOS_ML.inserido, outraOperacao, motivo: a.ptwStatus ?? 'sem_ptw' };
    }
    if (!a.catalogId) {
        return { grupo: GRUPOS_ML.padrao_sem_buybox, motivo: 'sem_catalogo' };
    }
    if (resumo?.temInserido) {
        return { grupo: GRUPOS_ML.padrao_oculto, motivo: 'catalogo_com_inserido_proprio' };
    }
    if (a.ptwHttp === 404) {
        return { grupo: GRUPOS_ML.padrao_sem_buybox, motivo: 'ptw_404' };
    }
    if ((resumo?.ofertasOutros ?? 0) > 0) {
        return { grupo: GRUPOS_ML.padrao_nao_inserido, motivo: 'catalogo_com_outros_vendedores' };
    }
    return { grupo: GRUPOS_ML.padrao_sem_buybox, motivo: 'sem_vencedor' };
}
