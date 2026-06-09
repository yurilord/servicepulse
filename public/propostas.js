const PROPOSAL_API = '/api/propostas';

const proposalState = {
    clientes: [],
    tecnicos: [],
    propostas: [],
    resumo: {},
};

const proposalElements = {
    statusText: document.getElementById('statusText'),
    statusDot: document.querySelector('.status-dot'),
    filterNumeroProposta: document.getElementById('filterNumeroProposta'),
    filterNumeroPropostaList: document.getElementById('filterNumeroPropostaList'),
    filterCliente: document.getElementById('filterCliente'),
    filterClienteId: document.getElementById('filterClienteId'),
    filterClienteList: document.getElementById('filterClienteList'),
    filterTecnico: document.getElementById('filterTecnico'),
    filterTecnicoId: document.getElementById('filterTecnicoId'),
    filterTecnicoList: document.getElementById('filterTecnicoList'),
    filterStatus: document.getElementById('filterStatus'),
    filterTipoProposta: document.getElementById('filterTipoProposta'),
    filterDataInicio: document.getElementById('filterDataInicio'),
    filterDataFim: document.getElementById('filterDataFim'),
    clearButtons: Array.from(document.querySelectorAll('.filter-clear-button')),
    btnBuscar: document.getElementById('btnBuscar'),
    btnLimpar: document.getElementById('btnLimpar'),
    propostasTableBody: document.getElementById('propostasTableBody'),
    feedbackMessage: document.getElementById('feedbackMessage'),
    feedbackText: document.getElementById('feedbackText'),
    sumTotal: document.getElementById('sumTotal'),
    sumEnviadas: document.getElementById('sumEnviadas'),
    sumAprovadas: document.getElementById('sumAprovadas'),
    sumReprovadas: document.getElementById('sumReprovadas'),
    sumCanceladas: document.getElementById('sumCanceladas'),
    sumValorTotal: document.getElementById('sumValorTotal'),
    sumValorAprovado: document.getElementById('sumValorAprovado'),
    listValorTotal: document.getElementById('listValorTotal'),
    btnBaixarLayout: document.getElementById('btnBaixarLayout'),
};

function formatarMoeda(valor) {
    return new Intl.NumberFormat('pt-BR', {
        style: 'currency',
        currency: 'BRL',
    }).format(Number(valor) || 0);
}

function parseNumero(valor) {
    const numero = Number(valor);
    return Number.isFinite(numero) ? numero : 0;
}

function formatarData(valor) {
    if (!valor) return '-';

    const data = new Date(valor);
    if (Number.isNaN(data.getTime())) return '-';

    return data.toLocaleDateString('pt-BR');
}

function truncarTexto(valor, limite = 70) {
    const texto = String(valor ?? '').trim();
    if (!texto) return '-';
    return texto.length <= limite ? texto : `${texto.slice(0, limite)}...`;
}

function limparElemento(element) {
    while (element.firstChild) {
        element.removeChild(element.firstChild);
    }
}

function setApiStatus(texto, color) {
    proposalElements.statusText.textContent = texto;
    proposalElements.statusDot.style.backgroundColor = color;
}

function buildQuery(params = {}) {
    const query = new URLSearchParams();

    Object.entries(params).forEach(([key, value]) => {
        if (value !== '' && value !== null && value !== undefined) {
            query.append(key, value);
        }
    });

    return query.toString() ? `?${query.toString()}` : '';
}

async function requestJSON(url, options = {}) {
    const response = await fetch(url, {
        headers: {
            'Content-Type': 'application/json',
        },
        ...options,
    });

    const data = await response.json();

    if (!response.ok || !data.success) {
        throw new Error(data.message || `HTTP ${response.status}`);
    }

    return data;
}

function mostrarFeedback(texto, isError = false) {
    proposalElements.feedbackText.textContent = texto;
    proposalElements.feedbackMessage.style.display = 'block';
    proposalElements.feedbackMessage.classList.toggle('error', isError);
}

function limparFeedback() {
    proposalElements.feedbackMessage.style.display = 'none';
    proposalElements.feedbackMessage.classList.remove('error');
}

