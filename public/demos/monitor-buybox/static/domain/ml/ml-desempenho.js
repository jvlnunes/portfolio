import { money, number, num } from '../../js/core/formatters.js';
import {
    agregarVendasDia,
    agregarVendasHora,
    agregarVisitasDia,
    agregarVisitasHora,
    comparativoMesmoHorario,
    intervalosDeVendas,
    intervalosDeVisitas,
    registroVigente,
    vendasEntre,
} from './ml-vendas.js';

const DIA = 24 * 3600e3;
const VENDAS_DIAS = 14;
const VENDAS_HORAS_DIAS = 3;

function variacaoTexto(delta, referencia, fmt) {
    if (delta === null) return { dir: 'vazio', texto: 'sem dado para comparar' };
    if (Math.abs(delta) < 1e-9) return { dir: 'igual', texto: '■ sem alteração' };
    const hora = new Date(referencia).toLocaleTimeString('pt-BR', {
        timeZone: 'America/Sao_Paulo',
        hour: '2-digit',
        minute: '2-digit',
    });
    const sobe = delta > 0;
    return {
        dir: sobe ? 'sobe' : 'desce',
        texto: `${sobe ? '▲ +' : '▼ -'}${fmt(Math.abs(delta))} vs ontem ${hora}`,
    };
}

function variacaoPrecoOntem(precos, agora) {
    const alvo = agora - DIA;
    const ontem = registroVigente(precos, alvo);
    if (!ontem) return { dir: 'vazio', texto: '' };
    const hoje = registroVigente(precos, agora);
    const precoHoje = num(hoje?.price), precoOntem = num(ontem?.price);
    const delta = precoHoje !== null && precoOntem !== null ? precoHoje - precoOntem : null;
    return variacaoTexto(delta, alvo, money);
}

function fmtBucket(granularidade) {
    return ms => {
        const opts = granularidade === 'hora'
            ? { day: '2-digit', month: '2-digit', hour: '2-digit' }
            : { day: '2-digit', month: '2-digit' };
        const label = new Intl.DateTimeFormat('pt-BR', {
            timeZone: 'America/Sao_Paulo',
            ...opts,
        }).format(new Date(ms)).replace(', ', ' ');
        return granularidade === 'hora' ? `${label}h` : label;
    };
}

export function adaptarDesempenhoMl({ id, listing, serie, precoChart }, { barChart }) {
    const intervalos = intervalosDeVendas(serie.vendas);
    const visitas = intervalosDeVisitas(serie.visitas);
    const visitasAcumuladas = serie.visitas_acumuladas || [];
    const agora = Date.now();
    const cmpVendas = comparativoMesmoHorario(intervalos, agora);
    const horaComparativo = new Date(agora - DIA).toLocaleTimeString('pt-BR', {
        timeZone: 'America/Sao_Paulo',
        hour: '2-digit',
        minute: '2-digit',
    });
    const setaVendas = cmpVendas.cobertura
        ? cmpVendas.delta === 0
            ? { dir: 'igual', texto: `■ igual a ontem até ${horaComparativo}` }
            : {
                dir: cmpVendas.delta > 0 ? 'sobe' : 'desce',
                texto: `${cmpVendas.delta > 0 ? '▲ +' : '▼ '}${cmpVendas.delta} vs ontem até ${horaComparativo} (${number(cmpVendas.ontem)})`,
            }
        : { dir: 'vazio', texto: '' };
    const precoVar = variacaoPrecoOntem(serie.precos, agora);
    const precoAtual = num(listing.price);
    const ultimas24 = vendasEntre(intervalos, agora - DIA, agora);
    const vistasNoPeriodo = visitas.reduce((total, ponto) => total + ponto.visualizacoes, 0);
    const inicioPeriodo = visitas.length ? Math.min(...visitas.map(ponto => ponto.fim)) - 1 : 0;
    const fimPeriodo = visitas.length ? Math.max(...visitas.map(ponto => ponto.fim)) : 0;
    const vendasNoPeriodo = visitas.length ? vendasEntre(intervalos, inicioPeriodo, fimPeriodo) : 0;
    const conversaoPeriodo = vistasNoPeriodo > 0
        ? `${(100 * vendasNoPeriodo / vistasNoPeriodo).toLocaleString('pt-BR', { maximumFractionDigits: 2 })}%`
        : '—';
    const totalVisitas = visitasAcumuladas.length
        ? visitasAcumuladas[visitasAcumuladas.length - 1][1]
        : listing.visits_total;
    const notaVisitas = listing.visits_period === 'dia'
        ? 'acumulado de hoje, consultado no Mercado Livre'
        : 'contador móvel de até 2 anos do Mercado Livre';

    const barrasDeVendas = granularidade => {
        if (!intervalos.length) return '<div class="chart-empty">Sem histórico suficiente para calcular as vendas por período.</div>';
        const barras = granularidade === 'hora'
            ? agregarVendasHora(intervalos, { inicioHora: 0, fimHora: 24, limiteDias: VENDAS_HORAS_DIAS, agora }).barras
            : agregarVendasDia(intervalos, VENDAS_DIAS, agora);
        return barChart(barras.map(barra => barra.inicio), barras.map(barra => barra.unidades), {
            fmtLabel: fmtBucket(granularidade),
            fmtValue: value => `${number(value)} un.`,
            showZeroBars: true,
            hourTickStep: 6,
            ariaLabel: 'Unidades vendidas por período',
        });
    };
    const barrasDeVisitas = granularidade => {
        if (!visitas.length) return '<div class="chart-empty">Sem histórico suficiente para calcular as visualizações.</div>';
        const barras = granularidade === 'hora'
            ? agregarVisitasHora(visitas, { limiteDias: VENDAS_HORAS_DIAS, agora })
            : agregarVisitasDia(visitas, VENDAS_DIAS, agora);
        return barChart(barras.map(ponto => ponto.inicio), barras.map(ponto => ponto.visualizacoes), {
            fmtLabel: fmtBucket(granularidade),
            fmtValue: value => `${number(value)} visualizações`,
            showZeroBars: true,
            hourTickStep: 6,
            ariaLabel: 'Visualizações por período',
        });
    };
    return {
        id,
        titulo: 'Desempenho',
        granularidades: ['hora', 'dia'],
        granularidadeInicial: 'dia',
        kpis: [
            { label: 'Preço atual', valor: precoAtual == null ? '—' : money(precoAtual), nota: precoVar.texto, notaClasse: `shp-var ${precoVar.dir}` },
            { label: 'Vendas hoje até agora', valor: number(cmpVendas.hoje), nota: setaVendas.texto, notaClasse: `shp-var ${setaVendas.dir}` },
            { label: 'Vendas nas últimas 24 h', valor: number(ultimas24), nota: `${(ultimas24 / 24).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} por hora em média` },
            { label: 'Total vendido', valor: listing.sold_quantity == null ? '—' : number(listing.sold_quantity), nota: 'contador do Mercado Livre' },
            { label: 'Visualizações acumuladas', valor: totalVisitas == null ? '—' : number(totalVisitas), nota: notaVisitas },
            { label: 'Conversão no período', valor: conversaoPeriodo, nota: 'vendas ÷ visualizações do histórico consultado' },
        ],
        metricas: [
            { id: 'preco', label: 'Preço', render: () => precoChart },
            { id: 'vendas', label: 'Vendas', usaGranularidade: true, render: barrasDeVendas },
            { id: 'visualizacoes', label: 'Visualizações', usaGranularidade: true, render: barrasDeVisitas },
        ],
    };
}

