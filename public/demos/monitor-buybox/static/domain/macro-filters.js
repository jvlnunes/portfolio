import { categoriaPerda, MOTIVOS_PERDA } from './marketplace-rules.js';

export const MACRO_ORDER = ['vencendo', 'perdendo', 'demais'];

export const MACROS = Object.freeze({
    vencendo: { label: 'Vencendo', cls: 's-win',  microTitulo: 'Detalhe' },
    perdendo: { label: 'Perdendo', cls: 's-lose', microTitulo: 'Motivo' },
    demais:   { label: 'Demais anúncios', cls: 's-none', microTitulo: 'Detalhe' },
});

export const MICROS = Object.freeze({
    vencendo: [
        { key: 'ganhando', label: 'Ganhando' },
        { key: 'outra_operacao', label: 'Outra operação ganhando' },
    ],
    perdendo: [
        { key: 'preco', label: 'Por preço' },
        ...MOTIVOS_PERDA,
    ],
    demais: [
        { key: 'sem_buybox', label: 'Sem Buy Box' },
        { key: 'buybox_disponivel', label: 'Buy Box disponível' },
        { key: 'encalhado', label: 'Encalhados' },
        { key: 'nao_listado', label: 'Não listados' },
        { key: 'outros', label: 'Outros' },
    ],
});

const VENCENDO = { ganhando: 'ganhando', outra_operacao_vencendo: 'outra_operacao' };
const PERDENDO = new Set(['perdendo_preco', 'perdendo_outro', 'fora_disputa', 'sem_estoque', 'bloqueado_saude']);
const DEMAIS = {
    nao_listado_ativo: 'sem_buybox',
    nao_incluido_buybox: 'buybox_disponivel',
    nao_listado: 'nao_listado',
    sem_dados: 'outros',
    demais_anuncios: 'outros',
    listado_shopee: 'outros',
};

export function microsDe(macro, ref, d = ref) {
    switch (macro) {
        case 'vencendo':
            return VENCENDO[ref.state] ? [VENCENDO[ref.state]] : [];
        case 'perdendo':
            if (!PERDENDO.has(ref.state)) return [];
            if (ref.state === 'bloqueado_saude') return ['reputation_limit_reached'];
            return [ref.state === 'perdendo_preco' ? 'preco' : categoriaPerda(ref)];
        case 'demais': {
            const out = [];
            if (d.custoAntigo) out.push('encalhado');
            if (DEMAIS[ref.state]) out.push(DEMAIS[ref.state]);
            return out;
        }
        default:
            return [];
    }
}

export const pertenceAoMacro = (macro, ref, d = ref) => microsDe(macro, ref, d).length > 0;