function preencherListaBusca(listElement, items, selectedIndex = -1) {
    limparElemento(listElement);

    items.forEach((item, index) => {
        const li = document.createElement('li');
        li.textContent = item.nome;
        li.dataset.id = item.id;
        li.classList.toggle('selected', index === selectedIndex);
        listElement.appendChild(li);
    });
}

function attachDropdownBehavior({ inputElement, hiddenElement, listElement, getItems, emptyMessage }) {
    if (!inputElement || !hiddenElement || !listElement) return;

    let filteredItems = [];
    let selectedIndex = -1;

    const renderResults = () => {
        limparElemento(listElement);

        if (!filteredItems.length) {
            const li = document.createElement('li');
            li.className = 'no-result';
            li.textContent = emptyMessage;
            listElement.appendChild(li);
            listElement.style.display = 'block';
            return;
        }

        preencherListaBusca(listElement, filteredItems, selectedIndex);

        Array.from(listElement.children).forEach((child, index) => {
            child.addEventListener('mousedown', (event) => {
                event.preventDefault();
                const item = filteredItems[index];
                inputElement.value = item.nome;
                hiddenElement.value = item.id;
                listElement.style.display = 'none';
            });
        });

        listElement.style.display = 'block';
    };

    inputElement.addEventListener('input', (event) => {
        const search = event.target.value.toLowerCase().trim();
        hiddenElement.value = '';
        selectedIndex = -1;

        if (search.length < 1) {
            listElement.style.display = 'none';
            return;
        }

        filteredItems = getItems().filter((item) => item.nome.toLowerCase().includes(search));
        renderResults();
    });

    inputElement.addEventListener('keydown', (event) => {
        if (listElement.style.display === 'none' || !filteredItems.length) {
            return;
        }

        if (event.key === 'ArrowDown') {
            event.preventDefault();
            selectedIndex = Math.min(selectedIndex + 1, filteredItems.length - 1);
            renderResults();
        }

        if (event.key === 'ArrowUp') {
            event.preventDefault();
            selectedIndex = Math.max(selectedIndex - 1, 0);
            renderResults();
        }

        if (event.key === 'Enter' && selectedIndex >= 0) {
            event.preventDefault();
            const item = filteredItems[selectedIndex];
            inputElement.value = item.nome;
            hiddenElement.value = item.id;
            listElement.style.display = 'none';
        }

        if (event.key === 'Escape') {
            listElement.style.display = 'none';
        }
    });

    inputElement.addEventListener('blur', () => {
        setTimeout(() => {
            listElement.style.display = 'none';
        }, 200);
    });
}

async function carregarBase() {
    const [clientes, tecnicos] = await Promise.all([
        requestJSON('/api/clientes'),
        requestJSON('/api/tecnicos'),
    ]);

    proposalState.clientes = clientes.data || [];
    proposalState.tecnicos = tecnicos.data || [];
}

function obterFiltros() {
    return {
        numeroProposta: proposalElements.filterNumeroProposta.value.trim(),
        cliente: proposalElements.filterClienteId.value,
        tecnico: proposalElements.filterTecnicoId.value,
        status: proposalElements.filterStatus.value.trim().toUpperCase(),
        tipoProposta: proposalElements.filterTipoProposta.value,
        dataInicio: proposalElements.filterDataInicio.value,
        dataFim: proposalElements.filterDataFim.value,
        limite: 100,
    };
}

async function carregarResumo() {
    const result = await requestJSON(`${PROPOSAL_API}/resumo${buildQuery(obterFiltros())}`);
    proposalState.resumo = result.data || {};

    proposalElements.sumTotal.textContent = proposalState.resumo.total_propostas || 0;
    proposalElements.sumEnviadas.textContent = proposalState.resumo.enviadas || 0;
    proposalElements.sumAprovadas.textContent = proposalState.resumo.aprovadas || 0;
    proposalElements.sumReprovadas.textContent = proposalState.resumo.reprovadas || 0;
    proposalElements.sumCanceladas.textContent = proposalState.resumo.canceladas || 0;
    proposalElements.sumValorTotal.textContent = formatarMoeda(proposalState.resumo.valor_total);
    proposalElements.sumValorAprovado.textContent = formatarMoeda(proposalState.resumo.valor_aprovado);
    proposalElements.listValorTotal.textContent = formatarMoeda(proposalState.resumo.valor_total);
}

