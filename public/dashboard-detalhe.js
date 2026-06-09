const detailElements = {
    title: document.getElementById('detailTitle'),
    description: document.getElementById('detailDescription'),
    period: document.getElementById('detailPeriod'),
    total: document.getElementById('detailTotal'),
    amount: document.getElementById('detailAmount'),
    tableBody: document.getElementById('detailTableBody'),
};

function getDetailParams() {
    const params = new URLSearchParams(window.location.search);
    return {
        tipo: params.get('tipo') || '',
        mes: params.get('mes') || '',
        dataInicio: params.get('dataInicio') || '',
        dataFim: params.get('dataFim') || '',
    };
}

function buildDetailQuery(params) {
    const query = new URLSearchParams();

    Object.entries(params).forEach(([key, value]) => {
        if (value) {
            query.append(key, value);
        }
    });

    return query.toString();
}

function formatarMoeda(valor) {
    return new Intl.NumberFormat('pt-BR', {
        style: 'currency',
        currency: 'BRL',
    }).format(Number(valor) || 0);
}

function formatarData(valor) {
    if (!valor) {
        return '-';
    }

    const data = new Date(valor);

    if (Number.isNaN(data.getTime())) {
        return '-';
    }

    return data.toLocaleDateString('pt-BR');
}

function formatarPeriodo(params) {
    if (params.dataInicio || params.dataFim) {
        const inicio = params.dataInicio || '...';
        const fim = params.dataFim || '...';
        return `${inicio} ate ${fim}`;
    }

    if (params.mes) {
        const [ano, mes] = params.mes.split('-');
        return `${mes}/${ano}`;
    }

    return 'Periodo completo';
}

function renderEmptyState(message) {
    detailElements.tableBody.innerHTML = '';
    const row = document.createElement('tr');
    const cell = document.createElement('td');
    cell.colSpan = 7;
    cell.style.textAlign = 'center';
    cell.textContent = message;
    row.appendChild(cell);
    detailElements.tableBody.appendChild(row);
}

function renderRows(rows) {
    detailElements.tableBody.innerHTML = '';

    if (!rows.length) {
        renderEmptyState('Nenhuma OS encontrada para este indicador.');
        return;
    }

    rows.forEach((item) => {
        const row = document.createElement('tr');
        const values = [
            item.numero_os || item.id || '-',
            formatarData(item.data_abertura),
            item.status_label || '-',
            item.cliente_nome || '-',
            item.tecnico_nome || '-',
            item.origem_valor || '-',
            formatarMoeda(item.valor_efetivo),
        ];

        values.forEach((value, index) => {
            const cell = document.createElement('td');
            cell.textContent = value;

            if (index === values.length - 1) {
                cell.style.fontWeight = '700';
            }

            row.appendChild(cell);
        });

        detailElements.tableBody.appendChild(row);
    });
}

function adicionarEstilosDetalhe() {
    if (document.getElementById('detail-inline-styles')) {
        return;
    }

    const style = document.createElement('style');
    style.id = 'detail-inline-styles';
    style.textContent = `
        .detail-hero,
        .detail-table-section {
            background: #fff;
            border-radius: 18px;
            box-shadow: 0 16px 40px rgba(15, 36, 55, 0.08);
        }

        .detail-hero {
            padding: 32px;
            margin-bottom: 24px;
            display: grid;
            grid-template-columns: minmax(0, 1.6fr) minmax(280px, 1fr);
            gap: 24px;
            background:
                radial-gradient(circle at top right, rgba(47, 185, 93, 0.12), transparent 30%),
                linear-gradient(180deg, #ffffff 0%, #f7fafc 100%);
        }

        .detail-kicker {
            display: inline-flex;
            padding: 8px 14px;
            border-radius: 999px;
            background: rgba(45, 90, 123, 0.12);
            color: #1a3a52;
            font-size: 12px;
            font-weight: 700;
            text-transform: uppercase;
            letter-spacing: 0.08em;
            margin-bottom: 16px;
        }

        .detail-description {
            color: #607282;
            margin-top: 10px;
            max-width: 760px;
        }

        .detail-summary {
            display: grid;
            gap: 14px;
        }

        .detail-stat-card {
            border-radius: 16px;
            padding: 20px;
            background: linear-gradient(180deg, #fbfdff 0%, #eef4f8 100%);
            border: 1px solid #dde7ee;
        }

        .detail-stat-label {
            display: block;
            font-size: 12px;
            text-transform: uppercase;
            letter-spacing: 0.08em;
            color: #607282;
            margin-bottom: 8px;
        }

        .detail-stat-card strong {
            font-size: 28px;
            color: #17384d;
        }

        .detail-table-section {
            padding: 28px;
        }

        .detail-table-header {
            margin-bottom: 16px;
        }

        @media (max-width: 1024px) {
            .detail-hero {
                grid-template-columns: 1fr;
            }
        }
    `;

    document.head.appendChild(style);
}

async function carregarDetalhe() {
    const params = getDetailParams();
    detailElements.period.textContent = formatarPeriodo(params);

    if (!params.tipo) {
        detailElements.title.textContent = 'Detalhe indisponivel';
        detailElements.description.textContent = 'Nenhum indicador foi informado.';
        renderEmptyState('Escolha um indicador a partir do dashboard.');
        return;
    }

    const response = await fetch(`/api/dashboard/detalhes?${buildDetailQuery(params)}`);
    const result = await response.json();

    if (!response.ok || !result.success) {
        throw new Error(result.message || `HTTP ${response.status}`);
    }

    const rows = Array.isArray(result.data) ? result.data : [];
    const meta = result.meta || {};
    const totalValor = rows.reduce((sum, item) => sum + (Number(item.valor_efetivo) || 0), 0);

    detailElements.title.textContent = meta.title || 'Detalhe do relatorio';
    detailElements.description.textContent = meta.description || 'Ordens relacionadas ao indicador selecionado.';
    detailElements.total.textContent = String(meta.total || rows.length || 0);
    detailElements.amount.textContent = formatarMoeda(totalValor);

    renderRows(rows);
}

async function inicializarDetalhe() {
    adicionarEstilosDetalhe();

    try {
        await carregarDetalhe();
    } catch (error) {
        console.error('Erro ao carregar detalhe do relatorio:', error);
        detailElements.title.textContent = 'Falha ao carregar detalhe';
        detailElements.description.textContent = 'Nao foi possivel buscar os dados do relatorio agora.';
        renderEmptyState('Erro ao consultar os detalhes. Tente novamente em instantes.');
    }
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', inicializarDetalhe);
} else {
    inicializarDetalhe();
}
