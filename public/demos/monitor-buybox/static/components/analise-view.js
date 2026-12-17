import { $, date, esc, money, pct } from '../js/core/formatters.js';
import { Api } from '../js/api.js';
import { cenarioEm } from '../domain/analise.js';

const PISO = 0.015;

const pctOuTraco = v => (v === null || v === undefined ? '—' : pct(v));
const bad = m => (m !== null && m !== undefined && m < PISO ? ' bad' : '');

function resumoDisputa(d) {
    const g = d.ganhando;
    const m = d.ganhar_mercado;
    const partes = [];
    if (!g.aplicavel) partes.push('Este anúncio não está vencendo a Buy Box agora.');
    else if (g.status === 'ok') {
        partes.push(`Pode subir até ${money(g.teto.preco)} e continuar na Buy Box (próximo concorrente ${money(g.proximo_concorrente)}).`);
    } else if (g.status === 'sem_espaco') {
        partes.push('Sem espaço para subir: o concorrente seguinte está colado no nosso preço.');
    } else if (g.status === 'dados_indisponiveis') {
        partes.push('Os preços dos concorrentes não estão disponíveis nesta coleta, então o teto de preço não pode ser calculado.');
    } else {
        partes.push('Sem concorrente acima para limitar a subida.');
    }
    if (m.status === 'nao_compete') {
        partes.push(`Ganhar mercado não é possível dentro de 1,5% de margem: faltam ${money(m.falta)} para o piso de ${money(m.piso)}.`);
    }
    return `<p class="sub">${esc(partes.join(' '))}</p>`;
}

const campo = (label, valor) => (valor === null || valor === undefined || valor === ''
    ? ''
    : `<div><dt>${esc(label)}</dt><dd>${valor}</dd></div>`);

function linhaCampanha(c) {
    const badgeCls = { ativa: 's-win', programada: 's-other', disponivel: 's-share' }[c.grupo];
    const badgeTxt = { ativa: 'Ativa', programada: 'Programada', disponivel: 'Disponível' }[c.grupo];
    const precoTxt = c.preco === null ? '—' : `${money(c.preco)}${c.preco_estimado ? ' (estimado)' : ''}`;
    const margemTxt = c.margem === null ? (c.motivo || '—') : pct(c.margem);
    const faixa = c.faixa_min !== null && c.faixa_max !== null
        ? `${money(c.faixa_min)} a ${money(c.faixa_max)}` : null;
    const financia = c.financia_ml_pct !== null || c.financia_vendedor_pct !== null
        ? `ML ${c.financia_ml_pct ?? 0}% · vendedor ${c.financia_vendedor_pct ?? 0}%` : null;

    return `
    <li class="camp-row">
        <details>
            <summary class="camp-summary">
                <span class="camp-top">
                    <span class="badge ${badgeCls}">${badgeTxt}</span>
                    <span class="camp-type">${esc(c.tipo || '')}</span>
                    ${c.prazo_adesao ? `<span class="camp-deadline-chip">Aderir até ${esc(date(c.prazo_adesao))}</span>` : ''}
                </span>
                <span class="camp-line">
                    <span class="camp-name">${esc(c.nome || 'Campanha')}</span>
                    <span class="camp-price">
                        ${c.preco_original && c.preco !== null && c.preco < c.preco_original ? `<s>${money(c.preco_original)}</s>` : ''}
                        <b>${esc(precoTxt)}</b>
                    </span>
                    <span class="camp-margin${c.margem !== null && c.margem < PISO ? ' bad' : ''}">Margem ${esc(margemTxt)}</span>
                </span>
            </summary>
            <div class="camp-body">
                <dl class="camp-fields">
                    ${campo('Ganho por venda', c.ganho_por_venda === null ? null : money(c.ganho_por_venda))}
                    ${campo('Início', c.inicio ? esc(date(c.inicio)) : null)}
                    ${campo('Fim', c.fim ? esc(date(c.fim)) : null)}
                    ${campo('Quem financia', financia ? esc(financia) : null)}
                    ${campo('Faixa de preço', faixa ? esc(faixa) : null)}
                    ${campo('Preço sugerido', c.sugerido === null ? null : money(c.sugerido))}
                    ${campo('Origem do preço', c.origem_preco ? esc(c.origem_preco) : null)}
                </dl>
            </div>
        </details>
    </li>`;
}

