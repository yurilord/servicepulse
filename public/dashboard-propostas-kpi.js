const DETAIL_API = '/api/dashboard/propostas-kpi';

const state = {
    pagina: 1,
    limite: 25,
    totalPaginas: 1,
    params: new URLSearchParams(window.location.search),
    propostas: [],
};

const elements = {
    statusText: document.getElementById('statusText'),
    statusDot: document.querySelector('.status-dot'),
    title: document.getElementById('detailTitle'),
    description: document.getElementById('detailDescription'),
    total: document.getElementById('detailTotal'),
    valorTotal: document.getElementById('detailValorTotal'),
    valorPropostas: document.getElementById('detailValorPropostas'),
    valorOs: document.getElementById('detailValorOs'),
    listValorTotal: document.getElementById('detailListValorTotal'),
    periodo: document.getElementById('detailPeriodo'),
    tableBody: document.getElementById('detailTableBody'),
    btnAnterior: document.getElementById('btnAnterior'),
    btnProxima: document.getElementById('btnProxima'),
    pageInfo: document.getElementById('pageInfo'),
    feedbackMessage: document.getElementById('feedbackMessage'),
    feedbackText: document.getElementById('feedbackText'),
};

function formatarMoeda(valor) {
    return new Intl.NumberFormat('pt-BR', {
        style: 'currency',
        currency: 'BRL',
    }).format(Number(valor) || 0);
}

function formatarData(data) {
    if (!data) return '-';
    const date = new Date(data);
    if (Number.isNaN(date.getTime())) return '-';
    return date.toLocaleDateString('pt-BR');
}

function truncarTexto(texto, limite = 90) {
    const valor = String(texto || '').trim();
    return valor.length > limite ? `${valor.slice(0, limite)}...` : valor || '-';
}

async function requestJSON(url) {
    const response = await fetch(url);
    if (!response.ok) {
        const payload = await response.json().catch(() => ({}));
        throw new Error(payload.message || `HTTP ${response.status}`);
    }
    return response.json();
}

function setApiStatus(texto, color) {
    elements.statusText.textContent = texto;
    elements.statusDot.style.backgroundColor = color;
}

function mostrarFeedback(texto, erro = false) {
    elements.feedbackText.textContent = texto;
    elements.feedbackMessage.className = `message-box ${erro ? 'error' : 'success'}`;
    elements.feedbackMessage.style.display = 'block';
}

function limparElemento(elemento) {
    while (elemento.firstChild) elemento.removeChild(elemento.firstChild);
}

function criarCelulaTexto(valor) {
    const td = document.createElement('td');
    td.textContent = valor;
    return td;
}

function criarBotaoAcao(texto, onClick, variant = 'secondary') {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = `btn btn-${variant} proposal-action-button`;
    button.textContent = texto;
    button.addEventListener('click', onClick);
    return button;
}

function buildUrl() {
    const params = new URLSearchParams(state.params);
    params.set('pagina', state.pagina);
    params.set('limite', state.limite);
    return `${DETAIL_API}?${params.toString()}`;
}

function renderTabela() {
    limparElemento(elements.tableBody);

    if (!state.propostas.length) {
        const row = document.createElement('tr');
        const cell = document.createElement('td');
        cell.colSpan = 11;
        cell.style.textAlign = 'center';
        cell.textContent = 'Nenhum registro encontrado para este KPI.';
        row.appendChild(cell);
        elements.tableBody.appendChild(row);
        return;
    }

    state.propostas.forEach((proposta) => {
        const isOs = proposta.tipo_registro === 'os';
        const row = document.createElement('tr');
        row.appendChild(criarCelulaTexto(String(proposta.id || '').slice(0, 8)));
        row.appendChild(criarCelulaTexto(isOs ? 'OS' : 'Proposta'));
        row.appendChild(criarCelulaTexto(proposta.numero_proposta_completo || proposta.numero_proposta || '-'));
        row.appendChild(criarCelulaTexto(proposta.cliente_nome || '-'));
        row.appendChild(criarCelulaTexto(proposta.tecnico_nome || '-'));
        row.appendChild(criarCelulaTexto(proposta.criador_nome || '-'));
        row.appendChild(criarCelulaTexto(formatarData(proposta.data_referencia || proposta.data_aceite || proposta.data_proposta)));
        row.appendChild(criarCelulaTexto(formatarMoeda(proposta.valor_total)));
        row.appendChild(criarCelulaTexto(proposta.status || '-'));
        row.appendChild(criarCelulaTexto(truncarTexto(proposta.descricao)));

        const actionsCell = document.createElement('td');
        actionsCell.className = 'proposal-actions-cell';
        if (isOs) {
            actionsCell.appendChild(criarBotaoAcao('Ver OS', () => {
                window.open(`os-documento.html?id=${encodeURIComponent(proposta.id)}`, '_blank');
            }, 'primary'));
        } else {
            actionsCell.appendChild(criarBotaoAcao('Ver', () => {
                window.open(`proposta-documento.html?id=${encodeURIComponent(proposta.id)}&v=20260505-kpi-ver-04`, '_blank');
            }, 'primary'));
        }
        row.appendChild(actionsCell);
        elements.tableBody.appendChild(row);
    });
}

