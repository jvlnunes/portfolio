import { esc } from '../js/core/formatters.js';

function metricMarkup(metric, active) {
    return `<button type="button" data-desemp-metric="${esc(metric.id)}" aria-pressed="${active}">${esc(metric.label)}</button>`;
}

function granularidadeMarkup(granularidade, active) {
    const label = granularidade === 'hora' ? 'Por hora' : 'Por dia';
    return `<button type="button" data-desemp-gran="${esc(granularidade)}" aria-pressed="${active}">${label}</button>`;
}

export function desempenhoBlockHtml(config) {
    const metric = config.metricas[0];
    const granularidade = config.granularidadeInicial
        || config.granularidades?.includes('dia') && 'dia'
        || config.granularidades?.[0]
        || null;
    const kpis = config.kpis.map(kpi => `
        <div class="shp-stat">
            <span>${esc(kpi.label)}</span>
            <strong>${esc(kpi.valor)}</strong>
            ${kpi.nota ? `<small${kpi.notaClasse ? ` class="${esc(kpi.notaClasse)}"` : ''}>${esc(kpi.nota)}</small>` : ''}
        </div>`).join('');
    const metricGroup = config.metricas.length > 1 ? `
        <div class="seg" role="group" aria-label="Métrica do gráfico">
            ${config.metricas.map((item, index) => metricMarkup(item, String(index === 0))).join('')}
        </div>` : '';
    const granGroup = config.granularidades ? `
        <div class="seg" role="group" aria-label="Granularidade do gráfico" data-desemp-gran-group>
            ${config.granularidades.map(item => granularidadeMarkup(item, String(item === granularidade))).join('')}
        </div>` : '';

    return `
        <div class="shp-block desempenho-block" data-desemp-id="${esc(config.id)}">
            <h3>${esc(config.titulo)}</h3>
            ${config.descricao ? `<p class="sub">${esc(config.descricao)}</p>` : ''}
            ${kpis ? `<div class="shp-stats">${kpis}</div>` : ''}
            ${metricGroup || granGroup ? `<div class="shp-chart-head">${metricGroup}${granGroup}</div>` : ''}
            <div class="shp-chart desemp-chart">${metric.render(granularidade)}</div>
        </div>`;
}

export function bindDesempenho(root, config) {
    const state = {
        metric: config.metricas[0],
        gran: config.granularidadeInicial
            || config.granularidades?.includes('dia') && 'dia'
            || config.granularidades?.[0]
            || null,
    };

    root.addEventListener('click', event => {
        const button = event.target.closest?.('[data-desemp-metric], [data-desemp-gran]');
        if (!button || !root.contains(button)) return;

        if (button.dataset.desempMetric) {
            state.metric = config.metricas.find(metric => metric.id === button.dataset.desempMetric);
            if (!state.metric) return;
            root.querySelectorAll('[data-desemp-metric]').forEach(item =>
                item.setAttribute('aria-pressed', String(item === button)));
        } else {
            if (!config.granularidades?.includes(button.dataset.desempGran)) return;
            state.gran = button.dataset.desempGran;
            root.querySelectorAll('[data-desemp-gran]').forEach(item =>
                item.setAttribute('aria-pressed', String(item === button)));
        }

        const granGroup = root.querySelector('[data-desemp-gran-group]');
        if (granGroup) granGroup.hidden = !state.metric.usaGranularidade;
        root.querySelector('.desemp-chart').innerHTML = state.metric.render(state.gran);
    });

    const granGroup = root.querySelector('[data-desemp-gran-group]');
    if (granGroup) granGroup.hidden = !state.metric.usaGranularidade;
}

