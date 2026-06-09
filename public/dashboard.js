const DASHBOARD_API = '/api/dashboard';
const META_TRIMESTRAL = 750000;
const META_ANUAL = META_TRIMESTRAL * 4;

const dashboardState = {
    filtros: {
        mes: '',
        dataInicio: '',
        dataFim: '',
    },
    resumo: {},
    proposalStatus: [],
    proposalClients: [],
    proposalTechs: [],
    proposalPeriod: [],
    osStatus: [],
    osTechs: [],
    osClients: [],
    osPeriod: [],
};

const dashboardElements = {
    statusText: document.getElementById('statusText'),
    statusDot: document.querySelector('.status-dot'),
    reportMonth: document.getElementById('reportMonth'),
    reportQuarter: document.getElementById('reportQuarter'),
    reportDateStart: document.getElementById('reportDateStart'),
    reportDateEnd: document.getElementById('reportDateEnd'),
    btnAplicar: document.getElementById('btnAplicar'),
    btnPresentation: document.getElementById('btnPresentation'),
    reportReference: document.getElementById('reportReference'),
    execTotalPropostas: document.getElementById('execTotalPropostas'),
    execValorTotal: document.getElementById('execValorTotal'),
    execValorAprovado: document.getElementById('execValorAprovado'),
    execValorAprovadoOs: document.getElementById('execValorAprovadoOs'),
    execAprovadas: document.getElementById('execAprovadas'),
    execFechadas: document.getElementById('execFechadas'),
    execAbertas: document.getElementById('execAbertas'),
    execCanceladasKpi: document.getElementById('execCanceladasKpi'),
    execProdutoVendido: document.getElementById('execProdutoVendido'),
    execServicoVendido: document.getElementById('execServicoVendido'),
    execTotalOs: document.getElementById('execTotalOs'),
    execOsAbertas: document.getElementById('execOsAbertas'),
    execConversao: document.getElementById('execConversao'),
    execOsComProposta: document.getElementById('execOsComProposta'),
    execMetaAnual: document.getElementById('execMetaAnual'),
    execMetaAnualProgress: document.getElementById('execMetaAnualProgress'),
    execAnualRealizado: document.getElementById('execAnualRealizado'),
    execAnualOsValor: document.getElementById('execAnualOsValor'),
    execAnualFalta: document.getElementById('execAnualFalta'),
    execAnualPercentual: document.getElementById('execAnualPercentual'),
    execAnualPeriodo: document.getElementById('execAnualPeriodo'),
    execMetaTotalPropostas: document.getElementById('execMetaTotalPropostas'),
    execMetaTotalTrimestre: document.getElementById('execMetaTotalTrimestre'),
    execEmAndamento: document.getElementById('execEmAndamento'),
    execCanceladas: document.getElementById('execCanceladas'),
    execMetaTrimestral: document.getElementById('execMetaTrimestral'),
    execFaltaMes: document.getElementById('execFaltaMes'),
    execMetaMensalBase: document.getElementById('execMetaMensalBase'),
    execFaltaMetaResumo: document.getElementById('execFaltaMetaResumo'),
    execMetaProgress: document.getElementById('execMetaProgress'),
    execMetaPercentual: document.getElementById('execMetaPercentual'),
    execMetaPeriodo: document.getElementById('execMetaPeriodo'),
    execMetaSaldo: document.getElementById('execMetaSaldo'),
    execRealizadoTotal: document.getElementById('execRealizadoTotal'),
    execTotalProduto: document.getElementById('execTotalProduto'),
    execTotalServico: document.getElementById('execTotalServico'),
    execTotalOsValor: document.getElementById('execTotalOsValor'),
    execFaltaMeta: document.getElementById('execFaltaMeta'),
    kpiTaxaAprovacao: document.getElementById('kpiTaxaAprovacao'),
    kpiTicketMedio: document.getElementById('kpiTicketMedio'),
    kpiPipeline: document.getElementById('kpiPipeline'),
    kpiPipelineQtd: document.getElementById('kpiPipelineQtd'),
    kpiCoberturaMeta: document.getElementById('kpiCoberturaMeta'),
    kpiBacklogOs: document.getElementById('kpiBacklogOs'),
    kpiOsConcluidas: document.getElementById('kpiOsConcluidas'),
    kpiTempoResolucao: document.getElementById('kpiTempoResolucao'),
    kpiOsSemInicio: document.getElementById('kpiOsSemInicio'),
};

const colors = {
    navy: '#0b1f3a',
    blue: '#005fbd',
    cyan: '#00a6d6',
    green: '#188038',
    orange: '#f57c00',
    red: '#c62828',
    purple: '#6a1b9a',
    yellow: '#fbc02d',
    gray: '#5f6368',
    ink: '#1f2937',
};

const charts = {};
let presentationTimer = null;
let presentationIndex = 0;
let presentationItems = [];
let presentationOverlay = null;

function buildQuery(params = {}) {
    const query = new URLSearchParams();
    Object.entries(params).forEach(([key, value]) => {
        if (value !== '' && value !== null && value !== undefined) {
            query.append(key, value);
        }
    });
    return query.toString() ? `?${query.toString()}` : '';
}

function formatarMoeda(valor) {
    return new Intl.NumberFormat('pt-BR', {
        style: 'currency',
        currency: 'BRL',
    }).format(Number(valor) || 0);
}

function setApiStatus(texto, color) {
    dashboardElements.statusText.textContent = texto;
    dashboardElements.statusDot.style.backgroundColor = color;
}

function setText(element, value) {
    if (element) element.textContent = value;
}

function setWidth(element, value) {
    if (element) element.style.width = value;
}

function formatarReferencia() {
    if (dashboardState.filtros.dataInicio || dashboardState.filtros.dataFim) {
        return `${dashboardState.filtros.dataInicio || '...'} ate ${dashboardState.filtros.dataFim || '...'}`;
    }

    if (dashboardState.filtros.mes) {
        const [ano, mes] = dashboardState.filtros.mes.split('-');
        return `${mes}/${ano}`;
    }

    return 'Periodo atual';
}

function formatarMesAno(mesAno) {
    if (!/^\d{4}-\d{2}$/.test(String(mesAno || ''))) {
        return '--';
    }

    const [ano, mes] = mesAno.split('-');
    return `${mes}/${ano}`;
}

