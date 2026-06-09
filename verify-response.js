import http from 'http';

async function testResponseFormat(endpoint) {
  return new Promise((resolve) => {
    http.get(`http://localhost:3000${endpoint}`, (res) => {
      let data = '';
      
      res.on('data', chunk => {
        data += chunk;
      });
      
      res.on('end', () => {
        try {
          const json = JSON.parse(data);
          console.log(`\n${endpoint}:`);
          console.log(JSON.stringify(json, null, 2));
          resolve();
        } catch (e) {
          console.error(`Erro ao parsear ${endpoint}:`, e);
          resolve();
        }
      });
    });
  });
}

async function main() {
  console.log('\nâ•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•');
  console.log('VERIFICANDO FORMATO DAS RESPOSTAS DOS ENDPOINTS');
  console.log('â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•');
  
  await testResponseFormat('/api/dashboard/os/periodo');
  await testResponseFormat('/api/dashboard/propostas/periodo');
  await testResponseFormat('/api/dashboard/os/status');
}

main();
