import http from 'http';

const endpoints = [
  '/api/dashboard/resumo-executivo',
  '/api/dashboard/propostas/status',
  '/api/dashboard/propostas/clientes',
  '/api/dashboard/propostas/tecnicos',
  '/api/dashboard/propostas/periodo',
  '/api/dashboard/os/status',
  '/api/dashboard/os/tecnicos',
  '/api/dashboard/os/clientes',
  '/api/dashboard/os/periodo',
];

async function testEndpoints() {
    for (const endpoint of endpoints) {
        await new Promise((resolve) => {
            http.get(`http://localhost:3000${endpoint}`, (res) => {
                let data = '';
                res.on('data', chunk => { data += chunk; });
                res.on('end', () => {
                    try {
                        const json = JSON.parse(data);
                        const status = json.success ? 'âœ…' : 'âŒ';
                        const count = Array.isArray(json.data) ? json.data.length : 'obj';
                        console.log(`${status} ${endpoint.padEnd(45)} success=${json.success} ${count} items`);
                    } catch (e) {
                        console.log(`âŒ ${endpoint} - Parse error`);
                    }
                    resolve();
                });
            }).on('error', () => {
                console.log(`âŒ ${endpoint} - Connection error`);
                resolve();
            });
        });
    }
}

testEndpoints();