function buildProposalKpiUrl(tipo) {
    const params = new URLSearchParams();
    params.set('tipo', tipo);

    if (dashboardState.filtros.mes) params.set('mes', dashboardState.filtros.mes);
    if (dashboardState.filtros.dataInicio) params.set('dataInicio', dashboardState.filtros.dataInicio);
    if (dashboardState.filtros.dataFim) params.set('dataFim', dashboardState.filtros.dataFim);
    if (dashboardElements.reportQuarter?.value) params.set('trimestre', dashboardElements.reportQuarter.value);

    return `dashboard-propostas-kpi.html?${params.toString()}`;
}

async function requestJSON(url) {
    const response = await fetch(url);
    const data = await response.json();

    if (!response.ok || !data.success) {
        throw new Error(data.message || `HTTP ${response.status}`);
    }

    return data;
}

function getFiltros() {
    return {
        mes: dashboardElements.reportMonth.value,
        trimestreMeta: dashboardElements.reportQuarter.value,
        dataInicio: dashboardElements.reportDateStart.value,
        dataFim: dashboardElements.reportDateEnd.value,
    };
}

async function carregarDashboard() {
    dashboardState.filtros = getFiltros();

    const filtros = buildQuery(dashboardState.filtros);
    const [
        resumo,
        proposalStatus,
        proposalClients,
        proposalTechs,
        proposalPeriod,
        osStatus,
        osTechs,
        osClients,
        osPeriod,
    ] = await Promise.all([
        requestJSON(`${DASHBOARD_API}/resumo-executivo${filtros}`),
        requestJSON(`${DASHBOARD_API}/propostas/status${filtros}`),
        requestJSON(`${DASHBOARD_API}/propostas/clientes${filtros}`),
        requestJSON(`${DASHBOARD_API}/propostas/tecnicos${filtros}`),
        requestJSON(`${DASHBOARD_API}/propostas/periodo${filtros}`),
        requestJSON(`${DASHBOARD_API}/os/status${filtros}`),
        requestJSON(`${DASHBOARD_API}/os/tecnicos${filtros}`),
        requestJSON(`${DASHBOARD_API}/os/clientes${filtros}`),
        requestJSON(`${DASHBOARD_API}/os/periodo${filtros}`),
    ]);

    dashboardState.resumo = resumo.data || {};
    dashboardState.proposalStatus = proposalStatus.data || [];
    dashboardState.proposalClients = proposalClients.data || [];
    dashboardState.proposalTechs = proposalTechs.data || [];
    dashboardState.proposalPeriod = proposalPeriod.data || [];
    dashboardState.osStatus = osStatus.data || [];
    dashboardState.osTechs = osTechs.data || [];
    dashboardState.osClients = osClients.data || [];
    dashboardState.osPeriod = osPeriod.data || [];
}

function renderResumo() {
    const propostas = dashboardState.resumo.propostas || {};
    const ordens = dashboardState.resumo.ordens_servico || {};
    const conversao = dashboardState.resumo.conversao || {};
    const meta = dashboardState.resumo.meta_trimestral || {};
    const metaAnual = dashboardState.resumo.meta_anual || {};
    const kpis = dashboardState.resumo.kpis || {};
    const propostasMeta = meta.propostas || propostas;
    const valorMeta = Number(meta.valor_meta || META_TRIMESTRAL);
    const valorMetaMensal = valorMeta / 3;
    const realizado = Number(meta.valor_realizado ?? propostas.valor_aprovado ?? 0);
    const realizadoMes = Number(propostas.valor_aprovado ?? 0);
    const faltaMes = Math.max(0, valorMetaMensal - realizadoMes);
    const faltaMeta = Math.max(0, Number(meta.valor_faltante ?? (valorMeta - realizado)));
    const saldoMeta = realizado - valorMeta;
    const percentualMeta = valorMeta > 0 ? Math.min(100, (realizado / valorMeta) * 100) : 0;
    const valorMetaAnual = Number(metaAnual.valor_meta || META_ANUAL);
    const realizadoAnual = Number(metaAnual.valor_realizado ?? 0);
    const faltaMetaAnual = Math.max(0, Number(metaAnual.valor_faltante ?? (valorMetaAnual - realizadoAnual)));
    const percentualMetaAnual = valorMetaAnual > 0 ? Math.min(100, (realizadoAnual / valorMetaAnual) * 100) : 0;
    const emAndamento = Number(
        propostasMeta.propostas_em_andamento ??
        (Number(propostasMeta.propostas_em_aberto || 0) + Number(propostasMeta.propostas_enviadas || 0))
    );
    const osMetaCount = Number(propostasMeta.os_com_valor || 0);

    setText(dashboardElements.reportReference, formatarReferencia());
    setText(dashboardElements.execTotalPropostas, propostas.total_propostas || 0);
    setText(dashboardElements.execValorTotal, formatarMoeda(propostas.valor_total_propostas));
    setText(dashboardElements.execMetaTrimestral, formatarMoeda(valorMeta));
    setText(dashboardElements.execValorAprovado, formatarMoeda(propostas.valor_aprovado_com_os ?? propostas.valor_aprovado));
    setText(dashboardElements.execValorAprovadoOs, formatarMoeda(propostas.valor_aprovado_os));
    setText(dashboardElements.execAprovadas, propostas.propostas_aprovadas || 0);
    setText(dashboardElements.execFechadas, propostas.propostas_aprovadas || 0);
    setText(dashboardElements.execAbertas, propostas.propostas_em_aberto || 0);
    setText(dashboardElements.execCanceladasKpi, propostas.propostas_canceladas || 0);
    setText(dashboardElements.execProdutoVendido, formatarMoeda(propostas.valor_produtos_aprovados));
    setText(dashboardElements.execServicoVendido, formatarMoeda(propostas.valor_servicos_aprovados));
    setText(dashboardElements.execTotalOs, ordens.total_os || 0);
    setText(dashboardElements.execOsAbertas, ordens.os_abertas || 0);
    setText(dashboardElements.execConversao, `${Number(conversao.taxa_conversao || 0).toFixed(1)}%`);
    setText(dashboardElements.execOsComProposta, conversao.os_geradas_de_proposta || 0);
    setText(dashboardElements.execMetaAnual, formatarMoeda(valorMetaAnual));
    setText(dashboardElements.execAnualRealizado, formatarMoeda(realizadoAnual));
    setText(dashboardElements.execAnualOsValor, formatarMoeda(metaAnual.valor_os));
    setText(dashboardElements.execAnualFalta, formatarMoeda(faltaMetaAnual));
    setText(dashboardElements.execAnualPercentual, `${percentualMetaAnual.toFixed(1)}%`);
    setText(dashboardElements.execAnualPeriodo, `${formatarMesAno(metaAnual.periodo_inicio)} a ${formatarMesAno(metaAnual.periodo_fim)}`);
    setWidth(dashboardElements.execMetaAnualProgress, `${percentualMetaAnual}%`);
    setText(dashboardElements.execMetaTotalPropostas, Number(propostasMeta.propostas_aprovadas || 0) + osMetaCount);
    setText(dashboardElements.execMetaTotalTrimestre, Number(propostasMeta.total_propostas || 0) + osMetaCount);
    setText(dashboardElements.execEmAndamento, emAndamento);
    setText(dashboardElements.execCanceladas, propostasMeta.propostas_canceladas || 0);
    setText(dashboardElements.execRealizadoTotal, formatarMoeda(realizado));
    setText(dashboardElements.execTotalProduto, formatarMoeda(meta.valor_produtos ?? propostasMeta.valor_produtos_aprovados));
    setText(dashboardElements.execTotalServico, formatarMoeda(meta.valor_servicos ?? propostasMeta.valor_servicos_aprovados));
    setText(dashboardElements.execTotalOsValor, formatarMoeda(meta.valor_os));
    setText(dashboardElements.execFaltaMes, formatarMoeda(faltaMes));
    setText(dashboardElements.execMetaMensalBase, formatarMoeda(valorMetaMensal));
    setText(dashboardElements.execFaltaMetaResumo, formatarMoeda(faltaMeta));
    setText(dashboardElements.execFaltaMeta, formatarMoeda(faltaMeta));
    setWidth(dashboardElements.execMetaProgress, `${percentualMeta}%`);
    setText(dashboardElements.execMetaPercentual, `${percentualMeta.toFixed(1)}%`);
    setText(dashboardElements.execMetaPeriodo, `${formatarMesAno(meta.periodo_inicio)} a ${formatarMesAno(meta.periodo_fim)}`);
    setText(dashboardElements.execMetaSaldo, saldoMeta >= 0
        ? `Superavit: ${formatarMoeda(saldoMeta)}`
        : `Falta: ${formatarMoeda(Math.abs(saldoMeta))}`);
    setText(dashboardElements.kpiTaxaAprovacao, `${Number(kpis.taxa_aprovacao || 0).toFixed(1)}%`);
    setText(dashboardElements.kpiTicketMedio, formatarMoeda(kpis.ticket_medio_aprovado));
    setText(dashboardElements.kpiPipeline, formatarMoeda(kpis.valor_pipeline));
    setText(dashboardElements.kpiPipelineQtd, kpis.propostas_pipeline || 0);
    setText(dashboardElements.kpiCoberturaMeta, `${Number(kpis.cobertura_meta || 0).toFixed(1)}x`);
    setText(dashboardElements.kpiBacklogOs, kpis.os_backlog || 0);
    setText(dashboardElements.kpiOsConcluidas, kpis.os_concluidas || 0);
    setText(dashboardElements.kpiTempoResolucao, `${Number(kpis.tempo_medio_resolucao_horas || 0).toFixed(1)}h`);
    setText(dashboardElements.kpiOsSemInicio, kpis.os_sem_inicio || 0);
}

