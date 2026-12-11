let cache;
async function fixture() {
  if (!cache) cache = fetch(new URL('../demo/api.json', import.meta.url), { cache: 'force-cache' })
    .then(response => { if (!response.ok) throw new Error('Não foi possível carregar os dados da demonstração.'); return response.json(); })
    .then(data => {
      if (data.synthetic !== true || data.generated_for !== 'portfolio-demo') throw new Error('Fixture não identificado como sintético.');
      return data;
    });
  return cache;
}
const key = value => String(value);
export const Api = Object.freeze({
  getLatestUpdate: async () => null,
  getDiagnosis: async () => (await fixture()).diagnostico,
  getProduct: async id => { const data = await fixture(); const product = data.products[key(id)]; if (!product) throw new Error('Produto demonstrativo não encontrado.'); return product; },
  getMlOffers: async id => (await fixture()).ml_offers[key(id)] || { offers: [], top10_geral: [] },
  getMlHistory: async (id, limit = 120) => ((await fixture()).ml_histories[key(id)] || []).slice(0, limit),
  getMlFullHistory: async id => (await fixture()).ml_histories[key(id)] || [],
  getAmazonBuybox: async asin => (await fixture()).amazon_offers[key(asin)] || { offers: [] },
  getAmazonHistory: async (asin, limit = 120) => ((await fixture()).amazon_histories[key(asin)] || []).slice(0, limit),
  getAmazonFullHistory: async asin => (await fixture()).amazon_histories[key(asin)] || [],
  getAmazonMetrics: async asin => (await fixture()).amazon_metrics[key(asin)] || { registros: [], job: null },
  getShopeeHistory: async (itemId, shopId, limit = 120) => ((await fixture()).shopee_histories[key(itemId)] || []).slice(0, limit),
  getShopeeFullHistory: async itemId => (await fixture()).shopee_histories[key(itemId)] || [],
  getAnalise: async () => ({ status: 'indisponivel', motivo: 'A análise ao vivo do marketplace não faz parte da demonstração estática.' }),
  getMlCampanhas: async id => { const data = await fixture(); return data.ml_campaigns[key(id)] || { promocoes: [], promocoes_status: 'ok', consultadas_em: data.snapshot }; },
  getMlSerie: async id => (await fixture()).ml_series[key(id)] || { precos: [], vendas: [], visitas: [], dias: 14 },
  getAnaliseAmazon: async () => ({ status: 'erro', motivo: 'Dados analíticos ao vivo indisponíveis nesta demonstração.' }),
  getAmazonResumo: async () => ({}),
});

