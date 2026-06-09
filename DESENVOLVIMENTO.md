# GUIA DE DESENVOLVIMENTO - ServicePulse

## ðŸ“– Estrutura do CÃ³digo

### Backend (server.js)

O arquivo `server.js` estÃ¡ organizado em seÃ§Ãµes claramente marcadas:

1. **ImportaÃ§Ãµes e ConfiguraÃ§Ã£o** (Linhas 1-17)
   - Carrega bibliotecas e configuraÃ§Ãµes

2. **Pool de ConexÃ£o** (Linhas 28-46)
   - FunÃ§Ã£o `initializePool()` para conexÃ£o com MariaDB

3. **Endpoints da API** (Linhas 55-366)
   - GET /api/health - Health check
   - GET /api/tecnicos - Lista tÃ©cnicos
   - GET /api/clientes - Lista clientes
   - GET /api/resumo - Indicadores
   - GET /api/os - Lista ordens com filtros

4. **Tratamento de Erros** (Linhas 369-390)
   - Middleware 404
   - Middleware de erro genÃ©rico

5. **InicializaÃ§Ã£o** (Linhas 396-414)
   - FunÃ§Ã£o `startServer()` para iniciar o servidor

### Frontend (public/app.js)

Estrutura do JavaScript:

1. **ConfiguraÃ§Ãµes** (Linhas 7-8)
   - URL base da API
   - Formato de datas

2. **Estado da AplicaÃ§Ã£o** (Linhas 13-32)
   - `appState` - Armazena dados e estado

3. **Elementos do DOM** (Linhas 37-65)
   - ReferÃªncias aos elementos HTML

4. **FunÃ§Ãµes UtilitÃ¡rios** (Linhas 70-115)
   - `formatarData()` - Formata datas
   - `formatarStatus()` - Formata status
   - `fetchAPI()` - RequisiÃ§Ãµes HTTP
   - Mensagens de erro

5. **Carregamento de Dados** (Linhas 120-170)
   - `carregarTecnicos()`
   - `carregarClientes()`
   - `carregarResumo()`
   - `carregarOrdensServico()`

6. **Preenchimento do DOM** (Linhas 175-231)
   - `preencherSelectTecnicos()`
   - `preencherSelectClientes()`
   - `atualizarIndicadores()`
   - `preencherTabela()`

7. **Gerenciamento de Filtros** (Linhas 236-266)
   - `atualizarFiltros()`
   - `limparFiltros()`
   - `buscar()`

8. **InicializaÃ§Ã£o** (Linhas 294-322)
   - `inicializar()` - Executa ao carregar

---

## ðŸ”„ Fluxo de Dados

```
â”Œâ”€ UsuÃ¡rio abre dashboard
â”‚
â”œâ”€ app.js: inicializar()
â”‚  â”œâ”€ Verifica saÃºde da API
â”‚  â”œâ”€ Carrega tÃ©cnicos (API)
â”‚  â”œâ”€ Carrega clientes (API)
â”‚  â”œâ”€ Carrega resumo (API)
â”‚  â””â”€ Carrega ordens (API)
â”‚
â”œâ”€ Preenchimento do DOM
â”‚  â”œâ”€ Popula selects
â”‚  â”œâ”€ Atualiza indicadores
â”‚  â””â”€ Monta tabela
â”‚
â””â”€ UsuÃ¡rio interage
   â”œâ”€ Clica "Buscar" â†’ buscar() â†’ carregarOrdensServico()
   â””â”€ Clica "Limpar" â†’ limparFiltros() â†’ carregarOrdensServico()
```

---

## ðŸ”§ Adicionando Novos Campos

### 1. Adicionar coluna no banco de dados

```sql
ALTER TABLE ordens_servico ADD COLUMN novo_campo VARCHAR(100);
```

### 2. Atualizar query no server.js

Encontre a query SELECT em `/api/os`:

```javascript
// Antes:
SELECT os.id, os.numero_os, ...

// Depois:
SELECT os.id, os.numero_os, ..., os.novo_campo, ...
```

### 3. Adicionar coluna na tabela (index.html)

```html
<th>Novo Campo</th>
```

### 4. Adicionar cÃ©lula na tabela (app.js)

Na funÃ§Ã£o `preencherTabela()`:

```javascript
<td>${ordem.novo_campo}</td>
```

---

## ðŸ” Adicionando Novo Filtro

### 1. Adicionar input no HTML (index.html)

```html
<div class="filter-group">
    <label for="filterNovoFiltro">Novo Filtro</label>
    <select id="filterNovoFiltro" class="filter-select">
        <option value="">Todos</option>
        <option value="valor1">Valor 1</option>
    </select>
</div>
```

### 2. Adicionar elemento ao objeto elements (app.js)

```javascript
const elements = {
    // ... elementos existentes ...
    filterNovoFiltro: document.getElementById('filterNovoFiltro'),
};
```

### 3. Adicionar ao estado de filtros (app.js)

```javascript
const appState = {
    // ... estado existente ...
    filtros: {
        // ... filtros existentes ...
        novoFiltro: '',
    },
};
```

### 4. Atualizar funÃ§Ã£o atualizarFiltros() (app.js)

```javascript
function atualizarFiltros() {
    // ... cÃ³digo existente ...
    appState.filtros.novoFiltro = elements.filterNovoFiltro.value;
}
```

