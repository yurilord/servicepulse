// Simulando o ambiente do navegador
console.log('â•”â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•—');
console.log('â•‘            TESTE SIMULADO - CARREGAMENTO DASHBOARD             â•‘');
console.log('â•šâ•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•\n');

import http from 'http';

const DASHBOARD_API = '/api/dashboard';

const dashboardState = {
    filtros: { mes: '', dataInicio: '', dataFim: '' },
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

function buildQuery(params = {}) {
    const query = new URLSearchParams();
    Object.entries(params).forEach(([key, value]) => {
        if (value !== '' && value !== null && value !== undefined) {
            query.append(key, value);
        }
    });
    return query.toString() ? `?${query.toString()}` : '';
}

// Simula fetch para Node.js
function requestJSON(url) {
    return new Promise((resolve, reject) => {
        http.get(`http://localhost:3000${url}`, (res) => {
            let data = '';
            res.on('data', chunk => { data += chunk; });
            res.on('end', () => {
                try {
                    const json = JSON.parse(data);
                    const isOk = res.statusCode >= 200 && res.statusCode < 300;
                    if (!isOk || !json.success) {
                        reject(new Error(json.message || `HTTP ${res.statusCode}`));
                    } else {
                        resolve(json);
                    }
                } catch (e) {
                    reject(e);
                }
            });
        }).on('error', reject);
    });
}

async function carregarDashboard() {
    console.log('Iniciando carregamento do dashboard...\n');
    dashboardState.filtros = { mes: '', dataInicio: '', dataFim: '' };

    const filtros = buildQuery(dashboardState.filtros);
    console.log(`Filtros: ${filtros || 'nenhum'}\n`);

    try {
        const endpoints = [
            [`${DASHBOARD_API}/resumo-executivo${filtros}`, 'Resumo Executivo'],
            [`${DASHBOARD_API}/propostas/status${filtros}`, 'Propostas Status'],
            [`${DASHBOARD_API}/propostas/clientes${filtros}`, 'Propostas Clientes'],
            [`${DASHBOARD_API}/propostas/tecnicos${filtros}`, 'Propostas TÃ©cnicos'],
            [`${DASHBOARD_API}/propostas/periodo${filtros}`, 'Propostas PerÃ­odo'],
            [`${DASHBOARD_API}/os/status${filtros}`, 'OS Status'],
            [`${DASHBOARD_API}/os/tecnicos${filtros}`, 'OS TÃ©cnicos'],
            [`${DASHBOARD_API}/os/clientes${filtros}`, 'OS Clientes'],
            [`${DASHBOARD_API}/os/periodo${filtros}`, 'OS PerÃ­odo'],
        ];

        console.log('ðŸ“¡ Carregando endpoints...');
        const results = await Promise.all(endpoints.map(([url]) => requestJSON(url)));

        console.log('âœ… Todos os endpoints carregados com sucesso!\n');

        // Atribuindo dados
        const [resumo, proposalStatus, proposalClients, proposalTechs, proposalPeriod, osStatus, osTechs, osClients, osPeriod] = results;

        dashboardState.resumo = resumo.data || {};
        dashboardState.proposalStatus = proposalStatus.data || [];
        dashboardState.proposalClients = proposalClients.data || [];
        dashboardState.proposalTechs = proposalTechs.data || [];
        dashboardState.proposalPeriod = proposalPeriod.data || [];
        dashboardState.osStatus = osStatus.data || [];
        dashboardState.osTechs = osTechs.data || [];
        dashboardState.osClients = osClients.data || [];
        dashboardState.osPeriod = osPeriod.data || [];

        console.log('ðŸ“Š Dados carregados no estado:');
        console.log(`   - Resumo: ${JSON.stringify(dashboardState.resumo).substring(0, 50)}...`);
        console.log(`   - Propostas Status: ${dashboardState.proposalStatus.length} regs`);
        console.log(`   - OS Status: ${dashboardState.osStatus.length} regs`);
        console.log(`   - OS PerÃ­odo: ${dashboardState.osPeriod.length} regs`);
        console.log('\nâœ… TESTE PASSOU - Dashboard carregaria corretamente\n');

        // Verificar dados do chartOsPeriod
        console.log('ðŸ“ˆ Dados para o grÃ¡fico de PerÃ­odo (chartOsPeriod):');
        if (dashboardState.osPeriod.length > 0) {
            console.log(`   - Primeiro perÃ­odo: ${dashboardState.osPeriod[0].periodo_label}`);
            console.log(`   - Ãšltimo perÃ­odo: ${dashboardState.osPeriod[dashboardState.osPeriod.length - 1].periodo_label}`);
            console.log(`   - Total de perÃ­odos: ${dashboardState.osPeriod.length}`);
            console.log('\nðŸ“Š Amostra de dados que seriam enviados para o grÃ¡fico:');
            console.log(JSON.stringify(dashboardState.osPeriod.slice(0, 3), null, 2));
        } else {
            console.log('   âŒ VAZIO - Nenhum dado de perÃ­odo!');
        }

    } catch (error) {
        console.error('\nâŒ ERRO ao carregar dashboard:', error.message);
        console.error('\nâš ï¸  O dashboard nÃ£o conseguiria renderizar os grÃ¡ficos!');
    }
}

carregarDashboard();
