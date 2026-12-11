export const JANELAS = Object.freeze([
    { key: 'coleta', label: 'Última coleta', ms: null },
    { key: 'hora', label: 'Última hora', ms: 60 * 60e3 },
    { key: 'dia', label: 'Último dia', ms: 24 * 60 * 60e3 },
    { key: 'semana', label: 'Última semana', ms: 7 * 24 * 60 * 60e3 },
]);

export const PRINCIPAIS = Object.freeze(['coleta', 'dia', 'semana']);

const toNum = v => (v === null || v === undefined || v === '' || isNaN(Number(v)) ? null : Number(v));
const fmt = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 3 });

export function variacoes(history, campo) {
    const [atual, ...anteriores] = history || [];
    if (!atual) return [];
    const agora = Date.parse(atual.collected_at);
    const valorAtual = toNum(atual[campo]);

    return JANELAS.map(j => {
        const limite = agora - (j.ms ?? 0);
        const base = j.ms === null
            ? anteriores[0]
            : anteriores.find(h => Date.parse(h.collected_at) <= limite);
        const valorBase = base ? toNum(base[campo]) : null;
        return {
            key: j.key,
            label: j.label,
            principal: PRINCIPAIS.includes(j.key),
            desde: base?.collected_at ?? null,
            valor: valorAtual,
            delta: valorAtual !== null && valorBase !== null ? valorAtual - valorBase : null,
        };
    });
}

export function formatDelta(delta) {
    if (delta === null) return { dir: 'vazio', text: 'sem base' };
    if (Math.abs(delta) < 1e-9) return { dir: 'igual', text: 'sem alteração' };
    return delta > 0
        ? { dir: 'sobe', text: `▲ +${fmt.format(delta)}` }
        : { dir: 'desce', text: `▼ ${fmt.format(delta)}` };
}
