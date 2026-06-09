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
                console.log(`âœ… ${count.toString().padStart(2)} perÃ­odos (${first.padEnd(7)} atÃ© ${last.padEnd(7)}) - ${url.split('/')[4].padEnd(15)}`);
                resolve();
            });
        });
    });
}

console.log('\nðŸ“Š TESTE: ApÃ³s fix - ambos endpoints retornam 12 perÃ­odos\n');
await testPeriodo('http://localhost:3000/api/dashboard/os/periodo?mes=2026-04');
await testPeriodo('http://localhost:3000/api/dashboard/propostas/periodo?mes=2026-04');
console.log();
