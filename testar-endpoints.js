import http from 'http';

async function testarEndpoints() {
  const endpoints = [
    '/api/health',
    '/api/dashboard/status',
    '/api/dashboard/tecnicos',
    '/api/dashboard/clientes',
    '/api/dashboard/periodo',
    '/api/dashboard/produtividade',
    '/api/dashboard/resumo-executivo'
  ];

  console.log('\nðŸ§ª TESTANDO NOVOS ENDPOINTS\n');
  console.log('â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•\n');

  for (const endpoint of endpoints) {
    try {
      const url = `http://localhost:3000${endpoint}`;
      
      const response = await new Promise((resolve, reject) => {
        http.get(url, (res) => {
          let data = '';
          res.on('data', chunk => { data += chunk; });
          res.on('end', () => resolve({ status: res.statusCode, data }));
        }).on('error', reject);
      });

      const json = JSON.parse(response.data);
      
      console.log(`âœ… ${endpoint}`);
      console.log(`   Status: ${response.status}`);
      
      if (json.data) {
        if (Array.isArray(json.data)) {
          console.log(`   Registros: ${json.data.length}`);
        } else {
          console.log(`   Objeto com dados: ${Object.keys(json.data).length} propriedades`);
        }
      }
      console.log('');
      
    } catch (error) {
      console.log(`âŒ ${endpoint}`);
      console.log(`   Erro: ${error.message}\n`);
    }
  }

  console.log('â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•\n');
  console.log('âœ¨ Testes de endpoints completados!\n');
  process.exit(0);
}

// Aguardar um pouco para servidor inicializar
setTimeout(testarEndpoints, 1000);
