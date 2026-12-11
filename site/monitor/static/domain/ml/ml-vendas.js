import { num } from '../../js/core/formatters.js';

const HORA = 3600e3;
const DIA = 24 * HORA;
const OFFSET_BR = -3 * HORA; // America/Sao_Paulo sem horário de verão desde 2019

const inicioDoDia = ms => Math.floor((ms + OFFSET_BR) / DIA) * DIA - OFFSET_BR;
const bucket = (ms, granularidade) => {
    const passo = granularidade === 'hora' ? HORA : DIA;
    return Math.floor((ms + OFFSET_BR) / passo) * passo - OFFSET_BR;
};

export function vendasPorIntervalo(history) {
    const pontos = (history || [])
        .map(h => ({ t: Date.parse(h.collected_at), v: num(h.sold_quantity) }))
        .filter(p => !Number.isNaN(p.t) && p.v !== null)
        .sort((a, b) => a.t - b.t);

    const intervalos = [];
    for (let i = 1; i < pontos.length; i++) {
        const unidades = pontos[i].v - pontos[i - 1].v;
        if (unidades < 0) continue;
        intervalos.push({ fim: pontos[i].t, unidades });
    }
    return intervalos;
}

// Atribui o aumento à coleta que detectou o novo total, inclusive nas viradas exatas.
const diaDoIntervalo = fim => bucket(fim, 'dia');

/** Vendas por hora (horário de Brasília) nos últimos `limiteDias` dias do calendário. */
export function agregarVendasHora(intervalos, { inicioHora = 0, fimHora = 24, limiteDias = 3, agora = Date.now() } = {}) {
    const ultimoDia = inicioDoDia(agora);
    const primeiroDia = ultimoDia - (limiteDias - 1) * DIA;

    const soma = new Map();
    let foraDaJanela = 0;
    intervalos.forEach(({ fim, unidades }) => {
        const horaInicio = bucket(fim, 'hora');
        const dia = diaDoIntervalo(horaInicio);
        if (dia < primeiroDia || dia > ultimoDia) return;
        const hora = Math.floor((horaInicio - dia) / HORA);
        if (hora < inicioHora || hora >= fimHora) { foraDaJanela += unidades; return; }
        const chave = horaInicio;
        soma.set(chave, (soma.get(chave) || 0) + unidades);
    });

    const barras = [];
    for (let dia = primeiroDia; dia <= ultimoDia; dia += DIA) {
        for (let h = inicioHora; h < fimHora; h++) {
            const inicio = dia + h * HORA;
            barras.push({ inicio, unidades: soma.get(inicio) ?? 0 });
        }
    }
    return { barras, foraDaJanela };
}

/** Vendas por dia nos últimos `limite` dias do calendário. */
export function agregarVendasDia(intervalos, limite = 30, agora = Date.now()) {
    const ultimo = inicioDoDia(agora);
    const primeiro = ultimo - (limite - 1) * DIA;
    // Deriva o total diário dos mesmos buckets horários para garantir que ambos os gráficos fechem.
    const horas = agregarVendasHora(intervalos, {
        inicioHora: 0,
        fimHora: 24,
        limiteDias: limite,
        agora,
    }).barras;
    const soma = new Map();
    horas.forEach(({ inicio, unidades }) => {
        const dia = bucket(inicio, 'dia');
        soma.set(dia, (soma.get(dia) || 0) + unidades);
    });

    const barras = [];
    for (let t = primeiro; t <= ultimo; t += DIA) barras.push({ inicio: t, unidades: soma.get(t) ?? 0 });
    return barras;
}

/** Unidades vendidas com fim no intervalo (de, ate]. */
export function vendasEntre(intervalos, de, ate) {
    return intervalos
        .filter(i => i.fim > de && i.fim <= ate)
        .reduce((total, i) => total + i.unidades, 0);
}

/** Hoje até agora contra ontem até o mesmo horário. */
export function comparativoMesmoHorario(intervalos, agora = Date.now()) {
    const inicioHoje = bucket(agora, 'dia');
    const inicioOntem = inicioHoje - DIA;
    const fimOntem = agora - DIA;
    const hoje = vendasEntre(intervalos, inicioHoje - 1, agora);
    const ontem = vendasEntre(intervalos, inicioOntem - 1, fimOntem);
    const cobertura = intervalos.some(i => i.fim > inicioOntem - 1 && i.fim <= fimOntem);
    return { hoje, ontem, delta: hoje - ontem, cobertura };
}

/** Converte [fim_ms, unidades] da série do servidor em intervalos {fim, unidades}. */
export function intervalosDeVendas(vendas) {
    return (vendas || []).map(([fim, unidades]) => ({ fim, unidades }));
}

export function intervalosDeVisitas(visitas) {
    return (visitas || []).map(([fim, visualizacoes]) => ({ fim, visualizacoes }));
}

export function agregarVisitasHora(intervalos, { limiteDias = 3, agora = Date.now() } = {}) {
    const ultimoDia = inicioDoDia(agora);
    const primeiroDia = ultimoDia - (limiteDias - 1) * DIA;
    const soma = new Map();
    intervalos.forEach(({ fim, visualizacoes }) => {
        const inicio = bucket(fim, 'hora');
        const dia = diaDoIntervalo(inicio);
        if (dia < primeiroDia || dia > ultimoDia) return;
        soma.set(inicio, (soma.get(inicio) || 0) + (visualizacoes || 0));
    });
    const barras = [];
    for (let dia = primeiroDia; dia <= ultimoDia; dia += DIA)
        for (let h = 0; h < 24; h++) {
            const inicio = dia + h * HORA;
            barras.push({ inicio, visualizacoes: soma.get(inicio) ?? 0 });
        }
    return barras;
}

export function agregarVisitasDia(intervalos, limite = 14, agora = Date.now()) {
    const horas = agregarVisitasHora(intervalos, { limiteDias: limite, agora });
    const soma = new Map();
    horas.forEach(({ inicio, visualizacoes }) => {
        const dia = bucket(inicio, 'dia');
        soma.set(dia, (soma.get(dia) || 0) + visualizacoes);
    });
    const ultimo = inicioDoDia(agora), primeiro = ultimo - (limite - 1) * DIA;
    const barras = [];
    for (let t = primeiro; t <= ultimo; t += DIA) barras.push({ inicio: t, visualizacoes: soma.get(t) ?? 0 });
    return barras;
}

/** Último registro com collected_at <= t (série em ordem crescente): o valor em vigor naquele instante. */
export function registroVigente(serie, t) {
    let atual = null;
    for (const p of serie || []) {
        if (Date.parse(p.collected_at) <= t) atual = p;
        else break;
    }
    return atual;
}

