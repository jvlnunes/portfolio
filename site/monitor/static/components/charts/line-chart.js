import { esc, money } from '../../js/core/formatters.js';
import { timeTicks, yDomain } from './scales.js';
import { stepPath, smoothPath, compactar } from './paths.js';
import { nextChartId, registerChart } from './registry.js';

export const GEOMETRIA = Object.freeze({ W: 640, H: 170, L: 52, R: 8, T: 8, B: 20 });

/** Série: { name, color, values, fmt?, smooth?, dash?, width?, opacity? }. values usa null para lacunas. */
export function lineChart(labels, series, notes = []) {
    const valid = series.flatMap(s => s.values).filter(v => v !== null);
    if (labels.length < 2 || !valid.length) return '<div class="chart-empty">Histórico insuficiente para o gráfico.</div>';

    const { W, H, L, R, T, B } = GEOMETRIA;
    const id = nextChartId();
    const tempos = labels.map(l => Date.parse(l));
    const t0 = tempos[0], tSpan = (tempos.at(-1) - t0) || 1;
    const xT = t => L + (W - L - R) * (t - t0) / tSpan;
    const { min, max } = yDomain(valid);
    const span = max - min;
    const y = v => T + (H - T - B) * (1 - (v - min) / span);
    const yClamp = v => Math.max(T, Math.min(H - B, y(v)));

    const paths = series.map((s, i) => {
        const runs = [];
        let run = [];
        s.values.forEach((v, idx) => {
            if (v === null) { if (run.length) runs.push(run); run = []; return; }
            run.push({ x: xT(tempos[idx]), y: y(v) });
        });
        if (run.length) runs.push(run);
        const d = runs.map(r => s.smooth ? smoothPath(r) : stepPath(compactar(r))).join(' ');
        const width = s.width ?? (i === 0 ? 2.5 : 1.5);
        const opacity = s.opacity ?? (i === 0 ? 1 : 0.8);
        return `<g data-s="${i}"><path d="${d}" fill="none" stroke="${s.color}" stroke-width="${width}"
            stroke-opacity="${opacity}" stroke-linejoin="round"${s.dash ? ' stroke-dasharray="5 4"' : ''}/></g>`;
    }).reverse().join('');

    const fmtAxis = series[0]?.fmtAxis ?? series[0]?.fmt ?? (v => `R$ ${Math.round(v)}`);
    const ticksY = [0, 1 / 3, 2 / 3, 1].map(f => min + span * f).map(value => `
        <text x="${L - 6}" y="${y(value) + 3}" text-anchor="end">${esc(String(fmtAxis(value)).replace(/\s/g, ' '))}</text>
        <line x1="${L}" x2="${W - R}" y1="${y(value)}" y2="${y(value)}" stroke="#e4e8ec"/>`).join('');

    const ticksX = timeTicks(tempos);
    const wins = notes.map((note, index) => note?.win ? index : -1).filter(index => index >= 0);
    const winMarks = wins.map(index =>
        `<rect class="chart-win" x="${(xT(tempos[index]) - 2).toFixed(1)}" y="${H - B + 1}" width="4" height="3" rx="1"/>`).join('');

    registerChart(id, {
        labels, tempos, t0, tSpan, series, notes, geometria: GEOMETRIA,
        y: yClamp, hidden: new Set(),
    });

    return `
        <div class="chart-box" data-chart="${id}">
            <svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Histórico de preços">
                <defs><clipPath id="clip-${id}"><rect x="${L}" y="${T - 2}" width="${W - L - R}" height="${H - T - B + 4}"/></clipPath></defs>
                ${ticksY}
                ${ticksX.map(tk => {
                    const xi = xT(tk.t).toFixed(1);
                    return `
                        <line class="${tk.major ? 'tick-major' : 'tick-minor'}" x1="${xi}" x2="${xi}" y1="${T}" y2="${H - B}"/>
                        <text class="${tk.major ? 'tick-label-major' : ''}" x="${xi}" y="${H - 4}" text-anchor="middle">${esc(tk.label)}</text>`;
                }).join('')}
                <g clip-path="url(#clip-${id})">${paths}</g>
                ${winMarks}
                <line class="chart-cursor" y1="${T}" y2="${H - B}"/>
                <g class="chart-dots"></g>
            </svg>
            <div class="chart-tip"></div>
        </div>
        <div class="legend">
            ${series.map((s, i) => `
                <button type="button" class="legend-item" aria-pressed="true" data-legend-chart="${id}" data-s="${i}">
                    <i style="background:${s.color}"></i>${esc(s.name)}
                </button>`).join('')}
            ${wins.length ? '<span><i class="win-dot"></i>Vencendo Buybox</span>' : ''}
        </div>`;
}
