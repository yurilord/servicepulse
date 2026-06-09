# REFERÃŠNCIA DE ENDPOINTS - ServicePulse API

## ðŸ“¡ Base URL

```
http://localhost:3000/api
```

---

## ðŸ¥ Health Check

### GET /health

Verifica se a API estÃ¡ operacional e se hÃ¡ conexÃ£o com o banco de dados.

**RequisiÃ§Ã£o:**
```bash
GET http://localhost:3000/api/health
```

**Resposta Sucesso (200):**
```json
{
  "status": "ok",
  "timestamp": "2024-01-21T10:30:00.000Z",
  "database": "connected"
}
```

**Resposta Erro (500):**
```json
{
  "status": "error",
  "message": "Falha na conexÃ£o com o banco de dados",
  "timestamp": "2024-01-21T10:30:00.000Z"
}
```

---

## ðŸ‘¨â€ðŸ’¼ TÃ©cnicos

### GET /tecnicos

Retorna lista de todos os tÃ©cnicos ordenados alfabeticamente por nome.

**RequisiÃ§Ã£o:**
```bash
GET http://localhost:3000/api/tecnicos
```

**ParÃ¢metros:**
- Nenhum

**Resposta Sucesso (200):**
```json
{
  "success": true,
  "data": [
    {"id": 4, "nome": "Ana Costa"},
    {"id": 5, "nome": "Carlos Mendes"},
    {"id": 1, "nome": "JoÃ£o Silva"},
    {"id": 3, "nome": "Pedro Oliveira"},
    {"id": 2, "nome": "Maria Santos"}
  ],
  "total": 5
}
```

**Resposta Erro (500):**
```json
{
  "success": false,
  "message": "Erro ao buscar tÃ©cnicos",
  "error": "Connection refused"
}
```

---

## ðŸ¢ Clientes

### GET /clientes

Retorna lista de todos os clientes ordenados alfabeticamente por nome.

**RequisiÃ§Ã£o:**
```bash
GET http://localhost:3000/api/clientes
```

**ParÃ¢metros:**
- Nenhum

**Resposta Sucesso (200):**
```json
{
  "success": true,
  "data": [
    {"id": 1, "nome": "Consultoria XYZ"},
    {"id": 2, "nome": "Empresa A"},
    {"id": 3, "nome": "Empresa B"},
    {"id": 4, "nome": "Restaurante do Centro"},
    {"id": 5, "nome": "Web Solutions"}
  ],
  "total": 5
}
```

**Resposta Erro (500):**
```json
{
  "success": false,
  "message": "Erro ao buscar clientes",
  "error": "Connection refused"
}
```

---

## ðŸ“Š Resumo de Indicadores

### GET /resumo

Retorna contadores de ordens de serviÃ§o por status.

**RequisiÃ§Ã£o:**
```bash
GET http://localhost:3000/api/resumo
```

**ParÃ¢metros:**
- Nenhum

**Resposta Sucesso (200):**
```json
{
  "success": true,
  "data": {
    "total_os": 10,
    "abertas": 3,
    "em_andamento": 2,
    "concluidas": 4,
    "canceladas": 1
  }
}
```

**Resposta Erro (500):**
```json
{
  "success": false,
  "message": "Erro ao buscar resumo",
  "error": "Database error"
}
```

---

## ðŸ“‹ Ordens de ServiÃ§o

### GET /os

Retorna lista de ordens de serviÃ§o com suporte a filtros e paginaÃ§Ã£o.

**RequisiÃ§Ã£o Base:**
```bash
GET http://localhost:3000/api/os
```

**ParÃ¢metros de Query (todos opcionais):**

| ParÃ¢metro | Tipo | DescriÃ§Ã£o | Exemplo |
|-----------|------|-----------|---------|
| `tecnico` | INT | ID do tÃ©cnico | `?tecnico=1` |
| `cliente` | INT | ID do cliente | `?cliente=2` |
| `status` | STRING | Status da OS | `?status=aberta` |
| `dataInicio` | DATE | Data inicial (YYYY-MM-DD) | `?dataInicio=2024-01-01` |
| `dataFim` | DATE | Data final (YYYY-MM-DD) | `?dataFim=2024-01-31` |
| `pagina` | INT | NÃºmero da pÃ¡gina (padrÃ£o: 1) | `?pagina=2` |
| `limite` | INT | Registros por pÃ¡gina (padrÃ£o: 10, mÃ¡x: 100) | `?limite=25` |

