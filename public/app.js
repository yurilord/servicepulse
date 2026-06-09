const API_BASE_URL = '/api';
const DATE_FORMAT_OPTIONS = { day: '2-digit', month: '2-digit', year: 'numeric' };

const appState = {
    tecnicos: [],
    clientes: [],
    resumo: {},
    ordensServico: [],
    filtros: {
        tecnico: '',
        cliente: '',
        propostaNumero: '',
        status: '',
        dataInicio: '',
        dataFim: '',
    },
    paginacao: {
        pagina: 1,
        limite: 10,
        total: 0,
        totalPaginas: 0,
    },
};

const elements = {
    totalOs: document.getElementById('totalOs'),
    abertasOs: document.getElementById('abertasOs'),
    andamentoOs: document.getElementById('andamentoOs'),
    concluidasOs: document.getElementById('concluidasOs'),
    canceladasOs: document.getElementById('canceladasOs'),
    filterTecnico: document.getElementById('filterTecnico'),
    filterTecnicoId: document.getElementById('filterTecnicoId'),
    filterTecnicoList: document.getElementById('filterTecnicoList'),
    filterCliente: document.getElementById('filterCliente'),
    filterClienteId: document.getElementById('filterClienteId'),
    filterClienteList: document.getElementById('filterClienteList'),
    filterPropostaNumero: document.getElementById('filterPropostaNumero'),
    filterStatus: document.getElementById('filterStatus'),
    filterDataInicio: document.getElementById('filterDataInicio'),
    filterDataFim: document.getElementById('filterDataFim'),
    btnBuscar: document.getElementById('btnBuscar'),
    btnLimpar: document.getElementById('btnLimpar'),
    btnPaginaAnterior: document.getElementById('btnPaginaAnterior'),
    btnProximaPagina: document.getElementById('btnProximaPagina'),
    ordersTableBody: document.getElementById('ordersTableBody'),
    tableContainer: document.getElementById('tableContainer'),
    loadingMessage: document.getElementById('loadingMessage'),
    emptyMessage: document.getElementById('emptyMessage'),
    errorMessage: document.getElementById('errorMessage'),
    errorText: document.getElementById('errorText'),
    paginationInfo: document.getElementById('paginationInfo'),
    statusText: document.getElementById('statusText'),
    statusDot: document.querySelector('.status-dot'),
};

function formatarData(dateString) {
    if (!dateString) return '-';

    try {
        const date = new Date(dateString);
        return date.toLocaleDateString('pt-BR', DATE_FORMAT_OPTIONS);
    } catch (error) {
        console.error('Erro ao formatar data:', error);
        return String(dateString);
    }
}

function mapearStatus(status) {
    const statusMap = {
        A: { label: 'Aberta', classe: 'aberta' },
        E: { label: 'Em Andamento', classe: 'andamento' },
        F: { label: 'Concluida', classe: 'concluida' },
        C: { label: 'Cancelada', classe: 'cancelada' },
    };

    return statusMap[status] || { label: status || '-', classe: 'aberta' };
}

function truncarTexto(valor, limite) {
    const texto = String(valor ?? '').trim();

    if (!texto) return '-';
    if (texto.length <= limite) return texto;

    return `${texto.substring(0, limite)}...`;
}

function limparElemento(element) {
    while (element.firstChild) {
        element.removeChild(element.firstChild);
    }
}

function criarCelulaTexto(valor) {
    const td = document.createElement('td');
    td.textContent = valor;
    return td;
}

function criarCelulaStatus(status) {
    const td = document.createElement('td');
    const badge = document.createElement('span');
    const statusInfo = mapearStatus(status);

    badge.className = `status-badge status-${statusInfo.classe}`;
    badge.textContent = statusInfo.label;
    td.appendChild(badge);

    return td;
}

