import { esc } from '../../js/core/formatters.js';
import { TZ } from './scales.js';

export function barChart(labels, values, {
    fmtLabel = String,
    fmtValue = String,
    color = '#2b5fd9',
    showZeroBars = false,
    hourTickStep = 3,
    ariaLabel = 'Unidades vendidas',
} = {}) {
    if (!labels.length) return '<div class="chart-empty">Sem vendas registradas no período.</div>';

    const W = 640, H = 182, L = 36, R = 8, T = 12, B = 34;
    const n = labels.length;
    const max = Math.max(1, ...values);
    const slot = (W - L - R) / n;
    const barWidth = Math.max(2, slot * 0.7);
    const y = value => T + (H - T - B) * (1 - value / max);
    const dayOf = ms => new Intl.DateTimeFormat('pt-BR', { timeZone: TZ, day: '2-digit' }).format(new Date(ms));

    const dividers = labels.map((label, index) => {
        if (index === 0) return '';
        const time = Number(label), previous = Number(labels[index - 1]);
        if (!Number.isFinite(time) || !Number.isFinite(previous) || dayOf(time) === dayOf(previous)) return '';
        const x = (L + slot * index).toFixed(1);
        return `<line class="tick-major" x1="${x}" x2="${x}" y1="${T}" y2="${H - B}"/>`;
    }).join('');

    const bars = values.map((value, index) => {
        const x = L + slot * index + (slot - barWidth) / 2;
        const height = value === 0 && showZeroBars ? 2 : Math.max(0, (H - B) - y(value));
        const yBar = value === 0 && showZeroBars ? H - B - height : y(value);
        return `<rect x="${x.toFixed(1)}" y="${yBar.toFixed(1)}" width="${barWidth.toFixed(1)}"
                    height="${height.toFixed(1)}" rx="2" fill="${color}"
                    opacity="${value ? 1 : 0.25}"><title>${esc(fmtLabel(labels[index]))}: ${esc(fmtValue(value))}</title></rect>`;
    }).join('');

    const daily = n > 1 && labels.every((label, index) =>
        index === 0 || Number(label) - Number(labels[index - 1]) >= 20 * 3600e3);
    const firstOfDay = labels.map((label, index) => {
        if (index === 0) return true;
        const time = Number(label), previous = Number(labels[index - 1]);
        return Number.isFinite(time) && Number.isFinite(previous) && dayOf(time) !== dayOf(previous);
    });

    const labelsHtml = labels.map((label, index) => {
        const time = Number(label);
        if (!Number.isFinite(time)) return '';
        const x = (L + slot * index + slot / 2).toFixed(1);
        const day = `${new Intl.DateTimeFormat('pt-BR', { timeZone: TZ, weekday: 'short' }).format(new Date(time)).replace('.', '')} ${dayOf(time)}`;
        if (daily) {
            if (n > 14 && (n - 1 - index) % 2 !== 0) return '';
            return `<text x="${x}" y="${H - 4}" text-anchor="middle" class="tick-label-major">${esc(day)}</text>`;
        }

        const hour = new Intl.DateTimeFormat('pt-BR', { timeZone: TZ, hour: '2-digit', hourCycle: 'h23' }).format(new Date(time));
        let output = '';
        if (n <= 24 || Number(hour) % hourTickStep === 0) {
            output += `<text x="${x}" y="${H - B + 12}" text-anchor="middle">${esc(hour)}h</text>`;
        }
        if (firstOfDay[index]) {
            output += `<text x="${x}" y="${H - 4}" text-anchor="middle" class="tick-label-major">${esc(day)}</text>`;
        }
        return output;
    }).join('');

    const ticks = [0, max / 2, max].map(value => `
        <text x="${L - 6}" y="${y(value) + 3}" text-anchor="end">${Math.round(value)}</text>
        <line x1="${L}" x2="${W - R}" y1="${y(value)}" y2="${y(value)}" stroke="#e4e8ec"/>`).join('');

    return `
        <div class="bar-box">
            <svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(ariaLabel)}">
                ${ticks}${dividers}${bars}${labelsHtml}
            </svg>
        </div>`;
}