**Exemplos de RequisiÃ§Ã£o:**

1. Todas as ordens (primeira pÃ¡gina):
```bash
GET http://localhost:3000/api/os
```

2. Ordens de um tÃ©cnico especÃ­fico:
```bash
GET http://localhost:3000/api/os?tecnico=1
```

3. Ordens abertas de um cliente:
```bash
GET http://localhost:3000/api/os?cliente=2&status=aberta
```

4. Ordens em perÃ­odo especÃ­fico:
```bash
GET http://localhost:3000/api/os?dataInicio=2024-01-01&dataFim=2024-01-31
```

5. Busca complexa com paginaÃ§Ã£o:
```bash
GET http://localhost:3000/api/os?tecnico=1&cliente=2&status=em_andamento&dataInicio=2024-01-01&pagina=1&limite=20
```

**Resposta Sucesso (200):**
```json
{
  "success": true,
  "data": [
    {
      "id": 1,
      "numero_os": "OS-2024-001",
      "data_abertura": "2024-01-15",
      "data_agendada": "2024-01-20",
      "status": "aberta",
      "descricao": "InstalaÃ§Ã£o de rede estruturada",
      "tecnico_nome": "JoÃ£o Silva",
      "cliente_nome": "Empresa A"
    },
    {
      "id": 2,
      "numero_os": "OS-2024-002",
      "data_abertura": "2024-01-16",
      "data_agendada": "2024-01-22",
      "status": "em_andamento",
      "descricao": "ManutenÃ§Ã£o preventiva de servidores",
      "tecnico_nome": "Maria Santos",
      "cliente_nome": "Empresa B"
    }
  ],
  "paginacao": {
    "pagina": 1,
    "limite": 10,
    "total": 3,
    "totalPaginas": 1
  }
}
```

**Resposta Erro (500):**
```json
{
  "success": false,
  "message": "Erro ao buscar ordens de serviÃ§o",
  "error": "Invalid filter parameter"
}
```

---

## ðŸ“ˆ Valores de Status

Use estes valores exatos no filtro `status`:

| Valor | Significado |
|-------|-------------|
| `aberta` | Ordem aberta, aguardando execuÃ§Ã£o |
| `em_andamento` | Ordem em execuÃ§Ã£o |
| `concluida` | Ordem concluÃ­da |
| `cancelada` | Ordem cancelada |

---

## ðŸ”„ CombinaÃ§Ãµes de Filtros

### CombinaÃ§Ãµes Comuns

**1. Ordens abertas:**
```
GET /os?status=aberta
```

**2. Ordens de um tÃ©cnico:**
```
GET /os?tecnico=1
```

**3. Ordens de um cliente:**
```
GET /os?cliente=2
```

**4. Ordens de um perÃ­odo:**
```
GET /os?dataInicio=2024-01-01&dataFim=2024-01-31
```

**5. Ordens urgentes (abertas ou em andamento) de um tÃ©cnico:**
```
GET /os?tecnico=1 (sem status = todas)
GET /os?tecnico=1&status=aberta
GET /os?tecnico=1&status=em_andamento
```

**6. Ordens de um cliente em um perÃ­odo:**
```
GET /os?cliente=2&dataInicio=2024-01-01&dataFim=2024-01-31
```

**7. Page especÃ­fica com limite customizado:**
```
GET /os?pagina=2&limite=50
```

---

## ðŸ’¾ Formato de Datas

**Formato aceito:** `YYYY-MM-DD` (ISO 8601)

**Exemplos:**
- `2024-01-15` âœ“ Correto
- `2024-1-15` âœ— Incorreto
- `15/01/2024` âœ— Incorreto
- `15-01-2024` âœ— Incorreto

---

## ðŸ”¢ PaginaÃ§Ã£o

### Como Funciona

