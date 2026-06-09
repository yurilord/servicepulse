import { readFile } from 'node:fs/promises';

const content = await readFile(new URL('./public/proposta-documento.html', import.meta.url), 'utf8');

const forbidden = [
  "document.getElementById('tabelaProdutos').innerHTML",
  "document.getElementById('tabelaServicos').innerHTML",
];

for (const snippet of forbidden) {
  if (content.includes(snippet)) {
    console.error(`Falha: encontrado trecho proibido em public/proposta-documento.html: ${snippet}`);
    process.exit(1);
  }
}

const required = ['${produtosHtml}', '${servicosHtml}'];

for (const snippet of required) {
  if (!content.includes(snippet)) {
    console.error(`Falha: nao encontrado trecho esperado em public/proposta-documento.html: ${snippet}`);
    process.exit(1);
  }
}

console.log('OK: proposta-documento.html passou no smoke test.');