function destroyChart(id) {
    if (charts[id]) {
        charts[id].destroy();
    }
}

function createChart(id, config) {
    destroyChart(id);
    const canvas = document.getElementById(id);
    if (!canvas || typeof window.Chart === 'undefined') return;
    charts[id] = new Chart(canvas, config);
}

function formatChartCurrency(value) {
    return new Intl.NumberFormat('pt-BR', {
        style: 'currency',
        currency: 'BRL',
        maximumFractionDigits: 0,
    }).format(Number(value) || 0);
}

function normalizeDashboardStatus(status) {
    const value = String(status || '').trim().toUpperCase();
    if (value === 'REPROVADA') return 'CANCELADA';
    return value || 'NAO INFORMADO';
}

function aggregateStatusRows(rows) {
    const map = new Map();
    (rows || []).forEach((item) => {
        const status = normalizeDashboardStatus(item.status);
        const current = map.get(status) || { status, total: 0, valor_total: 0 };
        current.total += Number(item.total) || 0;
        current.valor_total += Number(item.valor_total) || 0;
        map.set(status, current);
    });
    return Array.from(map.values()).sort((a, b) => b.total - a.total);
}

function getChartOptions({ indexAxis, currency = false, legend = true } = {}) {
    return {
        indexAxis,
        responsive: true,
        maintainAspectRatio: true,
        plugins: {
            legend: { display: legend, position: 'bottom' },
            tooltip: {
                callbacks: currency
                    ? { label: (context) => `${context.dataset.label || 'Valor'}: ${formatChartCurrency(context.parsed.x ?? context.parsed.y ?? context.raw)}` }
                    : undefined,
            },
        },
        scales: currency ? {
            y: indexAxis === 'y' ? undefined : { ticks: { callback: formatChartCurrency } },
            x: indexAxis === 'y' ? { ticks: { callback: formatChartCurrency } } : undefined,
        } : undefined,
    };
}