```
Total de 35 registros
Limite por pÃ¡gina: 10
Total de pÃ¡ginas: 4

PÃ¡gina 1: Registros 1-10
PÃ¡gina 2: Registros 11-20
PÃ¡gina 3: Registros 21-30
PÃ¡gina 4: Registros 31-35
```

### Exemplo de RequisiÃ§Ã£o

```bash
# PÃ¡gina 1 (padrÃ£o)
GET /os?pagina=1&limite=10

# PÃ¡gina 2
GET /os?pagina=2&limite=10

# PÃ¡gina 2 com limite customizado
GET /os?pagina=2&limite=25
```

### Resposta com PaginaÃ§Ã£o

```json
{
  "success": true,
  "data": [ /* dados */ ],
  "paginacao": {
    "pagina": 2,
    "limite": 10,
    "total": 35,
    "totalPaginas": 4
  }
}
```

---

## ðŸ§ª Testando com cURL

### Health Check
```bash
curl http://localhost:3000/api/health
```

### Listar TÃ©cnicos
```bash
curl http://localhost:3000/api/tecnicos
```

### Listar Clientes
```bash
curl http://localhost:3000/api/clientes
```

### Listar Resumo
```bash
curl http://localhost:3000/api/resumo
```

### Listar Ordens (todas)
```bash
curl http://localhost:3000/api/os
```

### Listar Ordens de um TÃ©cnico
```bash
curl "http://localhost:3000/api/os?tecnico=1"
```

### Listar Ordens com MÃºltiplos Filtros
```bash
curl "http://localhost:3000/api/os?status=aberta&dataInicio=2024-01-01&dataFim=2024-01-31&pagina=1&limite=20"
```

---

## ðŸ“Š CÃ³digos de Status HTTP

| CÃ³digo | Significado |
|--------|-------------|
| 200 | OK - RequisiÃ§Ã£o bem-sucedida |
| 400 | Bad Request - ParÃ¢metro invÃ¡lido |
| 404 | Not Found - Rota nÃ£o existe |
| 500 | Internal Server Error - Erro no servidor |

---

## âš™ï¸ ConfiguraÃ§Ã£o de Resposta

### Formato JSON

Todas as respostas estÃ£o no formato JSON com estrutura:

```json
{
  "success": true|false,
  "data": { /* dados da resposta */ },
  "message": "Mensagem de sucesso ou erro",
  "error": "Detalhes do erro (apenas em development)",
  "paginacao": { /* informaÃ§Ãµes de paginaÃ§Ã£o (apenas em /os) */ }
}
```

---

## ðŸ” Limites e ValidaÃ§Ãµes

### Limites de PaginaÃ§Ã£o
- **MÃ­nimo de limite**: 1 registro
- **MÃ¡ximo de limite**: 100 registros
- **PadrÃ£o**: 10 registros
- **MÃ­nimo de pÃ¡gina**: 1

### ValidaÃ§Ãµes de Data
- Formato: `YYYY-MM-DD`
- Data final deve ser >= Data inicial
- Datas invÃ¡lidas sÃ£o ignoradas
- Aceita formato parcial (ex: data sem hora)

### ValidaÃ§Ãµes de ID
- Deve ser nÃºmero inteiro positivo
- IDs invÃ¡lidos retornam resultado vazio

---

## ðŸš€ OtimizaÃ§Ãµes

### Para Melhor Performance

1. **Use paginaÃ§Ã£o:**
   ```bash
   # âŒ Evitar
   GET /os?limite=10000
   
   # âœ“ Correto
   GET /os?limite=50&pagina=1
   ```

2. **Combine filtros:**
   ```bash
   # Mais eficiente
   GET /os?tecnico=1&status=aberta
   ```

3. **Limite perÃ­odos grandes:**
   ```bash
   # âŒ Evitar perÃ­odo de 1 ano
   GET /os?dataInicio=2023-01-01&dataFim=2024-01-01
   
   # âœ“ Correto (perÃ­odo de 1 mÃªs)
   GET /os?dataInicio=2024-01-01&dataFim=2024-01-31
   ```

---

**VersÃ£o: 1.0.0 | ServicePulse API**
Ãšltima atualizaÃ§Ã£o: 2024-01-21