async function carregarPropostas() {
    const result = await requestJSON(`${PROPOSAL_API}${buildQuery(obterFiltros())}`);
    proposalState.propostas = result.data || [];
    renderTabela();
}

function renderTabela() {
    limparElemento(proposalElements.propostasTableBody);

    if (!proposalState.propostas.length) {
        const row = document.createElement('tr');
        const cell = document.createElement('td');
        cell.colSpan = 11;
        cell.style.textAlign = 'center';
        cell.textContent = 'Nenhuma proposta encontrada.';
        row.appendChild(cell);
        proposalElements.propostasTableBody.appendChild(row);
        return;
    }

    proposalState.propostas.forEach((proposta) => {
        const row = document.createElement('tr');
        row.appendChild(criarCelulaTexto(proposta.id.slice(0, 8)));
        row.appendChild(criarCelulaTexto(proposta.numero_proposta || '-'));
        row.appendChild(criarCelulaTexto(proposta.cliente_nome || '-'));
        row.appendChild(criarCelulaTexto(proposta.tecnico_nome || '-'));
        row.appendChild(criarCelulaTexto(proposta.criador_nome || '-'));
        row.appendChild(criarCelulaTexto(formatarData(proposta.data_proposta)));
        row.appendChild(criarCelulaTexto(formatarMoeda(proposta.valor_total)));
        row.appendChild(criarCelulaTexto(formatarDescontoProposta(proposta)));
        row.appendChild(criarCelulaTexto(proposta.status || '-'));
        row.appendChild(criarCelulaTexto(truncarTexto(proposta.descricao)));

        const actionsCell = document.createElement('td');
        actionsCell.className = 'proposal-actions-cell';
        
        const btnVer = criarBotaoAcao('Ver', () => {
            window.open(`proposta-documento.html?id=${proposta.id}`, '_blank');
        }, 'primary');

        const btnBaixar = criarBotaoAcao('Baixar', () => {
            limparFeedback();
            const nomeBase = proposta.numero_proposta ? `proposta-${proposta.numero_proposta}` : `proposta-${proposta.id}`;
            baixarArquivo(`${PROPOSAL_API}/${proposta.id}/documento`, `${nomeBase}.html`, { accept: 'text/html' }).catch((error) => {
                console.error('Erro ao baixar documento da proposta:', error);
                mostrarFeedback('Nao foi possivel baixar o documento da proposta.', true);
            });
        }, 'secondary');
        
        actionsCell.appendChild(btnVer);
        actionsCell.appendChild(btnBaixar);
        row.appendChild(actionsCell);
        proposalElements.propostasTableBody.appendChild(row);
    });
}

function criarCelulaTexto(valor) {
    const td = document.createElement('td');
    td.textContent = valor;
    return td;
}

function obterDescontoProposta(proposta) {
    const descontoProdutos = parseNumero(proposta.valor_desconto_produtos ?? proposta.vl_desc ?? 0);
    const descontoServicos = parseNumero(proposta.valor_desconto_servicos ?? proposta.vl_desc_serv ?? 0);
    return descontoProdutos + descontoServicos;
}

function formatarDescontoProposta(proposta) {
    const desconto = obterDescontoProposta(proposta);
    if (desconto <= 0) return '-';

    const percentualProdutos = parseNumero(proposta.percentual_desconto_produtos ?? proposta.perc_desc ?? 0);
    const percentualServicos = parseNumero(proposta.percentual_desconto_servicos ?? proposta.perc_desc_serv ?? 0);
    const percentuais = [percentualProdutos, percentualServicos].filter((percentual) => percentual > 0);
    const percentualTexto = percentuais.length === 1
        ? ` (${percentuais[0].toLocaleString('pt-BR', { maximumFractionDigits: 2 })}%)`
        : '';

    return `${formatarMoeda(desconto)}${percentualTexto}`;
}

function criarBotaoAcao(texto, onClick, variant = 'secondary') {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = `btn btn-${variant} proposal-action-button`;
    button.textContent = texto;
    button.addEventListener('click', onClick);
    return button;
}

