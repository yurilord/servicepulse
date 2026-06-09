# ServicePulse

Dashboard operacional para acompanhamento de ordens de servico, propostas e indicadores de atendimento.

> Projeto preparado para portfolio. Todos os dados de exemplo sao ficticios.

## Destaques

- Dashboard responsivo com KPIs de ordens de servico.
- Filtros por tecnico, cliente, status e periodo.
- Tabela dinamica com paginacao no backend.
- Telas de propostas, quadro operacional e documentos.
- API REST com Node.js, Express e MariaDB/MySQL.
- SQL inicial com tabelas e registros demonstrativos.

## Stack

- Node.js
- Express
- MariaDB/MySQL
- mysql2/promise
- HTML
- CSS
- JavaScript

## Rodar localmente

```bash
npm install
cp .env.example .env
npm start
```

No Windows PowerShell:

```powershell
Copy-Item .env.example .env
```

Acesse:

```txt
http://localhost:3000
```

## Banco de dados demo

Execute `database.sql` em um MariaDB/MySQL local para criar tabelas e dados ficticios.

```sql
CREATE DATABASE servicepulse;
```

Depois ajuste o `.env` local.

```env
DB_HOST=localhost
DB_PORT=3306
DB_USER=root
DB_PASSWORD=sua_senha_local
DB_NAME=servicepulse
```

## Seguranca e privacidade

- O repositorio nao inclui `.env`, logs, `node_modules`, `dist`, instaladores ou scripts de investigacao com credenciais.
- A senha real encontrada nos arquivos originais nao foi copiada para esta versao.
- Clientes, tecnicos, empresas, telefones, e-mails e CNPJs sao ficticios.
- Arquivos de diagnostico ligados a banco real foram removidos.

## Possiveis evolucoes

- Adicionar autenticacao por usuario.
- Exportar relatorios para PDF/Excel.
- Criar graficos historicos de SLA.
- Separar frontend em React ou Vue para evolucao do produto.
