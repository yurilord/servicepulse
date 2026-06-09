# âœ… CHECKLIST DE INSTALAÃ‡ÃƒO - ServicePulse

Use este checklist para garantir que tudo estÃ¡ configurado corretamente.

---

## ðŸ“‹ PRÃ‰-REQUISITOS

- [ ] Node.js instalado (versÃ£o 14+)
  - Verificar: `node --version`
  - Download: https://nodejs.org/

- [ ] npm instalado
  - Verificar: `npm --version`
  - Vem com Node.js

- [ ] MariaDB ou MySQL instalado (versÃ£o 5.7+)
  - Verificar: `mysql --version`
  - Download: https://mariadb.org/

- [ ] Git instalado (opcional, mas recomendado)
  - Verificar: `git --version`

---

## ðŸ—‚ï¸ ESTRUTURA DO PROJETO

Verifique se vocÃª tem todos os arquivos:

### Raiz do Projeto
- [ ] `server.js` - Servidor Node.js
- [ ] `package.json` - DependÃªncias do projeto
- [ ] `.env.example` - Exemplo de variÃ¡veis de ambiente
- [ ] `.env` - Suas credenciais (cÃ³pie de .env.example)
- [ ] `.gitignore` - Arquivo de controle do Git
- [ ] `README.md` - DocumentaÃ§Ã£o principal
- [ ] `QUICKSTART.md` - Guia rÃ¡pido
- [ ] `DESENVOLVIMENTO.md` - Guia de desenvolvimento
- [ ] `API-REFERENCE.md` - ReferÃªncia de endpoints
- [ ] `INSTALACAO-CHECKLIST.md` - Este arquivo
- [ ] `database.sql` - Script SQL para criar banco

### Pasta public/
- [ ] `index.html` - PÃ¡gina principal
- [ ] `style.css` - Estilos CSS
- [ ] `app.js` - JavaScript do frontend

---

## ðŸ“¦ INSTALAÃ‡ÃƒO DE DEPENDÃŠNCIAS

```bash
# Entrar na pasta do projeto
cd servicepulse

# Instalar dependÃªncias
npm install
```

Verifique se a pasta `node_modules` foi criada:
- [ ] Pasta `node_modules/` existe
- [ ] Arquivo `package-lock.json` foi criado

---

## ðŸ—„ï¸ CONFIGURAÃ‡ÃƒO DO BANCO DE DADOS

### OpÃ§Ã£o 1: Usando Script SQL (Recomendado)

```bash
# Conectar ao MariaDB e executar o script
mysql -u root -p < database.sql
```

Ou abra o arquivo em um cliente MySQL (Workbench, etc).

- [ ] Banco de dados `servicepulse` criado
- [ ] Tabela `tecnicos` criada
- [ ] Tabela `clientes` criada
- [ ] Tabela `ordens_servico` criada
- [ ] Dados de exemplo inseridos (8+ registros)

### OpÃ§Ã£o 2: Comandos Manuais

Copie e execute cada seÃ§Ã£o do `database.sql` no seu cliente MySQL.

- [ ] Banco de dados criado
- [ ] Todas as tabelas criadas
- [ ] Dados de exemplo inseridos

---

## âš™ï¸ CONFIGURAÃ‡ÃƒO DO AMBIENTE

### 1. Copiar arquivo .env.example para .env

```bash
cp .env.example .env
```

- [ ] Arquivo `.env` criado

### 2. Editar arquivo .env

Abra `.env` em um editor de texto e configure:

```env
PORT=3000
DB_HOST=localhost          # Seu host do MariaDB
DB_PORT=3306              # Porta padrÃ£o
DB_USER=root              # Seu usuÃ¡rio MySQL
DB_PASSWORD=sua_senha     # Sua senha
DB_NAME=servicepulse      # Nome do banco criado
NODE_ENV=development
```