function secaoCampanhas(campanhas) {
    if (!campanhas.length) return '<p class="sub">Nenhuma campanha ativa, programada ou disponível.</p>';
    const grupos = [['ativa', 'Em andamento'], ['programada', 'Programadas'], ['disponivel', 'Disponíveis para adesão']];
    return grupos.map(([chave, titulo]) => {
        const lista = campanhas.filter(c => c.grupo === chave);
        if (!lista.length) return '';
        return `<h4 class="camp-group">${titulo} <span>${lista.length}</span></h4>
            <ul class="camp-list">${lista.map(linhaCampanha).join('')}</ul>`;
    }).join('');
}

function simulador(dados) {
    return `
    <details class="section">
        <summary>Simulador de preço</summary>
        <p class="sub">Digite um preço para ver margem e ganho. Não consulta a API.</p>
        <label class="select">Preço
            <input id="simPreco" type="number" step="0.01" min="0" value="${dados.anuncio.preco_atual.toFixed(2)}">
        </label>
        <div class="kpis" id="simResultado"></div>
    </details>`;
}

function atualizarSimulador(dados) {
    const input = $('#simPreco');
    const saida = $('#simResultado');
    const render = () => {
        const preco = Number(input.value);
        if (!preco || preco <= 0) {
            saida.innerHTML = '<p class="sub">Informe um preço válido.</p>';
            return;
        }
        const c = cenarioEm(preco, dados.simulador);
        saida.innerHTML = `
            <div class="kpi"><span>Margem</span><strong><b class="kpi-margin${bad(c.margem)}">${pctOuTraco(c.margem)}</b></strong>
                ${c.margem !== null && c.margem < PISO ? '<small>Abaixo do piso de 1,5%</small>' : ''}</div>
            <div class="kpi"><span>Ganho por venda</span><strong>${c.ganho === null ? '—' : money(c.ganho)}</strong>
                ${c.motivo ? `<small>${esc(c.motivo)}</small>` : ''}</div>`;
    };
    input.addEventListener('input', render);
    render();
}

function montarTela(dados, nome) {
    const a = dados.anuncio;
    const cabecalho = `
        <header>
            <div>
                <h2 id="analise-titulo">Análise de mercado</h2>
                <p>${esc(nome)} · preço atual ${dados.status === 'ok' ? money(a.preco_atual) : '—'}</p>
            </div>
            <button type="button" class="close" aria-label="Fechar análise">Fechar</button>
        </header>`;

    if (dados.status !== 'ok') {
        return `<section class="history-dialog" role="dialog" aria-modal="true" aria-labelledby="analise-titulo">
            ${cabecalho}<div class="chart-empty">${esc(dados.motivo)}</div></section>`;
    }

    const r = dados.referencias;
    return `
    <section class="history-dialog" role="dialog" aria-modal="true" aria-labelledby="analise-titulo">
        ${cabecalho}
        <section class="section">
            <h3>Preços de referência</h3>
            <div class="kpis">
                ${balao('Preço listado', r.listado)}
                ${balao('Preço da Buy Box', r.buybox, 'preço do vencedor')}
                ${balao('Price to win', r.price_to_win, 'para ganhar mercado')}
            </div>
            ${resumoDisputa(dados)}
        </section>
        <section class="section">
            <h3>Campanhas</h3>
            <p class="sub">Margem calculada com a comissão do ML no preço da campanha.</p>
            ${secaoCampanhas(dados.campanhas)}
        </section>
        ${simulador(dados)}
    </section>`;
}

