const registry = new Map();
let seq = 0;

export const nextChartId = () => `chart-${++seq}`;
export const registerChart = (id, data) => registry.set(id, data);
export const getChart = id => registry.get(id);
export const clearCharts = () => registry.clear();
