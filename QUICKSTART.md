# GUIA RÃPIDO - ServicePulse

## âš¡ InÃ­cio RÃ¡pido (5 Minutos)

### 1. Preparar o Banco de Dados

Conecte ao MariaDB e execute:

```sql
-- Criar banco
CREATE DATABASE IF NOT EXISTS servicepulse DEFAULT CHARSET utf8mb4 COLLATE utf8mb4_unicode_ci;

USE servicepulse;

-- Tabela de tÃ©cnicos
CREATE TABLE IF NOT EXISTS tecnicos (
  id INT AUTO_INCREMENT PRIMARY KEY,
  nome VARCHAR(100) NOT NULL
);

-- Tabela de clientes
CREATE TABLE IF NOT EXISTS clientes (
  id INT AUTO_INCREMENT PRIMARY KEY,
  nome_fantasia VARCHAR(100) NOT NULL
);

-- Tabela de ordens
CREATE TABLE IF NOT EXISTS ordens_servico (
  id INT AUTO_INCREMENT PRIMARY KEY,
  numero_os VARCHAR(50) NOT NULL UNIQUE,
  descricao TEXT,
  status ENUM('aberta', 'em_andamento', 'concluida', 'cancelada') DEFAULT 'aberta',
  data_abertura DATE NOT NULL,
  data_agendada DATE,
  tecnico_id INT,
  cliente_id INT,
  FOREIGN KEY (tecnico_id) REFERENCES tecnicos(id) ON DELETE SET NULL,
  FOREIGN KEY (cliente_id) REFERENCES clientes(id) ON DELETE SET NULL,
  INDEX idx_status (status),
  INDEX idx_tecnico (tecnico_id),
  INDEX idx_cliente (cliente_id),
  INDEX idx_data_abertura (data_abertura)
);

-- Dados de exemplo
INSERT INTO tecnicos (nome) VALUES ('JoÃ£o Silva'), ('Maria Santos'), ('Pedro Oliveira');
INSERT INTO clientes (nome_fantasia) VALUES ('Empresa A'), ('Empresa B'), ('Empresa C');
INSERT INTO ordens_servico 
  (numero_os, descricao, status, data_abertura, data_agendada, tecnico_id, cliente_id) 
VALUES 
  ('OS-001', 'InstalaÃ§Ã£o', 'aberta', '2024-01-15', '2024-01-20', 1, 1),
  ('OS-002', 'ManutenÃ§Ã£o', 'em_andamento', '2024-01-16', '2024-01-22', 2, 2),
  ('OS-003', 'Reparo', 'concluida', '2024-01-10', '2024-01-17', 3, 3);
```

### 2. Configurar o Projeto

```bash
# Entrar na pasta
cd servicepulse

# Instalar dependÃªncias
npm install

# Criar arquivo .env
cp .env.example .env

# Editar .env com suas credenciais
# DB_HOST=localhost
# DB_USER=root
# DB_PASSWORD=sua_senha
# DB_NAME=servicepulse
```

### 3. Iniciar o Servidor

```bash
npm start
```

### 4. Acessar o Dashboard

Abra: **http://localhost:3000**

---

## ðŸ”— URLs Ãšteis

| O quÃª | URL |
|-------|-----|
| Dashboard | http://localhost:3000 |
| API Health | http://localhost:3000/api/health |
| TÃ©cnicos | http://localhost:3000/api/tecnicos |
| Clientes | http://localhost:3000/api/clientes |
| Resumo | http://localhost:3000/api/resumo |
| Ordens | http://localhost:3000/api/os |

---

## ðŸ“ Estrutura de Arquivos

```
servicepulse/
â”œâ”€â”€ server.js          <- Servidor Node.js
â”œâ”€â”€ package.json       <- DependÃªncias NPM
â”œâ”€â”€ .env.example       <- Exemplo de variÃ¡veis
â”œâ”€â”€ .env               <- SUAS credenciais (nÃ£o commit)
â”œâ”€â”€ README.md          <- DocumentaÃ§Ã£o completa
â”œâ”€â”€ QUICKSTART.md      <- Este arquivo
â””â”€â”€ public/
    â”œâ”€â”€ index.html     <- Interface
    â”œâ”€â”€ style.css      <- Estilos
    â””â”€â”€ app.js         <- JavaScript
```

---

## ðŸ†˜ Problemas Comuns

| Problema | SoluÃ§Ã£o |
|----------|---------|
| "Cannot find module 'express'" | Execute `npm install` |
| "connect ECONNREFUSED 127.0.0.1:3306" | Verifique se MariaDB estÃ¡ rodando |
| "Unknown database 'servicepulse'" | Execute os comandos SQL acima |
| "API Offline" no dashboard | Verifique se o servidor estÃ¡ rodando |

---

## ðŸŽ¯ Principais Funcionalidades

âœ… Visualizar todas as ordens  
âœ… Filtrar por tÃ©cnico  
âœ… Filtrar por cliente  
âœ… Filtrar por status  
âœ… Filtrar por perÃ­odo  
âœ… Ver resumo de indicadores  
âœ… Tabela responsiva  
âœ… PaginaÃ§Ã£o  

---

## ðŸ“š PrÃ³ximos Passos

1. Leia o `README.md` para documentaÃ§Ã£o completa
2. Customize as cores em `public/style.css`
3. Adapte os nomes de tabelas no `server.js`
4. Adicione novos filtros conforme necessÃ¡rio

---

**VersÃ£o: 1.0.0 | ServicePulse**