function renderCharts() {
    const proposalStatus = aggregateStatusRows(dashboardState.proposalStatus);
    const statusColor = (status) => ({
        APROVADA: colors.green,
        CANCELADA: colors.red,
        'EM ABERTO': colors.blue,
        ENVIADA: colors.orange,
    }[status] || colors.gray);
    const aprovadasStatus = proposalStatus.find((item) => item.status === 'APROVADA') || {};
    const canceladasStatus = proposalStatus.find((item) => item.status === 'CANCELADA') || {};

    createChart('chartProposalStatus', {
        type: 'doughnut',
        data: {
            labels: proposalStatus.map((item) => item.status),
            datasets: [{
                data: proposalStatus.map((item) => Number(item.total) || 0),
                backgroundColor: proposalStatus.map((item) => statusColor(item.status)),
            }],
        },
        options: getChartOptions(),
    });

    createChart('chartProposalBalanceQty', {
        type: 'bar',
        data: {
            labels: ['Aprovadas', 'Canceladas'],
            datasets: [{
                label: 'Quantidade',
                data: [Number(aprovadasStatus.total) || 0, Number(canceladasStatus.total) || 0],
                backgroundColor: [colors.green, colors.red],
                borderRadius: 10,
            }],
        },
        options: getChartOptions({ legend: false }),
    });

    createChart('chartProposalBalanceValue', {
        type: 'bar',
        data: {
            labels: ['Aprovadas', 'Canceladas'],
            datasets: [{
                label: 'Valor',
                data: [Number(aprovadasStatus.valor_total) || 0, Number(canceladasStatus.valor_total) || 0],
                backgroundColor: [colors.green, colors.red],
                borderRadius: 10,
            }],
        },
        options: getChartOptions({ currency: true, legend: false }),
    });

    createChart('chartProposalClientsQty', {
        type: 'bar',
        data: {
            labels: dashboardState.proposalClients.map((item) => item.cliente),
            datasets: [{
                label: 'Quantidade',
                data: dashboardState.proposalClients.map((item) => Number(item.total_propostas) || 0),
                backgroundColor: colors.blue,
                borderRadius: 10,
            }],
        },
        options: getChartOptions({ indexAxis: 'y', legend: false }),
    });

    createChart('chartProposalClientsValue', {
        type: 'bar',
        data: {
            labels: dashboardState.proposalClients.map((item) => item.cliente),
            datasets: [{
                label: 'Valor Total',
                data: dashboardState.proposalClients.map((item) => Number(item.valor_total) || 0),
                backgroundColor: colors.purple,
                borderRadius: 10,
            }],
        },
        options: getChartOptions({ indexAxis: 'y', currency: true, legend: false }),
    });

    createChart('chartProposalTechsQty', {
        type: 'bar',
        data: {
            labels: dashboardState.proposalTechs.map((item) => item.tecnico),
            datasets: [{
                label: 'Quantidade',
                data: dashboardState.proposalTechs.map((item) => Number(item.total_propostas) || 0),
                backgroundColor: colors.cyan,
                borderRadius: 10,
            }],
        },
        options: getChartOptions({ indexAxis: 'y', legend: false }),
    });

    createChart('chartProposalTechsValue', {
        type: 'bar',
        data: {
            labels: dashboardState.proposalTechs.map((item) => item.tecnico),
            datasets: [{
                label: 'Valor Total',
                data: dashboardState.proposalTechs.map((item) => Number(item.valor_total) || 0),
                backgroundColor: colors.orange,
                borderRadius: 10,
            }],
        },
        options: getChartOptions({ indexAxis: 'y', currency: true, legend: false }),
    });

    createChart('chartProposalPeriodQty', {
        type: 'line',
        data: {
            labels: dashboardState.proposalPeriod.map((item) => item.periodo_label),
            datasets: [{
                label: 'Quantidade',
                data: dashboardState.proposalPeriod.map((item) => Number(item.total) || 0),
                borderColor: colors.blue,
                backgroundColor: 'rgba(0,95,189,0.16)',
                fill: true,
                tension: 0.3,
            }],
        },
        options: getChartOptions(),
    });

    createChart('chartProposalPeriodValue', {
        type: 'line',
        data: {
            labels: dashboardState.proposalPeriod.map((item) => item.periodo_label),
            datasets: [{
                label: 'Valor Total',
                data: dashboardState.proposalPeriod.map((item) => Number(item.valor_total) || 0),
                borderColor: colors.purple,
                backgroundColor: 'rgba(106,27,154,0.16)',
                fill: true,
                tension: 0.3,
            }],
        },
        options: getChartOptions({ currency: true }),
    });

    createChart('chartOsStatus', {
        type: 'pie',
        data: {
            labels: dashboardState.osStatus.map((item) => item.status),
            datasets: [{
                data: dashboardState.osStatus.map((item) => Number(item.total) || 0),
                backgroundColor: [colors.blue, colors.orange, colors.green, colors.red, colors.gray],
            }],
        },
        options: getChartOptions(),
    });

    createChart('chartOsStatusValue', {
        type: 'bar',
        data: {
            labels: dashboardState.osStatus.map((item) => item.status),
            datasets: [{
                label: 'Valor Total',
                data: dashboardState.osStatus.map((item) => Number(item.valor_total) || 0),
                backgroundColor: dashboardState.osStatus.map((item) => item.status === 'Cancelada' ? colors.red : colors.navy),
                borderRadius: 10,
            }],
        },
        options: getChartOptions({ currency: true, legend: false }),
    });

    createChart('chartOsTechsQty', {
        type: 'bar',
        data: {
            labels: dashboardState.osTechs.map((item) => item.tecnico),
            datasets: [{
                label: 'Total de OS',
                data: dashboardState.osTechs.map((item) => Number(item.total_os) || 0),
                backgroundColor: colors.blue,
                borderRadius: 10,
            }],
        },
        options: getChartOptions({ indexAxis: 'y', legend: false }),
    });

    createChart('chartOsTechsValue', {
        type: 'bar',
        data: {
            labels: dashboardState.osTechs.map((item) => item.tecnico),
            datasets: [{
                label: 'Valor Total',
                data: dashboardState.osTechs.map((item) => Number(item.valor_total) || 0),
                backgroundColor: colors.purple,
                borderRadius: 10,
            }],
        },
        options: getChartOptions({ indexAxis: 'y', currency: true, legend: false }),
    });

    createChart('chartOsClientsQty', {
        type: 'bar',
        data: {
            labels: dashboardState.osClients.map((item) => item.cliente),
            datasets: [{
                label: 'Total de OS',
                data: dashboardState.osClients.map((item) => Number(item.total_os) || 0),
                backgroundColor: colors.cyan,
                borderRadius: 10,
            }],
        },
        options: getChartOptions({ indexAxis: 'y', legend: false }),
    });

    createChart('chartOsClientsValue', {
        type: 'bar',
        data: {
            labels: dashboardState.osClients.map((item) => item.cliente),
            datasets: [{
                label: 'Valor Total',
                data: dashboardState.osClients.map((item) => Number(item.valor_total) || 0),
                backgroundColor: colors.orange,
                borderRadius: 10,
            }],
        },
        options: getChartOptions({ indexAxis: 'y', currency: true, legend: false }),
    });

    createChart('chartOsPeriodQty', {
        type: 'line',
        data: {
            labels: dashboardState.osPeriod.map((item) => item.periodo_label),
            datasets: [{
                label: 'OS',
                data: dashboardState.osPeriod.map((item) => Number(item.total) || 0),
                borderColor: colors.blue,
                backgroundColor: 'rgba(0,95,189,0.16)',
                fill: true,
                tension: 0.3,
            }],
        },
        options: getChartOptions(),
    });

    createChart('chartOsPeriodValue', {
        type: 'line',
        data: {
            labels: dashboardState.osPeriod.map((item) => item.periodo_label),
            datasets: [{
                label: 'Valor Total',
                data: dashboardState.osPeriod.map((item) => Number(item.valor_total) || 0),
                borderColor: colors.purple,
                backgroundColor: 'rgba(106,27,154,0.16)',
                fill: true,
                tension: 0.3,
            }],
        },
        options: getChartOptions({ currency: true }),
    });
}

