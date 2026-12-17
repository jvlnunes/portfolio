export const DISPLAY = Object.freeze({
    custo: {
        rebate: Object.freeze({ ml: true, amz: true, shp: true }),
    },
    ocultar: {
        semEstoque: Object.freeze({ ml: true, amz: true, shp: true }),
    },
});

export const mostraRebate = mk => DISPLAY.custo.rebate[mk] !== false;
export const ocultaSemEstoque = mk => DISPLAY.ocultar.semEstoque[mk] !== false;

export const ocultoPorEstoque = d => Boolean(d) && d.stock === 0 && ocultaSemEstoque(d.mk);
