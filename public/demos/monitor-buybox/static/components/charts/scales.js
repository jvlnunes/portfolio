export const TZ = 'America/Sao_Paulo';

export function timeTicks(times, maxTicks = 6) {
    if (times.length < 2) return [];
    const inicio = times[0], fim = times[times.length - 1];
    const horas = (fim - inicio) / 3600e3;
    const fmt = opts => new Intl.DateTimeFormat('pt-BR', { timeZone: TZ, ...opts });
    const diaSemana = fmt({ weekday: 'short' });
    const dia = fmt({ day: '2-digit', month: '2-digit' });
    const hora = fmt({ hour: '2-digit', minute: '2-digit' });
    const passos = [1, 2, 3, 6, 12, 24, 48, 72, 168];
    const passo = passos.find(p => horas / p <= maxTicks) ?? 168;
    const alinhamento = passo >= 24 ? 24 : passo;
    const ticks = [];
    const primeiro = Math.ceil(inicio / (alinhamento * 3600e3)) * alinhamento * 3600e3;
    for (let t = primeiro; t <= fim; t += passo * 3600e3) {
        const major = fmt({ hour: '2-digit', hourCycle: 'h23' }).format(new Date(t)) === '00';
        const label = passo >= 24 || major
            ? `${diaSemana.format(new Date(t)).replace('.', '')} ${dia.format(new Date(t))}`
            : hora.format(new Date(t));
        ticks.push({ t, label, major });
    }
    return ticks;
}

/** Limites do eixo Y ignorando 2% de cada ponta, para um pico isolado não achatar o gráfico. */
export function yDomain(values, { trim = 0.02, pad = 0.08 } = {}) {
    const ord = [...values].sort((a, b) => a - b);
    const q = p => ord[Math.round(p * (ord.length - 1))];
    let lo = q(trim), hi = q(1 - trim);
    if (hi === lo) { lo = ord[0]; hi = ord[ord.length - 1]; }
    const margem = (hi - lo) * pad || 1;
    return { min: lo - margem, max: hi + margem };
}

export function indiceMaisProximo(arr, v) {
    let lo = 0, hi = arr.length - 1;
    while (hi - lo > 1) {
        const m = (lo + hi) >> 1;
        arr[m] < v ? (lo = m) : (hi = m);
    }
    return Math.abs(arr[lo] - v) <= Math.abs(arr[hi] - v) ? lo : hi;
}
