import http from 'http';

const endpoints = [
  '/api/dashboard/status',
  '/api/dashboard/tecnicos',
  '/api/dashboard/clientes',
  '/api/dashboard/periodo',
  '/api/dashboard/produtividade',
  '/api/dashboard/resumo-executivo'
];

async function testEndpoint(path) {
  return new Promise((resolve) => {
    http.get(`http://localhost:3000${path}`, (res) => {
      let data = '';
      
      res.on('data', chunk => {
        data += chunk;
      });
      
      res.on('end', () => {
        try {
          const json = JSON.parse(data);
          const count = Array.isArray(json.data) ? json.data.length : 'object';
          resolve({
            path,
            status: res.statusCode,
            count,
            success: json.success
          });
        } catch (e) {
          resolve({
            path,
            status: res.statusCode,
            error: 'JSON parse error',
            success: false
          });
        }
      });
    }).on('error', (err) => {
      resolve({
        path,
        error: err.message,
        success: false
      });
    });
  });
}

async function main() {
  console.log('\nðŸ§ª TESTANDO ENDPOINTS DASHBOARD\n');
  
  for (const ep of endpoints) {
    const result = await testEndpoint(ep);
    const status = result.success ? 'âœ…' : 'âŒ';
    const info = result.count ? `(${result.count} registros)` : result.error || '';
    console.log(`${status} ${result.path} - ${result.status || 'ERROR'} ${info}`);
  }
  
  console.log('\nâœ¨ Testes completos!\n');
}

main();