function criarBotaoAcao(texto, onClick, variant = 'secondary') {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = `btn btn-${variant} os-action-button`;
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

function setApiStatus(texto, color) {
    if (elements.statusText) {
        elements.statusText.textContent = texto;
    }

    if (elements.statusDot) {
        elements.statusDot.style.backgroundColor = color;
    }
}

async function fetchAPI(endpoint, params = {}) {
    const query = new URLSearchParams();

    Object.keys(params).forEach((key) => {
        if (params[key] !== '' && params[key] !== null && params[key] !== undefined) {
            query.append(key, params[key]);
        }
    });

    const url = `${API_BASE_URL}${endpoint}${query.toString() ? `?${query.toString()}` : ''}`;
    const response = await fetch(url);

    if (!response.ok) {
        throw new Error(`HTTP ${response.status}: ${response.statusText}`);
    }

    return response.json();
}

function mostrarErro(mensagem) {
    elements.errorText.textContent = mensagem;
    elements.errorMessage.style.display = 'block';
    elements.tableContainer.style.display = 'none';
    elements.emptyMessage.style.display = 'none';
    elements.loadingMessage.style.display = 'none';
}

function limparMensagens() {
    elements.errorMessage.style.display = 'none';
    elements.loadingMessage.style.display = 'none';
    elements.emptyMessage.style.display = 'none';
}

async function carregarTecnicos() {
    try {
        const response = await fetchAPI('/tecnicos');
        if (response.success) {
            appState.tecnicos = response.data;
        }
    } catch (error) {
        console.error('Erro ao carregar tecnicos:', error.message);
    }
}

async function carregarClientes() {
    try {
        const response = await fetchAPI('/clientes');
        if (response.success) {
            appState.clientes = response.data;
        }
    } catch (error) {
        console.error('Erro ao carregar clientes:', error.message);
    }
}

async function carregarResumo() {
    try {
        const response = await fetchAPI('/resumo');
        if (response.success) {
            appState.resumo = response.data;
            atualizarIndicadores();
        }
    } catch (error) {
        console.error('Erro ao carregar resumo:', error.message);
    }
}

async function carregarOrdensServico() {
    try {
        limparMensagens();
        elements.loadingMessage.style.display = 'block';

        const params = {
            pagina: appState.paginacao.pagina,
            limite: appState.paginacao.limite,
            ...appState.filtros,
        };

        const response = await fetchAPI('/os', params);

        if (!response.success) {
            mostrarErro('Erro ao carregar os dados');
            return;
        }

        appState.ordensServico = response.data;
        appState.paginacao = {
            ...appState.paginacao,
            ...response.paginacao,
        };

        if (response.data.length === 0) {
            elements.loadingMessage.style.display = 'none';
            elements.emptyMessage.style.display = 'block';
            elements.tableContainer.style.display = 'none';
            return;
        }

        preencherTabela();
        elements.loadingMessage.style.display = 'none';
        elements.tableContainer.style.display = 'block';
    } catch (error) {
        console.error('Erro ao carregar ordens:', error);
        mostrarErro(`Erro ao carregar ordens: ${error.message}`);
    }
}

function preencherListaBusca(listElement, items, onSelect, emptyMessage) {
    limparElemento(listElement);

    if (items.length === 0) {
        const li = document.createElement('li');
        li.className = 'no-result';
        li.textContent = emptyMessage;
        listElement.appendChild(li);
        return;
    }

    items.forEach((item) => {
        const li = document.createElement('li');
        li.textContent = item.nome;
        li.dataset.id = item.id;
        li.addEventListener('click', () => onSelect(item));
        listElement.appendChild(li);
    });
}

function setupSearchTecnicos() {
    if (!elements.filterTecnico) return;

    elements.filterTecnico.addEventListener('input', (event) => {
        const search = event.target.value.toLowerCase().trim();
        const list = elements.filterTecnicoList;

        if (search.length < 1) {
            list.style.display = 'none';
            return;
        }

        const filtered = appState.tecnicos.filter((tecnico) =>
            tecnico.nome.toLowerCase().includes(search)
        );

        preencherListaBusca(
            list,
            filtered,
            (tecnico) => {
                elements.filterTecnico.value = tecnico.nome;
                elements.filterTecnicoId.value = tecnico.id;
                list.style.display = 'none';
            },
            'Nenhum tecnico encontrado'
        );

        list.style.display = 'block';
    });

    elements.filterTecnico.addEventListener('blur', () => {
        setTimeout(() => {
            elements.filterTecnicoList.style.display = 'none';
        }, 200);
    });
}

function setupSearchClientes() {
    if (!elements.filterCliente) return;

    elements.filterCliente.addEventListener('input', (event) => {
        const search = event.target.value.toLowerCase().trim();
        const list = elements.filterClienteList;

        if (search.length < 1) {
            list.style.display = 'none';
            return;
        }

        const filtered = appState.clientes.filter((cliente) =>
            cliente.nome.toLowerCase().includes(search)
        );

        preencherListaBusca(
            list,
            filtered,
            (cliente) => {
                elements.filterCliente.value = cliente.nome;
                elements.filterClienteId.value = cliente.id;
                list.style.display = 'none';
            },
            'Nenhum cliente encontrado'
        );

        list.style.display = 'block';
    });

    elements.filterCliente.addEventListener('blur', () => {
        setTimeout(() => {
            elements.filterClienteList.style.display = 'none';
        }, 200);
    });
}

function atualizarIndicadores() {
    elements.totalOs.textContent = appState.resumo.total_os || 0;
    elements.abertasOs.textContent = appState.resumo.abertas || 0;
    elements.andamentoOs.textContent = appState.resumo.em_andamento || 0;
    elements.concluidasOs.textContent = appState.resumo.concluidas || 0;
    elements.canceladasOs.textContent = appState.resumo.canceladas || 0;
}

function preencherTabela() {
    limparElemento(elements.ordersTableBody);

    appState.ordensServico.forEach((ordem) => {
        const row = document.createElement('tr');
        const numeroOsCell = document.createElement('td');
        const numeroOsStrong = document.createElement('strong');
        const propostaCell = document.createElement('td');

        numeroOsStrong.textContent = ordem.numero_os || '-';
        numeroOsCell.appendChild(numeroOsStrong);
        propostaCell.textContent = ordem.numero_proposta || '-';

        row.appendChild(criarCelulaTexto(truncarTexto(ordem.id, 8)));
        row.appendChild(numeroOsCell);
        row.appendChild(propostaCell);
        row.appendChild(criarCelulaTexto(ordem.cliente_nome || '-'));
        row.appendChild(criarCelulaTexto(ordem.tecnico_nome || '-'));
        row.appendChild(criarCelulaTexto(formatarData(ordem.data_abertura)));
        row.appendChild(criarCelulaTexto(formatarData(ordem.data_agendada)));
        row.appendChild(criarCelulaStatus(ordem.status));
        row.appendChild(criarCelulaTexto(truncarTexto(ordem.descricao, 60)));

        const actionsCell = document.createElement('td');
        actionsCell.className = 'os-actions-cell';
        const btnVer = criarBotaoAcao('Ver', () => {
            window.open(`os-documento.html?id=${ordem.id}`, '_blank');
        }, 'primary');
        const btnBaixar = criarBotaoAcao('Baixar', () => {
            const nomeBase = ordem.numero_os ? `os-${ordem.numero_os}` : `os-${ordem.id}`;
            baixarArquivo(`${API_BASE_URL}/os/${ordem.id}/documento`, `${nomeBase}.html`, { accept: 'text/html' }).catch((error) => {
                console.error('Erro ao baixar documento da OS:', error);
                mostrarErro('Nao foi possivel baixar o documento da OS.');
            });
        }, 'secondary');

        actionsCell.appendChild(btnVer);
        actionsCell.appendChild(btnBaixar);
        row.appendChild(actionsCell);

        elements.ordersTableBody.appendChild(row);
    });

    const { pagina, totalPaginas, total } = appState.paginacao;
    elements.paginationInfo.textContent = `Pagina ${pagina} de ${totalPaginas} | Total: ${total} registros`;
    atualizarBotoesPaginacao();
}

function atualizarBotoesPaginacao() {
    const { pagina, totalPaginas } = appState.paginacao;

    if (elements.btnPaginaAnterior) {
        elements.btnPaginaAnterior.disabled = pagina <= 1;
    }

    if (elements.btnProximaPagina) {
        elements.btnProximaPagina.disabled = pagina >= totalPaginas;
    }
}

function atualizarFiltros() {
    appState.filtros.tecnico = elements.filterTecnicoId.value;
    appState.filtros.cliente = elements.filterClienteId.value;
    appState.filtros.propostaNumero = elements.filterPropostaNumero.value.trim();
    appState.filtros.status = elements.filterStatus.value;
    appState.filtros.dataInicio = elements.filterDataInicio.value;
    appState.filtros.dataFim = elements.filterDataFim.value;
}

async function limparFiltros() {
    elements.filterTecnico.value = '';
    elements.filterTecnicoId.value = '';
    elements.filterCliente.value = '';
    elements.filterClienteId.value = '';
    elements.filterPropostaNumero.value = '';
    elements.filterStatus.value = '';
    elements.filterDataInicio.value = '';
    elements.filterDataFim.value = '';

    atualizarFiltros();
    appState.paginacao.pagina = 1;

    await carregarOrdensServico();
}

async function buscar() {
    atualizarFiltros();
    appState.paginacao.pagina = 1;
    await carregarOrdensServico();
}

async function navegarPagina(direcao) {
    const proximaPagina = appState.paginacao.pagina + direcao;

    if (proximaPagina < 1 || proximaPagina > appState.paginacao.totalPaginas) {
        atualizarBotoesPaginacao();
        return;
    }

    appState.paginacao.pagina = proximaPagina;
    await carregarOrdensServico();
}

async function verificarStatusAPI() {
    try {
        const response = await fetchAPI('/health');
        if (response.status === 'ok') {
            setApiStatus('API Online', '#4caf50');
            return true;
        }
    } catch (error) {
        console.error('API nao esta disponivel:', error);
    }

    setApiStatus('API Offline', '#f44336');
    return false;
}

function setupEventListeners() {
    if (elements.btnBuscar) {
        elements.btnBuscar.addEventListener('click', buscar);
    }

    if (elements.btnLimpar) {
        elements.btnLimpar.addEventListener('click', limparFiltros);
    }

    if (elements.btnPaginaAnterior) {
        elements.btnPaginaAnterior.addEventListener('click', () => navegarPagina(-1));
    }

    if (elements.btnProximaPagina) {
        elements.btnProximaPagina.addEventListener('click', () => navegarPagina(1));
    }

    [elements.filterStatus, elements.filterDataInicio, elements.filterDataFim, elements.filterPropostaNumero].forEach((element) => {
        if (!element) return;

        element.addEventListener('keypress', (event) => {
            if (event.key === 'Enter') {
                buscar();
            }
        });
    });

    setupSearchTecnicos();
    setupSearchClientes();
}

async function inicializar() {
    const apiOnline = await verificarStatusAPI();

    if (!apiOnline) {
        mostrarErro('API nao esta disponivel. Verifique a conexao e tente novamente.');
        return;
    }

    await Promise.all([
        carregarTecnicos(),
        carregarClientes(),
        carregarResumo(),
    ]);

    await carregarOrdensServico();
    setupEventListeners();
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', inicializar);
} else {
    inicializar();
}