function definirMesAtual() {
    const hoje = new Date();
    const mesAtual = `${hoje.getFullYear()}-${String(hoje.getMonth() + 1).padStart(2, '0')}`;
    dashboardElements.reportMonth.value = mesAtual;
}

function adicionarEstilos() {
    if (document.getElementById('dashboard-inline-styles')) return;

    const style = document.createElement('style');
    style.id = 'dashboard-inline-styles';
    style.textContent = `
        .report-filter-section,
        .meta-section,
        .resumo-section,
        .module-section,
        .grafico-container {
            background: #fff;
            border-radius: 18px;
            box-shadow: 0 16px 40px rgba(15, 36, 55, 0.08);
        }

        .report-filter-section,
        .meta-section,
        .resumo-section,
        .module-section {
            padding: 28px;
            margin-bottom: 24px;
        }

        .report-filter-header,
        .report-section-heading {
            display: flex;
            justify-content: space-between;
            gap: 18px;
            align-items: end;
            flex-wrap: wrap;
        }

        .report-filter-actions {
            display: flex;
            gap: 12px;
            align-items: end;
            flex-wrap: wrap;
        }

        .report-filter-description {
            margin-top: 8px;
            color: #607282;
            max-width: 680px;
        }

        .filter-group-inline {
            min-width: 220px;
        }

        .report-chip,
        .module-chip {
            display: inline-flex;
            align-items: center;
            padding: 8px 14px;
            border-radius: 999px;
            background: rgba(26, 58, 82, 0.12);
            color: #1a3a52;
            font-size: 12px;
            font-weight: 700;
            text-transform: uppercase;
            letter-spacing: 0.08em;
        }

        .module-chip-operational {
            background: rgba(79, 129, 189, 0.16);
            color: #1b2d4f;
        }

        .resumo-grid {
            display: grid;
            grid-template-columns: repeat(4, minmax(0, 1fr));
            gap: 16px;
            margin-top: 16px;
            align-items: stretch;
        }

        .resumo-card {
            display: flex;
            flex-direction: column;
            justify-content: space-between;
            background: linear-gradient(145deg, #ffffff 0%, #f4f8fd 58%, #e8f1fb 100%);
            border: 1px solid #d9e7f4;
            border-radius: 16px;
            padding: 20px;
            min-height: 142px;
            min-width: 0;
            box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.9);
        }

        .resumo-card h3 {
            font-size: 12px;
            color: #607282;
            text-transform: uppercase;
            letter-spacing: 0.08em;
            margin-bottom: 8px;
        }

        .resumo-value {
            font-size: clamp(18px, 3.2vw, 30px);
            font-weight: 700;
            color: #17384d;
            margin-bottom: 6px;
            line-height: 1.1;
            letter-spacing: -0.4px;
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
        }

        .resumo-subtitle {
            color: #6c757d;
            font-size: 13px;
        }

        .resumo-breakdown {
            display: flex;
            flex-wrap: wrap;
            gap: 6px 12px;
            color: #6c757d;
            font-size: 12px;
            line-height: 1.35;
        }

        .resumo-breakdown span {
            min-width: 0;
            white-space: nowrap;
        }

        .resumo-breakdown strong {
            color: #17384d;
            font-weight: 700;
        }

        .kpi-grid {
            display: grid;
            grid-template-columns: repeat(4, minmax(0, 1fr));
            gap: 14px;
            margin-top: 16px;
        }

        .kpi-grid-operational {
            grid-template-columns: repeat(5, minmax(0, 1fr));
        }

        .kpi-card {
            display: flex;
            flex-direction: column;
            justify-content: space-between;
            min-width: 0;
            min-height: 128px;
            padding: 18px;
            border: 1px solid #dce9f5;
            border-radius: 12px;
            background: linear-gradient(145deg, #ffffff 0%, #f4f9fe 100%);
            box-shadow: inset 0 3px 0 rgba(79, 129, 189, 0.26);
        }

        .kpi-card h3 {
            margin-bottom: 8px;
            color: #607282;
            font-size: 11px;
            font-weight: 800;
            text-transform: uppercase;
            letter-spacing: 0.08em;
        }

        .kpi-value {
            margin-bottom: 6px;
            color: #17384d;
            font-size: clamp(18px, 2.4vw, 26px);
            font-weight: 800;
            line-height: 1.08;
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
        }

        .kpi-subtitle {
            color: #6c757d;
            font-size: 12px;
            line-height: 1.35;
        }

        .meta-grid {
            display: grid;
            grid-template-columns: 1.15fr repeat(3, minmax(190px, 1fr));
            gap: 16px;
            margin-top: 18px;
        }

        .meta-card {
            position: relative;
            overflow: hidden;
            min-width: 0;
            padding: 18px;
            border-radius: 14px;
            background: linear-gradient(135deg, #0f1a2e 0%, #1b2d4f 48%, #4f81bd 100%);
            color: #fff;
            border: 1px solid rgba(255, 255, 255, 0.22);
            box-shadow: 0 14px 30px rgba(22, 50, 71, 0.18);
            animation: metaCardIn 520ms ease both;
        }

        .meta-card:nth-child(2) { animation-delay: 70ms; }
        .meta-card:nth-child(3) { animation-delay: 140ms; }
        .meta-card:nth-child(4) { animation-delay: 210ms; }

        .annual-goal-section {
            margin-bottom: 18px;
        }

        .annual-goal-card {
            display: grid;
            grid-template-columns: minmax(260px, 0.9fr) minmax(320px, 1.1fr);
            gap: 18px;
            align-items: end;
            padding: 22px;
            border: 1px solid #dfe9ef;
            border-radius: 14px;
            background: linear-gradient(145deg, #ffffff 0%, #f5f9fe 52%, #eaf3fc 100%);
            box-shadow: 0 14px 34px rgba(23, 56, 77, 0.12);
        }

        .annual-goal-main {
            min-width: 0;
        }

        .annual-goal-card h2 {
            margin-bottom: 8px;
            color: #607282;
            font-size: 12px;
            font-weight: 800;
            text-transform: uppercase;
            letter-spacing: 0.08em;
        }

        .annual-goal-value {
            margin: 0 0 14px;
            color: #17384d;
            font-size: clamp(24px, 3.2vw, 40px);
            font-weight: 900;
            line-height: 1;
            white-space: nowrap;
        }

        .annual-goal-progress {
            height: 10px;
            overflow: hidden;
            border-radius: 999px;
            background: #eaf1f4;
        }

        .annual-goal-progress span {
            display: block;
            width: 0;
            height: 100%;
            border-radius: inherit;
            background: linear-gradient(90deg, #1b2d4f, #4f81bd, #dbeaf8);
            transition: width 900ms cubic-bezier(0.2, 0.8, 0.2, 1);
        }

        .annual-goal-stats {
            display: grid;
            grid-template-columns: repeat(2, minmax(0, 1fr));
            gap: 10px 18px;
            color: #607282;
            font-size: 13px;
            line-height: 1.35;
        }

        .annual-goal-stats span {
            min-width: 0;
        }

        .annual-goal-stats strong {
            color: #17384d;
            font-weight: 800;
        }

        .meta-card::after {
            content: "";
            position: absolute;
            inset: -40% auto auto -20%;
            width: 170px;
            height: 170px;
            border-radius: 50%;
            background: rgba(255, 255, 255, 0.14);
            animation: metaGlow 5s ease-in-out infinite;
        }

        .meta-card h3,
        .meta-card p,
        .meta-card div {
            position: relative;
            z-index: 1;
        }

        .meta-card h3 {
            margin-bottom: 8px;
            color: rgba(255, 255, 255, 0.82);
            font-size: 11px;
            font-weight: 800;
            text-transform: uppercase;
            letter-spacing: 0.08em;
        }

        .meta-value {
            margin-bottom: 8px;
            color: #fff;
            font-size: clamp(19px, 2.5vw, 28px);
            font-weight: 800;
            line-height: 1.05;
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
        }

        .meta-subtitle,
        .meta-breakdown {
            color: rgba(255, 255, 255, 0.8);
            font-size: 12px;
            line-height: 1.35;
        }

        .meta-breakdown {
            display: flex;
            flex-wrap: wrap;
            gap: 6px 12px;
        }

        .meta-breakdown span {
            white-space: nowrap;
        }

        .meta-breakdown strong,
        .meta-subtitle span {
            color: #fff;
            font-weight: 800;
        }

        .meta-progress {
            height: 8px;
            border-radius: 999px;
            background: rgba(255, 255, 255, 0.22);
            margin: 10px 0 8px;
        }

        .meta-progress span {
            display: block;
            width: 0;
            height: 100%;
            border-radius: inherit;
            background: #fff;
            box-shadow: 0 0 18px rgba(255, 255, 255, 0.7);
            transition: width 900ms cubic-bezier(0.2, 0.8, 0.2, 1);
        }

        @keyframes metaCardIn {
            from {
                opacity: 0;
                transform: translateY(14px) scale(0.98);
            }
            to {
                opacity: 1;
                transform: translateY(0) scale(1);
            }
        }

        @keyframes metaGlow {
            0%, 100% {
                transform: translate(0, 0);
                opacity: 0.8;
            }
            50% {
                transform: translate(24px, 18px);
                opacity: 0.35;
            }
        }

        .graficos-section {
            display: grid;
            grid-template-columns: repeat(2, minmax(0, 1fr));
            gap: 24px;
            margin-top: 24px;
        }

        .graficos-section-wide {
            grid-template-columns: 1fr;
        }

        .grafico-container {
            padding: 24px;
            border: 1px solid #dce9f5;
            background: linear-gradient(145deg, #ffffff 0%, #f7fbff 100%);
        }

        .grafico-title {
            font-size: 14px;
            color: #1a3a52;
            font-weight: 700;
            margin-bottom: 16px;
            text-transform: uppercase;
            letter-spacing: 0.08em;
        }

        .dashboard-kpi-link {
            cursor: pointer;
            transition: transform 160ms ease, box-shadow 160ms ease, border-color 160ms ease;
        }

        .dashboard-kpi-link:hover {
            transform: translateY(-2px);
            border-color: rgba(31, 122, 140, 0.45);
            box-shadow: 0 18px 36px rgba(23, 56, 77, 0.16);
        }

        body.dashboard-presenting {
            overflow: hidden;
        }

        .dashboard-slide-overlay {
            position: fixed;
            inset: 0;
            z-index: 9999;
            display: grid;
            grid-template-rows: auto 1fr auto;
            gap: 6px;
            padding: 8px;
            background:
                radial-gradient(circle at top left, rgba(0, 166, 214, 0.20), transparent 30%),
                linear-gradient(135deg, #061426 0%, #0b1f3a 48%, #122f57 100%);
            color: #fff;
        }

        .dashboard-slide-header,
        .dashboard-slide-footer {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 10px;
            min-height: 30px;
        }

        .dashboard-slide-title {
            min-width: 0;
        }

        .dashboard-slide-eyebrow {
            margin-bottom: 2px;
            color: rgba(255, 255, 255, 0.68);
            font-size: 10px;
            font-weight: 800;
            text-transform: uppercase;
            letter-spacing: 0.08em;
        }

        .dashboard-slide-title h2 {
            color: #fff;
            font-size: clamp(16px, 1.9vw, 28px);
            line-height: 1.05;
            margin: 0;
            overflow-wrap: anywhere;
        }

        .dashboard-slide-close {
            min-width: 34px;
            height: 34px;
            border: 1px solid rgba(255, 255, 255, 0.30);
            border-radius: 8px;
            background: rgba(255, 255, 255, 0.10);
            color: #fff;
            font-size: 20px;
            cursor: pointer;
        }

        .dashboard-slide-stage {
            display: grid;
            place-items: center;
            width: 100%;
            height: 100%;
            min-height: 0;
            overflow: hidden;
        }

        .dashboard-slide-card {
            width: 100%;
            height: 100%;
            overflow: hidden;
            display: block;
            padding: 0;
            border: 0;
            border-radius: 0;
            background: transparent;
            color: #1f2937;
            box-shadow: none;
        }

        .dashboard-slide-content {
            transform-origin: top left;
            will-change: transform;
            width: 100%;
        }

        .dashboard-slide-card .resumo-card,
        .dashboard-slide-card .kpi-card,
        .dashboard-slide-card .meta-card,
        .dashboard-slide-card .annual-goal-card,
        .dashboard-slide-card .grafico-container {
            width: 100%;
            min-height: auto;
            box-shadow: none;
            transform: none;
        }

        .dashboard-slide-card .annual-goal-section,
        .dashboard-slide-card .meta-section,
        .dashboard-slide-card .resumo-section,
        .dashboard-slide-card .module-section {
            margin: 0;
            min-height: 100%;
            padding: clamp(10px, 1.3vw, 18px);
            background: #ffffff;
            border-radius: 0;
            box-shadow: none;
        }

        .dashboard-slide-card .annual-goal-card {
            grid-template-columns: minmax(240px, 0.9fr) minmax(260px, 1.1fr);
        }

        .dashboard-slide-card .meta-grid,
        .dashboard-slide-card .resumo-grid,
        .dashboard-slide-card .kpi-grid {
            grid-template-columns: repeat(auto-fit, minmax(210px, 1fr));
        }

        .dashboard-slide-card .graficos-section {
            grid-template-columns: repeat(auto-fit, minmax(320px, 1fr));
        }

        .dashboard-slide-card .grafico-container {
            padding: clamp(10px, 1.2vw, 16px);
        }

        .dashboard-slide-card .dashboard-presentation-split .report-section-heading {
            margin-bottom: 12px;
        }

        .dashboard-slide-card .dashboard-presentation-split .graficos-section {
            margin-top: 12px;
        }

        .dashboard-slide-card canvas {
            max-height: 42vh !important;
        }

        .dashboard-slide-progress {
            flex: 1;
            height: 6px;
            overflow: hidden;
            border-radius: 999px;
            background: rgba(255, 255, 255, 0.18);
        }

        .dashboard-slide-progress span {
            display: block;
            height: 100%;
            width: 0;
            border-radius: inherit;
            background: #fbc02d;
            transition: width 260ms ease;
        }

        .dashboard-slide-counter {
            color: rgba(255, 255, 255, 0.82);
            font-size: 12px;
            font-weight: 800;
            white-space: nowrap;
        }

        @media (max-width: 720px) {
            .dashboard-slide-overlay {
                padding: 6px;
            }

            .dashboard-slide-card {
                height: 100%;
                padding: 0;
            }

            .dashboard-slide-eyebrow {
                display: none;
            }
        }

        @media (max-width: 1024px) {
            .meta-grid {
                grid-template-columns: repeat(2, minmax(0, 1fr));
            }

            .kpi-grid {
                grid-template-columns: repeat(2, minmax(0, 1fr));
            }

            .resumo-grid {
                grid-template-columns: repeat(2, minmax(0, 1fr));
            }

            .kpi-grid-operational {
                grid-template-columns: repeat(2, minmax(0, 1fr));
            }

            .graficos-section {
                grid-template-columns: 1fr;
            }
        }

        @media (max-width: 640px) {
            .annual-goal-card,
            .resumo-grid,
            .meta-grid,
            .kpi-grid {
                grid-template-columns: 1fr;
            }

            .annual-goal-stats {
                grid-template-columns: 1fr;
            }
        }
    `;
    document.head.appendChild(style);
}

