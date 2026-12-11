import { esc, money } from '../js/core/formatters.js';

const FIM_DO_DIA = '23:59:59-03:00';
const DIA_MS = 86400000;

/** Instante (ms) em que o rebate deixa de valer: fim do dia de data_final, no fuso de Brasília. */
export function fimDoRebate(valor) {
    if (!valor) return Infinity;
    const dia = String(valor).slice(0, 10);
    const ms = Date.parse(`${dia}T${FIM_DO_DIA}`);
    return Number.isNaN(ms) ? Infinity : ms;
}

/** Tempo restante até o fim do rebate, em texto curto para a interface. */
export function tempoRestante(valor, agora = Date.now()) {
    const fim = fimDoRebate(valor);
    if (!Number.isFinite(fim)) return { texto: 'Sem prazo', urgente: false, ms: Infinity };
    const ms = fim - agora;
    if (ms <= 0) return { texto: 'Encerrado', urgente: true, ms };

    const dias = Math.floor(ms / DIA_MS);
    const horas = Math.floor((ms % DIA_MS) / 3600000);
    const minutos = Math.floor((ms % 3600000) / 60000);
    let texto;
    if (dias > 0) texto = `${dias} ${dias === 1 ? 'dia' : 'dias'} restantes`;
    else if (horas > 0) texto = `${horas} h restantes`;
    else texto = `${minutos} min restantes`;

    return { texto, urgente: ms < 3 * DIA_MS, ms };
}

/** Data final formatada (dd/mm/aaaa), no fuso de Brasília. */
function dataFinal(valor) {
    const fim = fimDoRebate(valor);
    if (!Number.isFinite(fim)) return '—';
    return new Date(fim).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' });
}

/**
 * Um grupo por rebate do produto: a chave é operação + valor + data final.
 * O rebate pertence ao (SKU, operação), então os anúncios de uma mesma operação entram juntos.
 * filtro (opcional) escolhe quais anúncios entram.
 */
export function agruparRebates(item, filtro = null) {
    const grupos = new Map();
    (item?.listings || [])
        .filter(d => d.rebateUnitario > 0 && (!filtro || filtro(d)))
        .forEach(d => {
            const operacao = d.rebateOperacao || (d.mk === 'ml' ? d.accountCode : 'ES');
            const chave = `${operacao}|${d.rebateUnitario}|${String(d.rebateFim || '')}`;
            if (!grupos.has(chave)) {
                grupos.set(chave, { operacao, valor: d.rebateUnitario, fim: d.rebateFim, anuncios: [] });
            }
            grupos.get(chave).anuncios.push(d);
        });

    return [...grupos.values()]
        .map(g => ({ ...g, restante: tempoRestante(g.fim) }))
        .sort((a, b) => a.restante.ms - b.restante.ms);
}

/** Selos pequenos para o cabeçalho do modal: "ES · 2 dias restantes". */
export function rebateBadges(item, filtro = null) {
    return agruparRebates(item, filtro).map(g => {
        const titulo = `Rebate de ${money(g.valor)} por unidade · termina em ${dataFinal(g.fim)}`;
        return `<span class="badge ${g.restante.urgente ? 's-lose' : 's-win'} rebate-badge" title="${esc(titulo)}">Rebate ${esc(g.operacao)} · ${esc(g.restante.texto)}</span>`;
    }).join('');
}
