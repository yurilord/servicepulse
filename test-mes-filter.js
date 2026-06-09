import http from 'http';

async function testPeriodo(url) {
    return new Promise((resolve) => {
        http.get(url, (res) => {
            let data = '';
            res.on('data', chunk => { data += chunk; });
            res.on('end', () => {
                const json = JSON.parse(data);
                const count = json.data ? json.data.length : 0;
                const first = json.data?.[0]?.periodo_label || 'N/A';
                const last = json.data?.[json.data.length-1]?.periodo_label || 'N/A';
                console.log(`${url.padEnd(55)} â†’ ${count} perÃ­odos (${first} atÃ© ${last})`);
                resolve();
            });
        });
    });
}

console.log('\nðŸ“Š TESTE: Impacto do filtro de mÃªs nos dados de perÃ­odo\n');
await testPeriodo('http://localhost:3000/api/dashboard/os/periodo?mes=2026-04');
await testPeriodo('http://localhost:3000/api/dashboard/os/periodo?mes=2023-02');
await testPeriodo('http://localhost:3000/api/dashboard/os/periodo?mes=2022-06');
await testPeriodo('http://localhost:3000/api/dashboard/os/periodo'); // Sem filtro
console.log();
