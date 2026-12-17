import { money, number, num } from '../../js/core/formatters.js';

export function adaptarDesempenhoAmazon({ id, listing, historico, metricas, precoChart, lineChart }) {
    const ultimo = historico.at(-1) || {};
    const precoVendedor = num(ultimo.our_price);
    const precoBuybox = num(ultimo.buybox_price);
    const metricasOrdenadas = [...(metricas || [])].sort((a, b) => Date.parse(a.collected_at) - Date.parse(b.collected_at));
    const atual = metricasOrdenadas.at(-1) || {};
    const chartMetric = (id, label, campo, color, fmt) => ({
        id, label,
        render: () => lineChart(
            metricasOrdenadas.map(row => row.collected_at),
            [{ name: label, color, values: metricasOrdenadas.map(row => num(row[campo])), fmt, fmtAxis: fmt }],
        ),
    });

    return {
        id,
        titulo: 'Desempenho',
        descricao: 'Vendas e tráfego mostram o período móvel de 30 dias de cada sincronização após a importação.',
        granularidades: null,
        kpis: [
            { label: 'Seu preço', valor: precoVendedor === null ? '—' : money(precoVendedor), nota: 'na última coleta do histórico' },
            { label: 'Preço da Buy Box', valor: precoBuybox === null ? '—' : money(precoBuybox), nota: 'na última coleta do histórico' },
            { label: 'Ofertas no total', valor: listing.total_offer_count == null ? '—' : number(listing.total_offer_count), nota: 'na coleta atual da Amazon' },
            { label: 'Unidades vendidas', valor: atual.units_ordered == null ? '—' : number(atual.units_ordered), nota: 'últimos 30 dias' },
            { label: 'Vendas', valor: atual.ordered_product_sales == null ? '—' : money(atual.ordered_product_sales), nota: 'últimos 30 dias' },
            { label: 'Sessões', valor: atual.sessions == null ? '—' : number(atual.sessions), nota: 'últimos 30 dias' },
            { label: 'Visualizações', valor: atual.page_views == null ? '—' : number(atual.page_views), nota: 'últimos 30 dias' },
            { label: 'Conversão', valor: atual.unit_session_percentage == null ? '—' : `${number(atual.unit_session_percentage)}%`, nota: 'unidades ÷ sessões' },
            { label: 'Buy Box', valor: atual.buy_box_percentage == null ? '—' : `${number(atual.buy_box_percentage)}%`, nota: 'participação no período' },
        ],
        metricas: [
            { id: 'preco', label: 'Preço', render: () => precoChart },
            chartMetric('unidades', 'Unidades vendidas', 'units_ordered', '#2b5fd9', number),
            chartMetric('vendas', 'Vendas', 'ordered_product_sales', '#16a06a', money),
            chartMetric('sessoes', 'Sessões', 'sessions', '#8e5bc4', number),
            chartMetric('visualizacoes', 'Visualizações', 'page_views', '#d28a00', number),
            chartMetric('buybox', 'Participação da Buy Box', 'buy_box_percentage', '#d65b73', value => `${number(value)}%`),
        ],
    };
}