async function verificarAPI() {
    try {
        const data = await requestJSON('/api/health');
        if (data.status === 'ok') {
            setApiStatus('API Online', '#4caf50');
            return true;
        }
    } catch (error) {
        console.error('Falha ao verificar API:', error);
    }

    setApiStatus('API Offline', '#f44336');
    return false;
}

async function aplicarFiltros() {
    if (presentationTimer) stopPresentation();
    await carregarDashboard();
    renderResumo();
    renderCharts();
}

function getPresentationLabel(element, index, total) {
    const title = element.dataset.presentationTitle || element.querySelector('h2, h3, .grafico-title')?.textContent?.trim();
    const value = element.matches('.annual-goal-section, .meta-section, .resumo-section, .module-section')
        ? ''
        : element.querySelector('.annual-goal-value, .meta-value, .resumo-value, .kpi-value')?.textContent?.trim();
    const parts = [`${index + 1}/${total}`];
    if (title) parts.push(title);
    if (value) parts.push(value);
    return parts.join(' - ');
}

function createPresentationSplitSlide(source, title, childIndexes) {
    if (!source) return null;

    const slide = document.createElement('section');
    slide.className = `${source.className} dashboard-presentation-split`;
    slide.dataset.presentationTitle = title;
    slide.dataset.presentationVirtual = 'true';

    const heading = source.querySelector('.report-section-heading')?.cloneNode(true);
    if (heading) {
        const titleElement = heading.querySelector('.section-title');
        if (titleElement) titleElement.textContent = title;
        slide.appendChild(heading);
    }

    const slideChildren = Array.from(source.children);
    childIndexes.forEach((index) => {
        const child = slideChildren[index];
        if (child) slide.appendChild(child.cloneNode(true));
    });

    return slide;
}