- [ ] `PORT` configurada (padrÃ£o 3000)
- [ ] `DB_HOST` configurado
- [ ] `DB_PORT` configurado
- [ ] `DB_USER` configurado
- [ ] `DB_PASSWORD` configurado
- [ ] `DB_NAME` configurado para `servicepulse`
- [ ] `NODE_ENV` configurado para `development` ou `production`

âš ï¸ **NUNCA commite o arquivo `.env` (ele estÃ¡ no .gitignore)**

---

## ðŸš€ INICIANDO O SERVIDOR

### 1. Iniciar o servidor

```bash
npm start
```

VocÃª deve ver:
```
â•”â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•—
â•‘   ServicePulse - Servidor Rodando     â•‘
â•šâ•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•

ðŸš€ Servidor disponÃ­vel em: http://localhost:3000
ðŸ“Š API Health: http://localhost:3000/api/health
```

- [ ] Servidor iniciou sem erros
- [ ] Mensagem "ConexÃ£o com banco de dados estabelecida" apareceu
- [ ] Nenhuma mensagem de erro no console

### 2. Testar a API

Abra em novo terminal:

```bash
# Health check
curl http://localhost:3000/api/health

# Listar tÃ©cnicos
curl http://localhost:3000/api/tecnicos
```

- [ ] Health check retorna `{"status":"ok"}`
- [ ] TÃ©cnicos retorna lista
- [ ] Sem erros de conexÃ£o

---

## ðŸŒ ACESSAR O DASHBOARD

### 1. Abrir o dashboard

Abra seu navegador e vÃ¡ para:
```
http://localhost:3000
```

- [ ] PÃ¡gina carrega sem erros 404
- [ ] Layout Ã© exibido corretamente
- [ ] CabeÃ§alho azul estÃ¡ visÃ­vel

### 2. Verificar carregamento de dados

Dentro do dashboard, vocÃª deve ver:

**Cards de Resumo:**
- [ ] Total de OS: nÃºmero maior que 0
- [ ] Abertas: nÃºmero
- [ ] Em Andamento: nÃºmero
- [ ] ConcluÃ­das: nÃºmero
- [ ] Canceladas: nÃºmero

**Selects de Filtro:**
- [ ] Select "TÃ©cnico" tem opÃ§Ãµes
- [ ] Select "Cliente" tem opÃ§Ãµes
- [ ] Select "Status" tem opÃ§Ãµes (Aberta, Em Andamento, etc)
- [ ] Inputs de data aparecem

**Tabela de Ordens:**
- [ ] Tabela mostra dados
- [ ] Tem pelo menos 3 colunas visÃ­veis
- [ ] Linhas com dados aparecem

**Status da API:**
- [ ] Dot verde ao lado de "API Online"

---

## ðŸ§ª TESTAR FUNCIONALIDADES

### Teste 1: Buscar com Filtro

- [ ] Selecionar um tÃ©cnico no select
- [ ] Clicar botÃ£o "Buscar"
- [ ] Tabela atualiza com apenas ordens desse tÃ©cnico

### Teste 2: Filtro por Status

- [ ] Selecionar "Aberta" no status
- [ ] Clicar "Buscar"
- [ ] Tabela mostra apenas ordens abertas

### Teste 3: Filtro por PerÃ­odo

- [ ] Colocar data inicial
- [ ] Colocar data final
- [ ] Clicar "Buscar"
- [ ] Tabela filtra por perÃ­odo

### Teste 4: Limpar Filtros

- [ ] Preencher alguns filtros
- [ ] Clicar botÃ£o "Limpar Filtros"
- [ ] Todos os campos limpam
- [ ] Tabela volta a mostrar todas as ordens

### Teste 5: Responsividade

- [ ] Abrir em navegador de desktop - layout OK
- [ ] Abrir em mobile (devtools F12) - layout se adapta
- [ ] Cards em uma coluna em mobile

---

## ðŸ”§ RESOLUÃ‡ÃƒO DE PROBLEMAS

### Erro: "Cannot find module 'express'"

```bash
# SoluÃ§Ã£o:
npm install
```

- [ ] DependÃªncias instaladas com sucesso