### 5. Atualizar query no backend (server.js)

```javascript
if (novoFiltro && novoFiltro.trim() !== '') {
    whereConditions.push('os.novo_filtro = ?');
    params.push(novoFiltro);
}
```

---

## ðŸŽ¨ Customizar Cores

Edite as variÃ¡veis CSS em `public/style.css`:

```css
:root {
    --color-primary: #1a3a52;        /* Azul principal */
    --color-primary-dark: #0f2437;   /* Azul escuro */
    --color-primary-light: #2d5a7b;  /* Azul claro */
    
    --color-aberta: #ff9800;         /* Status: Aberta */
    --color-andamento: #2196f3;      /* Status: Em Andamento */
    --color-concluida: #4caf50;      /* Status: ConcluÃ­da */
    --color-cancelada: #f44336;      /* Status: Cancelada */
}
```

---

## ðŸ“Š Aumentando Limite de Registros

No endpoint `/api/os` (server.js), altere:

```javascript
const nLimite = Math.min(Math.max(1, parseInt(limite) || 10), 100);
```

Mude `100` para o limite mÃ¡ximo desejado:

```javascript
const nLimite = Math.min(Math.max(1, parseInt(limite) || 10), 500);
```

---

## ðŸ” ValidaÃ§Ãµes de SeguranÃ§a

### Backend

âœ… Validar tipos de dados:
```javascript
const nPagina = Math.max(1, parseInt(pagina) || 1);
```

âœ… Usar prepared statements:
```javascript
await connection.query('SELECT * FROM table WHERE id = ?', [id]);
```

âœ… Validar limites:
```javascript
const nLimite = Math.min(Math.max(1, parseInt(limite) || 10), 100);
```

### Frontend

âœ… Validar inputs:
```javascript
if (dataInicio && dataInicio.trim() !== '') {
    // Processa...
}
```

âœ… Escape de HTML (evitar XSS):
```javascript
// âœ“ Correto - textContent nÃ£o executa scripts
element.textContent = dados.valor;

// âœ— Evitar - innerHTML pode executar scripts
element.innerHTML = dados.valor;
```

---

## ðŸ§ª Testando a API

### Com cURL

```bash
# Health check
curl http://localhost:3000/api/health

# Listar tÃ©cnicos
curl http://localhost:3000/api/tecnicos

# Listar ordens com filtros
curl "http://localhost:3000/api/os?status=aberta&pagina=1&limite=10"
```

### Com Postman

1. Criar nova request GET
2. URL: `http://localhost:3000/api/health`
3. Enviar
4. Verificar resposta em JSON

---

## ðŸ› Debug e Logs

### Backend

Adicione logs para debug:

```javascript
console.log('Debug:', variavel);
console.error('Erro:', erro.message);
```

Execute com mais verbosidade:

```bash
DEBUG=* npm start
```

### Frontend

Abra o DevTools (F12):

1. Aba "Console" - vÃª logs e erros
2. Aba "Network" - vÃª requisiÃ§Ãµes HTTP
3. Aba "Application" - inspeciona estado

---

## ðŸ“ˆ Performance

### OtimizaÃ§Ãµes Recomendadas

1. **Ãndices no Banco**
   - JÃ¡ inclusos no `database.sql`

2. **PaginaÃ§Ã£o**
   - Implementada por padrÃ£o

3. **Caching no Frontend**
   - Implementado em `appState`

4. **Lazy Loading**
   - Ideal para tabelas muito grandes

---

## ðŸ“ Versionamento

### Estrutura das VersÃµes

```
v1.0.0 - VersÃ£o inicial com funcionalidades bÃ¡sicas
v1.1.0 - Adicionar novo filtro
v2.0.0 - Grande mudanÃ§a (rewrite de componente)
```

Atualize em:
- `package.json` - "version"
- `README.md` - Fim do arquivo
- Controle de versÃ£o (git tags)

---

## ðŸš€ Deploy

### PreparaÃ§Ã£o

1. Criar `.env.production` com credenciais de produÃ§Ã£o
2. Testar em staging
3. Verificar todas as queries

### Instalar dependÃªncias

```bash
npm install --production
```

### Subir para produÃ§Ã£o

```bash
NODE_ENV=production npm start
```

---

## ðŸ“š ReferÃªncias e Recursos

- [Express.js Docs](https://expressjs.com/)
- [MySQL2 Documentation](https://github.com/sidorares/node-mysql2)
- [MDN JavaScript](https://developer.mozilla.org/en-US/docs/Web/JavaScript)
- [CSS Variables](https://developer.mozilla.org/en-US/docs/Web/CSS/--*)

---

## ðŸ’¡ Boas PrÃ¡ticas

âœ… Sempre usar try/catch em funÃ§Ãµes async  
âœ… Validar inputs do usuÃ¡rio  
âœ… Usar nomes descritivos para variÃ¡veis  
âœ… Adicionar comentÃ¡rios em lÃ³gica complexa  
âœ… Testar em navegadores diferentes  
âœ… Manter cÃ³digo DRY (Don't Repeat Yourself)  
âœ… Usar async/await em vez de callbacks  

---

**Desenvolvido com â¤ï¸ para NexoLabs**