function collectPresentationItems() {
    const findSectionByTitle = (selector, titlePart) =>
        Array.from(document.querySelectorAll(selector)).find((section) =>
            section.querySelector('.section-title')?.textContent?.toLowerCase().includes(titlePart)
        );

    const proposalSection = findSectionByTitle('.module-section', 'propostas');
    const osSection = findSectionByTitle('.module-section', 'ordens de servico');
    const blocks = [
        { selector: '.annual-goal-section', title: 'Meta Anual' },
        { selector: '.meta-section', title: 'Meta Trimestral' },
        { selector: '.resumo-section', title: 'KPIs Gerenciais' },
        { element: createPresentationSplitSlide(proposalSection, 'Dashboard de Propostas - Parte 1', [1, 2]) },
        { element: createPresentationSplitSlide(proposalSection, 'Dashboard de Propostas - Parte 2', [3, 4, 5]) },
        { element: createPresentationSplitSlide(osSection, 'Dashboard de OS - Parte 1', [1, 2, 3]) },
        { element: createPresentationSplitSlide(osSection, 'Dashboard de OS - Parte 2', [4, 5]) },
    ];

    return blocks
        .map(({ selector, element: explicitElement, title }) => {
            const element = explicitElement || document.querySelector(selector);
            if (element) element.dataset.presentationTitle = title;
            return element;
        })
        .filter((element) => {
            if (!element || element.closest('.dashboard-slide-overlay')) return false;
            if (element.dataset.presentationVirtual === 'true') return true;
            const rect = element.getBoundingClientRect();
            return rect.width > 0 && rect.height > 0;
        });
}

function clearPresentationHighlight() {
    if (!presentationOverlay) return;
    const card = presentationOverlay.querySelector('.dashboard-slide-card');
    if (card) card.innerHTML = '';
}

