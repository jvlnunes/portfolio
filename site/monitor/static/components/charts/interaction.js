import { date, esc, money } from '../../js/core/formatters.js';
import { getChart, clearCharts } from './registry.js';
import { indiceMaisProximo } from './scales.js';

const SVG_NS = 'http://www.w3.org/2000/svg';
let bound = false;

function hideTip(box) {
    box.querySelector('.chart-tip').style.display = 'none';
    box.querySelector('.chart-cursor').style.display = 'none';
    box.querySelector('.chart-dots').replaceChildren();
}

function showTip(box, event) {
    const chart = getChart(box.dataset.chart);
    if (!chart) return;
    const { W, H, L, R, T, B } = chart.geometria;
    const svg = box.querySelector('svg');
    const ctm = svg.getScreenCTM();
    if (!ctm) return;
    const point = svg.createSVGPoint();
    point.x = event.clientX;
    point.y = event.clientY;
    const local = point.matrixTransform(ctm.inverse());

    const tCursor = chart.t0 + (local.x - L) / (W - L - R) * chart.tSpan;
    const index = indiceMaisProximo(chart.tempos, tCursor);
    const cx = L + (W - L - R) * (chart.tempos[index] - chart.t0) / chart.tSpan;
    const visiveis = chart.series
        .map((s, i) => ({ s, i }))
        .filter(({ s, i }) => s.values[index] !== null && !chart.hidden.has(i));

    const cursor = box.querySelector('.chart-cursor');
    cursor.setAttribute('x1', cx);
    cursor.setAttribute('x2', cx);
    cursor.style.display = 'block';

    box.querySelector('.chart-dots').replaceChildren(...visiveis.map(({ s }) => {
        const dot = document.createElementNS(SVG_NS, 'circle');
        dot.setAttribute('cx', cx);
        dot.setAttribute('cy', chart.y(s.values[index]));
        dot.setAttribute('r', 4);
        dot.setAttribute('fill', s.color);
        dot.setAttribute('stroke', '#fff');
        dot.setAttribute('stroke-width', 1.5);
        return dot;
    }));

    const note = chart.notes[index];
    const tip = box.querySelector('.chart-tip');
    tip.innerHTML = `
        <strong>${date(chart.labels[index])}</strong>
        ${visiveis.map(({ s }) => `
            <span><i style="background:${s.color}"></i>${esc(s.name)}: <b>${(s.fmt ?? money)(s.values[index])}</b></span>`).join('')}
        ${note ? `<em class="chart-note${note.win ? ' win' : ''}">${esc(note.text)}</em>` : ''}`;
    tip.style.display = 'block';

    const anchor = svg.createSVGPoint();
    anchor.x = cx;
    anchor.y = T;
    const screen = anchor.matrixTransform(ctm);
    const boxRect = box.getBoundingClientRect();
    const left = screen.x - boxRect.left;
    const flip = left + 14 + tip.offsetWidth > boxRect.width;
    tip.style.left = `${flip ? left - 14 - tip.offsetWidth : left + 14}px`;
    tip.style.top = '4px';
}

/** Liga tooltip e legenda uma única vez. Chamar em app.js. */
export function bindChartInteractions() {
    if (bound) return;
    bound = true;

    document.addEventListener('pointermove', event => {
        const box = event.target.closest?.('.chart-box');
        document.querySelectorAll('.chart-box').forEach(b => { if (b !== box) hideTip(b); });
        if (box) showTip(box, event);
    });

    document.addEventListener('click', event => {
        const btn = event.target.closest?.('[data-legend-chart]');
        if (!btn) return;
        const id = btn.dataset.legendChart;
        const chart = getChart(id);
        const box = document.querySelector(`.chart-box[data-chart="${id}"]`);
        if (!chart || !box) return;
        const s = Number(btn.dataset.s);
        const esconder = !chart.hidden.has(s);
        esconder ? chart.hidden.add(s) : chart.hidden.delete(s);
        btn.classList.toggle('off', esconder);
        btn.setAttribute('aria-pressed', String(!esconder));
        box.querySelector(`g[data-s="${s}"]`).style.display = esconder ? 'none' : '';
    });

    document.documentElement.addEventListener('pointerleave', () =>
        document.querySelectorAll('.chart-box').forEach(hideTip));
}

export { clearCharts };