function renderResumo(meta, resumo, paginacao) {
    elements.title.textContent = meta.title || 'Registros';
    elements.description.textContent = meta.description || 'Propostas e OS vinculadas ao indicador selecionado.';
    elements.total.textContent = resumo.total_itens ?? resumo.total_propostas ?? 0;
    elements.valorTotal.textContent = formatarMoeda(resumo.valor_total);
    elements.valorPropostas.textContent = formatarMoeda(resumo.valor_propostas);
    elements.valorOs.textContent = formatarMoeda(resumo.valor_os);
    elements.listValorTotal.textContent = formatarMoeda(resumo.valor_total);
    elements.periodo.textContent = meta.periodo_label || '--';
    elements.pageInfo.textContent = `Pagina ${paginacao.pagina} de ${paginacao.totalPaginas || 1}`;
    elements.btnAnterior.disabled = paginacao.pagina <= 1;
    elements.btnProxima.disabled = paginacao.pagina >= (paginacao.totalPaginas || 1);
}

async function carregarDetalhe() {
    const result = await requestJSON(buildUrl());
    state.propostas = result.data || [];
    state.totalPaginas = result.paginacao?.totalPaginas || 1;
    renderResumo(result.meta || {}, result.resumo || {}, result.paginacao || {});
    renderTabela();
}

async function verificarAPI() {
    try {
        const response = await requestJSON('/api/health');
        if (response.status === 'ok') {
            setApiStatus('API Online', '#4caf50');
            return true;
        }
    } catch (error) {
        console.error('Falha ao verificar API:', error);
    }

    setApiStatus('API Offline', '#f44336');
    mostrarFeedback('Nao foi possivel conectar na API.', true);
    return false;
}

function adicionarEstilos() {
    if (document.getElementById('kpi-detail-inline-styles')) return;
    const style = document.createElement('style');
    style.id = 'kpi-detail-inline-styles';
    style.textContent = `
        .kpi-detail-hero {
            display: flex;
            align-items: flex-end;
            justify-content: space-between;
            gap: 18px;
        }

        .kpi-detail-eyebrow {
            margin-bottom: 6px;
            color: #607282;
            font-size: 12px;
            font-weight: 800;
            text-transform: uppercase;
            letter-spacing: 0.08em;
        }

        .kpi-detail-description {
            max-width: 760px;
            color: #607282;
            line-height: 1.45;
        }

        .kpi-detail-actions {
            display: flex;
            align-items: center;
            gap: 10px;
            flex-wrap: wrap;
            justify-content: flex-end;
        }

        .kpi-page-info {
            color: #607282;
            font-weight: 700;
            min-width: 104px;
            text-align: center;
        }

        .kpi-period-value {
            font-size: clamp(18px, 2vw, 24px);
            white-space: normal;
        }

        .proposal-money {
            white-space: normal !important;
            overflow-wrap: anywhere;
            line-height: 1.15;
        }

        .proposal-list-total-bar {
            position: sticky;
            top: 0;
            z-index: 5;
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 16px;
            margin-bottom: 12px;
            padding: 12px 16px;
            border: 1px solid #dce6ef;
            border-radius: 8px;
            background: #ffffff;
            box-shadow: 0 10px 24px rgba(15, 36, 55, 0.08);
        }

        .proposal-list-total-bar span {
            color: #607282;
            font-size: 12px;
            font-weight: 800;
            text-transform: uppercase;
        }

        .proposal-list-total-bar strong {
            color: #1b2d4f;
            font-size: 18px;
            overflow-wrap: anywhere;
            text-align: right;
        }

        @media (max-width: 720px) {
            .kpi-detail-hero {
                align-items: stretch;
                flex-direction: column;
            }

            .kpi-detail-actions {
                justify-content: flex-start;
            }
        }
    `;
    document.head.appendChild(style);
}

function setupListeners() {
    elements.btnAnterior.addEventListener('click', async () => {
        if (state.pagina <= 1) return;
        state.pagina -= 1;
        await carregarDetalhe();
    });

    elements.btnProxima.addEventListener('click', async () => {
        if (state.pagina >= state.totalPaginas) return;
        state.pagina += 1;
        await carregarDetalhe();
    });
}

async function inicializar() {
    adicionarEstilos();
    setupListeners();
    const ok = await verificarAPI();
    if (!ok) return;

    try {
        await carregarDetalhe();
    } catch (error) {
        console.error('Erro ao carregar propostas do KPI:', error);
        mostrarFeedback(error.message || 'Nao foi possivel carregar as propostas.', true);
    }
}

document.addEventListener('DOMContentLoaded', inicializar);
