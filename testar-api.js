import http from 'http';

async function testarAPIs() {
  const endpoints = [
    '/api/health',
    '/api/tecnicos',
    '/api/clientes',
    '/api/resumo'
  ];

  console.log('ðŸ§ª TESTANDO ENDPOINTS DA API\n');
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
      
      if (json.data && Array.isArray(json.data)) {
        console.log(`   Registros: ${json.data.length}`);
        if (json.data.length > 0) {
          console.log(`   Primeiro: ${JSON.stringify(json.data[0]).substring(0, 100)}...`);
        }
      } else if (json.data && typeof json.data === 'object') {
        console.log(`   Dados: ${JSON.stringify(json.data)}`);
      }
      
      console.log('');
      
    } catch (error) {
      console.log(`âŒ ${endpoint}`);
      console.log(`   Erro: ${error.message}\n`);
    }
  }

  console.log('â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•');
  console.log('\nâœ¨ Testes completos!\n');
  process.exit(0);
}

testarAPIs();