export async function abrirAnalise(itemId, nome = '') {
    const overlay = document.createElement('div');
    overlay.className = 'history-overlay';
    overlay.innerHTML = '<div class="loading">Calculando análise…</div>';
    document.body.append(overlay);

    const fechar = () => overlay.remove();
    overlay.addEventListener('click', e => { if (e.target === overlay) fechar(); });
    overlay.addEventListener('keydown', e => { if (e.key === 'Escape') fechar(); });

    try {
        const dados = await Api.getAnalise(itemId);
        overlay.innerHTML = montarTela(dados, nome);
        overlay.querySelector('.close').addEventListener('click', fechar);
        overlay.querySelector('.close').focus();
        if (dados.status === 'ok') atualizarSimulador(dados);
    } catch (error) {
        overlay.innerHTML = `<section class="history-dialog"><div class="error">${esc(error.message)}</div></section>`;
    }
}
const NOME_ENVIO = { 'fba-onsite': 'FBA Onsite', dba: 'DBA' };

const margemEnvio = (nome, c) => `
    <div class="amz-marg">
        <span class="amz-tag">${esc(nome)}</span>
        ${c?.margem == null
        ? `<span class="amz-sem" title="${esc(c?.motivo || 'Indisponível')}">—</span>`
        : `<b class="amz-valor${c.margem < PISO ? ' bad' : ''}">${pct(c.margem)}</b>`}
    </div>`;

const balaoAmz = (titulo, preco, poss) => `
    <div class="amz-balao">
        <div class="amz-cabeca">
            <span class="amz-titulo">${esc(titulo)}</span>
            <strong class="amz-preco">${money(preco)}</strong>
        </div>
        <div class="amz-margens">
            ${margemEnvio('FBA Onsite', poss['fba-onsite'])}
            ${margemEnvio('DBA', poss.dba)}
        </div>
    </div>`;

export function amazonAnaliseHtml(d) {
    if (!d || d.status !== 'ok') {
        return `<p class="sub">${esc(d?.motivo || 'Análise Amazon indisponível nesta coleta.')}</p>`;
    }

    const emUso = d.tipo_em_uso;
    const listado = d.listado;
    const margemUso = NOME_ENVIO[emUso]
        ? margemEnvio(NOME_ENVIO[emUso], listado)
        : `<span class="amz-sem" title="${esc(listado.motivo || '')}">${esc(listado.motivo || 'Tipo não confirmado')}</span>`;

    const balaoListado = `
        <div class="amz-balao is-ativo">
            <div class="amz-cabeca">
                <span class="amz-titulo">Preço listado</span>
                <strong class="amz-preco">${money(listado.preco)}</strong>
            </div>
            <div class="amz-margens">${margemUso}</div>
        </div>`;

    const referencias = Array.isArray(d.referencias) ? d.referencias : [];
    const buybox = referencias.find(r => r.rotulo === 'Vencer Buy Box');
    const buyboxCard = buybox
        ? `<div class="amz-balao is-buybox">
            <div class="amz-cabeca">
                <span class="amz-titulo">Vencer a Buy Box</span>
                <strong class="amz-preco">${money(buybox.preco)}</strong>
            </div>
            <div class="amz-margens">
                ${margemEnvio('FBA Onsite', buybox.possibilidades?.['fba-onsite'])}
                ${margemEnvio('DBA', buybox.possibilidades?.dba)}
            </div>
        </div>`
        : `<div class="amz-balao is-buybox">
            <span class="amz-titulo">Vencer a Buy Box</span>
            <span class="amz-sem">Preço vencedor indisponível nesta coleta.</span>
        </div>`;
    const refs = referencias
        .filter(r => r.rotulo !== 'Vencer Buy Box')
        .map(r => balaoAmz(r.rotulo, r.preco, r.possibilidades))
        .join('');

    return `
        <div class="amz-grid">
            ${balaoListado}
            ${buyboxCard}
            ${refs}
        </div>`;
}