function createPresentationOverlay() {
    if (presentationOverlay) return presentationOverlay;

    const overlay = document.createElement('div');
    overlay.className = 'dashboard-slide-overlay';
    overlay.innerHTML = `
        <div class="dashboard-slide-header">
            <div class="dashboard-slide-title">
                <div class="dashboard-slide-eyebrow">Apresentacao do Dashboard</div>
                <h2 id="dashboardSlideTitle">Dashboard</h2>
            </div>
            <button class="dashboard-slide-close" type="button" aria-label="Fechar apresentacao">&times;</button>
        </div>
        <div class="dashboard-slide-stage">
            <div class="dashboard-slide-card"></div>
        </div>
        <div class="dashboard-slide-footer">
            <div class="dashboard-slide-progress"><span></span></div>
            <div class="dashboard-slide-counter">1/1</div>
        </div>
    `;
    overlay.querySelector('.dashboard-slide-close')?.addEventListener('click', stopPresentation);
    document.body.appendChild(overlay);
    presentationOverlay = overlay;
    return overlay;
}

function cloneSlideElement(source) {
    const clone = source.cloneNode(true);
    clone.removeAttribute('id');
    clone.classList.add('dashboard-slide-content');
    clone.querySelectorAll('canvas').forEach((canvas, index) => {
        const originalId = source.querySelectorAll('canvas')[index]?.id;
        canvas.dataset.sourceChartId = originalId || '';
        canvas.removeAttribute('id');
    });
    clone.querySelectorAll('[id]').forEach((element) => element.removeAttribute('id'));
    return clone;
}

function fitSlideContent() {
    if (!presentationOverlay) return;
    const card = presentationOverlay.querySelector('.dashboard-slide-card');
    const content = presentationOverlay.querySelector('.dashboard-slide-content');
    if (!card || !content) return;

    content.style.transform = 'scale(1)';
    content.style.width = '100%';

    const availableWidth = card.clientWidth;
    const availableHeight = card.clientHeight;
    const contentWidth = Math.max(content.scrollWidth, 1);
    const contentHeight = Math.max(content.scrollHeight, 1);
    const scale = Math.min(1.8, availableWidth / contentWidth, availableHeight / contentHeight);

    content.style.width = `${availableWidth / scale}px`;
    content.style.transform = `scale(${scale})`;
}

function showPresentationItem() {
    if (!presentationItems.length) {
        stopPresentation();
        return;
    }

    const overlay = createPresentationOverlay();
    const card = overlay.querySelector('.dashboard-slide-card');
    const title = overlay.querySelector('#dashboardSlideTitle');
    const progress = overlay.querySelector('.dashboard-slide-progress span');
    const counter = overlay.querySelector('.dashboard-slide-counter');
    const item = presentationItems[presentationIndex % presentationItems.length];
    const currentIndex = presentationIndex % presentationItems.length;
    const label = getPresentationLabel(item, currentIndex, presentationItems.length);

    if (title) title.textContent = label.replace(/^\d+\/\d+\s-\s/, '');
    if (counter) counter.textContent = `${currentIndex + 1}/${presentationItems.length}`;
    if (progress) progress.style.width = `${((currentIndex + 1) / presentationItems.length) * 100}%`;
    if (card) {
        card.innerHTML = '';
        const slideContent = cloneSlideElement(item);
        card.appendChild(slideContent);
        const slideCanvases = Array.from(slideContent.querySelectorAll('canvas'));
        if (slideCanvases.length && typeof Chart !== 'undefined') {
            slideCanvases.forEach((slideCanvas) => {
                const chartId = slideCanvas.dataset.sourceChartId;
                const sourceChart = chartId ? charts[chartId] : null;
                if (sourceChart?.config) {
                    new Chart(slideCanvas, {
                        type: sourceChart.config.type,
                        data: JSON.parse(JSON.stringify(sourceChart.config.data)),
                        options: {
                            ...JSON.parse(JSON.stringify(sourceChart.config.options || {})),
                            responsive: true,
                            maintainAspectRatio: true,
                            animation: false,
                        },
                    });
                }
            });
        }
        requestAnimationFrame(fitSlideContent);
    }

    presentationIndex = (presentationIndex + 1) % presentationItems.length;
}

function startPresentation() {
    presentationItems = collectPresentationItems();
    if (!presentationItems.length) return;

    document.body.classList.add('dashboard-presenting');
    createPresentationOverlay();
    presentationIndex = 0;
    setText(dashboardElements.btnPresentation, 'Parar apresentacao');
    dashboardElements.btnPresentation.classList.remove('btn-secondary');
    dashboardElements.btnPresentation.classList.add('btn-primary');
    showPresentationItem();
    presentationTimer = window.setInterval(showPresentationItem, 5500);
}

function stopPresentation() {
    if (presentationTimer) {
        window.clearInterval(presentationTimer);
        presentationTimer = null;
    }

    clearPresentationHighlight();
    presentationOverlay?.remove();
    presentationOverlay = null;
    document.body.classList.remove('dashboard-presenting');
    setText(dashboardElements.btnPresentation, 'Apresentar KPIs');
    dashboardElements.btnPresentation?.classList.remove('btn-primary');
    dashboardElements.btnPresentation?.classList.add('btn-secondary');
}

function togglePresentation() {
    if (presentationTimer) {
        stopPresentation();
    } else {
        startPresentation();
    }
}

function setupListeners() {
    dashboardElements.btnAplicar.addEventListener('click', aplicarFiltros);
    dashboardElements.btnPresentation?.addEventListener('click', togglePresentation);
    dashboardElements.reportMonth.addEventListener('change', aplicarFiltros);
    dashboardElements.reportQuarter.addEventListener('change', aplicarFiltros);
    dashboardElements.reportDateStart.addEventListener('change', aplicarFiltros);
    dashboardElements.reportDateEnd.addEventListener('change', aplicarFiltros);
    document.addEventListener('keydown', (event) => {
        if (event.key === 'Escape' && presentationTimer) stopPresentation();
    });
    window.addEventListener('resize', fitSlideContent);
    document.querySelectorAll('[data-kpi-proposals]').forEach((element) => {
        element.addEventListener('click', () => {
            window.location.href = buildProposalKpiUrl(element.dataset.kpiProposals);
        });
    });
}

async function inicializarDashboard() {
    adicionarEstilos();
    definirMesAtual();
    setupListeners();

    const online = await verificarAPI();
    if (!online) return;

    await aplicarFiltros();
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', inicializarDashboard);
} else {
    inicializarDashboard();
}