### Erro: "connect ECONNREFUSED 127.0.0.1:3306"

- [ ] MariaDB estÃ¡ rodando
- [ ] Credenciais em `.env` estÃ£o corretas
- [ ] Host e porta estÃ£o corretos

Teste a conexÃ£o:
```bash
mysql -h localhost -u root -p
```

- [ ] Conseguiu conectar ao MariaDB

### Dashboard mostra "API Offline"

- [ ] Servidor estÃ¡ rodando (`npm start`)
- [ ] Na porta correta (3000 por padrÃ£o)
- [ ] Abra http://localhost:3000/api/health diretamente
- [ ] Verifique o console do servidor (terminal)

### Tabela vazia "Nenhuma ordem encontrada"

- [ ] Verifique se dados foram inseridos (`database.sql`)
- [ ] Execute manualmente: `SELECT COUNT(*) FROM ordens_servico;`
- [ ] Deve retornar 8 ou mais registros

---

## ðŸ“ž AFTER SETUP - PRÃ“XIMOS PASSOS

ApÃ³s instalaÃ§Ã£o bem-sucedida:

- [ ] Leia o `README.md` para entender a arquitetura
- [ ] Leia o `QUICKSTART.md` para referÃªncia rÃ¡pida
- [ ] Leia o `API-REFERENCE.md` para endpoints
- [ ] Leia o `DESENVOLVIMENTO.md` para customizar

---

## ðŸŽ¨ CUSTOMIZAÃ‡ÃƒO (OPCIONAL)

Se desejar customizar o projeto:

### Alterar Cores

- [ ] Editar variÃ¡veis CSS em `public/style.css`
- [ ] Alterar `--color-primary` e outras cores

### Alterar Nomes de Tabelas

- [ ] Editar `server.js` - procure por comentÃ¡rios "ADAPTAÃ‡ÃƒO DE NOMES"
- [ ] Mudar `'ordens_servico'`, `'tecnicos'`, `'clientes'`

### Adicionar Novo Filtro

- [ ] Seguir guia em `DESENVOLVIMENTO.md`
- [ ] Adicionar input em `index.html`
- [ ] Adicionar lÃ³gica em `app.js`
- [ ] Adicionar filtro no `server.js`

---

## ðŸ› VERIFICAÃ‡ÃƒO FINAL

Antes de usar em produÃ§Ã£o:

- [ ] Arquivo `.env` nÃ£o estÃ¡ versionado (em .gitignore)
- [ ] Senha do banco Ã© forte
- [ ] Backup do banco realizado
- [ ] Testou todos os filtros
- [ ] Testou em navegador diferente
- [ ] Console do navegador estÃ¡ sem erros (F12)
- [ ] Console do servidor nÃ£o tem erros
- [ ] PaginaÃ§Ã£o funciona corretamente

---

## ðŸ“Š HEALTH CHECK FINAL

Execute esta checklist de saÃºde:

```bash
# 1. Servidor rodando?
npm start
# âœ“ Vira OK se conectou ao banco

# 2. API respondendo?
curl http://localhost:3000/api/health
# âœ“ Deve retornar JSON com "status":"ok"

# 3. Dados existem?
curl http://localhost:3000/api/os
# âœ“ Deve retornar array com dados

# 4. Dashboard carrega?
# Abrir http://localhost:3000 no navegador
# âœ“ Deve carregar sem erros 404
```

- [ ] Todos os itens acima OK

---

## ðŸŽ‰ PARABÃ‰NS!

Se vocÃª conseguiu marcar todos os itens, o ServicePulse estÃ¡:

âœ… Instalado  
âœ… Configurado  
âœ… Funcionando  
âœ… Pronto para produÃ§Ã£o  

---

## ðŸ“ NOTAS

EspaÃ§o para suas anotaÃ§Ãµes:

```
_________________________________
_________________________________
_________________________________
_________________________________
_________________________________
```

---

**Data de ConclusÃ£o: ____________**

**VersÃ£o: 1.0.0 | ServicePulse**
