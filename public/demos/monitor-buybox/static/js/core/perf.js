const registros = [];

export function medir(nome, fn) {
    const t = performance.now();
    try { return fn(); }
    finally { registros.push([nome, Math.round(performance.now() - t)]); }
}

export async function medirAsync(nome, fn) {
    const t = performance.now();
    try { return await fn(); }
    finally { registros.push([nome, Math.round(performance.now() - t)]); }
}

export function registrar(nome, ms) {
    registros.push([nome, Math.round(ms)]);
}

window.relatorioPerf = () => { console.table(registros); return registros; };