async function baixarArquivo(url, filename, { accept = '*/*' } = {}) {
    const response = await fetch(url, {
        headers: {
            Accept: accept,
        },
    });

    if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
    }

    const blob = await response.blob();
    const objectUrl = URL.createObjectURL(blob);

    try {
        const link = document.createElement('a');
        link.href = objectUrl;
        link.download = filename;
        link.rel = 'noopener';
        document.body.appendChild(link);
        link.click();
        link.remove();
    } finally {
        URL.revokeObjectURL(objectUrl);
    }
}

async function aplicarFiltros() {
    limparFeedback();
    await Promise.all([carregarResumo(), carregarPropostas()]);
}

async function limparFiltros() {
    proposalElements.filterNumeroProposta.value = '';
    proposalElements.filterCliente.value = '';
    proposalElements.filterClienteId.value = '';
    proposalElements.filterTecnico.value = '';
    proposalElements.filterTecnicoId.value = '';
    proposalElements.filterStatus.value = '';
    proposalElements.filterTipoProposta.value = '';
    proposalElements.filterDataInicio.value = '';
    proposalElements.filterDataFim.value = '';
    await aplicarFiltros();
}

function limparFiltroIndividual(targetId, hiddenId) {
    const target = document.getElementById(targetId);
    const hidden = hiddenId ? document.getElementById(hiddenId) : null;

    if (target) {
        target.value = '';
    }

    if (hidden) {
        hidden.value = '';
    }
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

function adicionarEstilosPagina() {
    if (document.getElementById('proposals-inline-styles')) return;

    const style = document.createElement('style');
    style.id = 'proposals-inline-styles';
    style.textContent = `
        .proposals-summary-grid {
            grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
        }

        .proposals-summary-values {
            grid-template-columns: 1fr;
        }

        .proposal-values-card {
            align-items: stretch;
        }

        .proposal-values-content {
            display: flex;
            flex-direction: column;
            gap: 12px;
        }

        .proposal-values-row {
            display: flex;
            flex-direction: column;
            gap: 6px;
        }

        .proposal-values-divider {
            height: 1px;
            width: 100%;
            background: var(--color-gray-light);
            opacity: 0.9;
        }

        /* Mantem o valor completo dentro do card (sem cortar com "..."). */
        .proposal-money {
            white-space: normal !important;
            overflow: hidden !important;
            text-overflow: clip !important;
            overflow-wrap: anywhere;
            word-break: break-word;
            line-height: 1.15;
            font-size: clamp(16px, 1.7vw, 22px);
        }

        .proposal-actions-cell,
        .section-actions {
            display: flex;
            gap: 10px;
            flex-wrap: wrap;
            align-items: center;
        }

        .proposal-actions-cell {
            flex-wrap: nowrap;
        }

        .section-actions {
            justify-content: space-between;
            margin-bottom: 16px;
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

        .proposal-action-button {
            padding: 8px 14px;
            font-size: 12px;
            border: none;
            border-radius: 4px;
            font-weight: 600;
            cursor: pointer;
            transition: all 0.2s;
            white-space: nowrap;
        }

        .btn-primary {
            background-color: #2d4a7a;
            color: white;
        }

        .btn-primary:hover {
            background-color: #1b2d4f;
            box-shadow: 0 2px 8px rgba(43, 74, 122, 0.3);
        }

        .btn-secondary {
            background-color: #6c757d;
            color: white;
        }

        .btn-secondary:hover {
            background-color: #5a6268;
        }

        .filter-input-with-clear {
            display: grid;
            grid-template-columns: minmax(0, 1fr) auto;
            gap: 8px;
            align-items: center;
        }

        .filter-clear-button {
            padding: 9px 12px;
            border: 1px solid #d0d5dd;
            border-radius: 8px;
            background: #f8f9fa;
            color: #495057;
            cursor: pointer;
            font-size: 12px;
            font-weight: 600;
        }

        .filter-clear-button:hover {
            background: #e9ecef;
        }

        .filter-clear-inline {
            margin-top: 8px;
            width: fit-content;
        }

        .search-dropdown li {
            padding: 10px var(--spacing-md);
            min-height: 48px;
            whitespace-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
        }

        .search-dropdown li strong {
            color: var(--color-primary);
            font-weight: 600;
        }
    `;

    document.head.appendChild(style);
}

function setupListeners() {
    proposalElements.btnBuscar.addEventListener('click', aplicarFiltros);
    proposalElements.btnLimpar.addEventListener('click', limparFiltros);

    [
        proposalElements.filterStatus,
        proposalElements.filterTipoProposta,
        proposalElements.filterDataInicio,
        proposalElements.filterDataFim,
    ].forEach((element) => {
        element.addEventListener('keypress', (event) => {
            if (event.key === 'Enter') {
                aplicarFiltros();
            }
        });
    });

    proposalElements.clearButtons.forEach((button) => {
        button.addEventListener('click', async () => {
            limparFiltroIndividual(button.dataset.clearTarget, button.dataset.clearHidden);
            await aplicarFiltros();
        });
    });

    if (proposalElements.btnBaixarLayout) {
        proposalElements.btnBaixarLayout.addEventListener('click', () => {
            limparFeedback();
            baixarArquivo('/api/layouts/proposta-documento', 'layout-proposta-documento.html', { accept: 'text/html' }).catch((error) => {
                console.error('Erro ao baixar layout:', error);
                mostrarFeedback('Nao foi possivel baixar o layout.', true);
            });
        });
    }

    // Busca de propostas por nÃºmero
    proposalElements.filterNumeroProposta.addEventListener('input', async (event) => {
        const search = event.target.value.toLowerCase().trim();
        const listElement = proposalElements.filterNumeroPropostaList;
        
        if (search.length < 1) {
            listElement.style.display = 'none';
            return;
        }

        try {
            const result = await requestJSON(`${PROPOSAL_API}${buildQuery({ numeroProposta: search, limite: 10 })}`);
            const propostas = result.data || [];
            
            limparElemento(listElement);

            if (!propostas.length) {
                const li = document.createElement('li');
                li.className = 'no-result';
                li.textContent = 'Nenhuma proposta encontrada';
                listElement.appendChild(li);
                listElement.style.display = 'block';
                return;
            }

            propostas.forEach((proposta) => {
                const li = document.createElement('li');
                li.innerHTML = `
                    <strong>${proposta.numero_proposta || '-'}</strong> - 
                    ${proposta.cliente_nome || '-'} - 
                    ${formatarData(proposta.data_proposta)} - 
                    ${formatarMoeda(proposta.valor_total)} - 
                    <small style="color: #666;">${proposta.status}</small>
                `;
                li.addEventListener('mousedown', (event) => {
                    event.preventDefault();
                    proposalElements.filterNumeroProposta.value = proposta.numero_proposta;
                    listElement.style.display = 'none';
                    aplicarFiltros();
                });
                listElement.appendChild(li);
            });

            listElement.style.display = 'block';
        } catch (error) {
            console.error('Erro ao buscar propostas:', error);
        }
    });

    proposalElements.filterNumeroProposta.addEventListener('blur', () => {
        setTimeout(() => {
            proposalElements.filterNumeroPropostaList.style.display = 'none';
        }, 200);
    });

    proposalElements.filterNumeroProposta.addEventListener('keypress', (event) => {
        if (event.key === 'Enter') {
            proposalElements.filterNumeroPropostaList.style.display = 'none';
            aplicarFiltros();
        }
    });

    attachDropdownBehavior({
        inputElement: proposalElements.filterCliente,
        hiddenElement: proposalElements.filterClienteId,
        listElement: proposalElements.filterClienteList,
        getItems: () => proposalState.clientes,
        emptyMessage: 'Nenhum cliente encontrado',
    });

    attachDropdownBehavior({
        inputElement: proposalElements.filterTecnico,
        hiddenElement: proposalElements.filterTecnicoId,
        listElement: proposalElements.filterTecnicoList,
        getItems: () => proposalState.tecnicos,
        emptyMessage: 'Nenhum responsavel encontrado',
    });
}

async function inicializarPropostas() {
    adicionarEstilosPagina();
    const online = await verificarAPI();
    if (!online) return;

    await carregarBase();
    setupListeners();
    await aplicarFiltros();
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', inicializarPropostas);
} else {
    inicializarPropostas();
}
