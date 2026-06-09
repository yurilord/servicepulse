-- ===============================================================================
-- SCRIPT SQL - Dashboard de Ordens de ServiÃ§o
-- ===============================================================================
-- Banco de Dados: MariaDB 5.7+ / MySQL 8.0+
-- DescriÃ§Ã£o: Cria tabelas e insere dados de exemplo
-- ===============================================================================

-- Criar base de dados
CREATE DATABASE IF NOT EXISTS servicepulse DEFAULT CHARSET utf8mb4 COLLATE utf8mb4_unicode_ci;

USE servicepulse;

-- ===============================================================================
-- TABELA: TÃ‰CNICOS
-- ===============================================================================
-- Armazena informaÃ§Ãµes dos tÃ©cnicos responsÃ¡veis pelas ordens de serviÃ§o

CREATE TABLE IF NOT EXISTS tecnicos (
  id INT AUTO_INCREMENT PRIMARY KEY COMMENT 'Identificador Ãºnico',
  nome VARCHAR(100) NOT NULL COMMENT 'Nome completo do tÃ©cnico',
  email VARCHAR(100) COMMENT 'Email do tÃ©cnico',
  telefone VARCHAR(20) COMMENT 'Telefone para contato',
  especialidade VARCHAR(100) COMMENT 'Ãrea de especializaÃ§Ã£o',
  ativo BOOLEAN DEFAULT TRUE COMMENT 'Status ativo/inativo',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP COMMENT 'Data de criaÃ§Ã£o',
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT 'Ãšltima atualizaÃ§Ã£o',
  
  INDEX idx_nome (nome),
  INDEX idx_ativo (ativo)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='Tabela de tÃ©cnicos';

-- ===============================================================================
-- TABELA: CLIENTES
-- ===============================================================================
-- Armazena informaÃ§Ãµes dos clientes que solicitam ordens de serviÃ§o

CREATE TABLE IF NOT EXISTS clientes (
  id INT AUTO_INCREMENT PRIMARY KEY COMMENT 'Identificador Ãºnico',
  nome_fantasia VARCHAR(100) NOT NULL COMMENT 'Nome da empresa (fantasia)',
  razao_social VARCHAR(150) COMMENT 'RazÃ£o social',
  cnpj VARCHAR(20) COMMENT 'CNPJ',
  email VARCHAR(100) COMMENT 'Email de contato',
  telefone VARCHAR(20) COMMENT 'Telefone para contato',
  endereco TEXT COMMENT 'EndereÃ§o',
  ativo BOOLEAN DEFAULT TRUE COMMENT 'Status ativo/inativo',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP COMMENT 'Data de criaÃ§Ã£o',
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT 'Ãšltima atualizaÃ§Ã£o',
  
  INDEX idx_nome_fantasia (nome_fantasia),
  INDEX idx_ativo (ativo)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='Tabela de clientes';

-- ===============================================================================
-- TABELA: ORDENS DE SERVIÃ‡O
-- ===============================================================================
-- Armazena as ordens de serviÃ§o com histÃ³rico completo

CREATE TABLE IF NOT EXISTS ordens_servico (
  id INT AUTO_INCREMENT PRIMARY KEY COMMENT 'Identificador Ãºnico',
  numero_os VARCHAR(50) NOT NULL UNIQUE COMMENT 'NÃºmero sequencial da OS',
  descricao TEXT COMMENT 'DescriÃ§Ã£o detalhada do serviÃ§o',
  observacoes TEXT COMMENT 'ObservaÃ§Ãµes adicionais',
  status ENUM('aberta', 'em_andamento', 'concluida', 'cancelada') DEFAULT 'aberta' COMMENT 'Status atual da OS',
  prioridade ENUM('baixa', 'media', 'alta', 'urgente') DEFAULT 'media' COMMENT 'NÃ­vel de prioridade',
  
  data_abertura DATE NOT NULL COMMENT 'Data em que a OS foi aberta',
  data_agendada DATE COMMENT 'Data agendada para execuÃ§Ã£o',
  data_inicio DATE COMMENT 'Data de inÃ­cio real do trabalho',
  data_conclusao DATE COMMENT 'Data de conclusÃ£o do trabalho',
  
  tecnico_id INT COMMENT 'ReferÃªncia ao tÃ©cnico responsÃ¡vel',
  cliente_id INT COMMENT 'ReferÃªncia ao cliente',
  
  valor_estimado DECIMAL(10, 2) COMMENT 'Valor estimado do serviÃ§o',
  valor_realizado DECIMAL(10, 2) COMMENT 'Valor realizado do serviÃ§o',
  
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP COMMENT 'Data de criaÃ§Ã£o do registro',
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT 'Ãšltima atualizaÃ§Ã£o',
  
  -- Chaves estrangeiras
  FOREIGN KEY (tecnico_id) REFERENCES tecnicos(id) ON DELETE SET NULL ON UPDATE CASCADE,
  FOREIGN KEY (cliente_id) REFERENCES clientes(id) ON DELETE SET NULL ON UPDATE CASCADE,
  
  -- Ãndices para performance
  INDEX idx_numero_os (numero_os),
  INDEX idx_status (status),
  INDEX idx_prioridade (prioridade),
  INDEX idx_tecnico (tecnico_id),
  INDEX idx_cliente (cliente_id),
  INDEX idx_data_abertura (data_abertura),
  INDEX idx_data_agendada (data_agendada),
  INDEX idx_data_conclusao (data_conclusao)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='Tabela de ordens de serviÃ§o';

-- ===============================================================================
-- DADOS DE EXEMPLO
-- ===============================================================================

-- Inserir tÃ©cnicos de exemplo
INSERT INTO tecnicos (nome, email, telefone, especialidade) VALUES
('JoÃ£o Silva', 'joao.silva@empresa.com', '(11) 98765-4321', 'Redes e Infraestrutura'),
('Maria Santos', 'maria.santos@empresa.com', '(11) 98765-4322', 'Suporte TÃ©cnico'),
('Pedro Oliveira', 'pedro.oliveira@empresa.com', '(11) 98765-4323', 'Desenvolvimento'),
('Ana Costa', 'ana.costa@empresa.com', '(11) 98765-4324', 'Banco de Dados'),
('Carlos Mendes', 'carlos.mendes@empresa.com', '(11) 98765-4325', 'SeguranÃ§a');

-- Inserir clientes de exemplo
INSERT INTO clientes (nome_fantasia, razao_social, cnpj, email, telefone) VALUES
('Empresa A', 'Empresa A LTDA', '12.345.678/0001-00', 'contato@empresaa.com', '(11) 3333-0001'),
('Empresa B', 'Empresa B SA', '98.765.432/0001-10', 'suporte@empresab.com', '(11) 3333-0002'),
('Restaurante do Centro', 'Restaurante do Centro LTDA', '55.555.555/0001-99', 'atendimento@restaurante.com', '(11) 3333-0003'),
('Consultoria XYZ', 'XYZ Consultoria LTDA', '77.777.777/0001-11', 'contato@xyz.com', '(11) 3333-0004'),
('Web Solutions', 'Web Solutions LTDA', '88.888.888/0001-22', 'info@websolutions.com', '(11) 3333-0005');

-- Inserir ordens de serviÃ§o de exemplo
INSERT INTO ordens_servico 
  (numero_os, descricao, observacoes, status, prioridade, data_abertura, data_agendada, 
   data_inicio, data_conclusao, tecnico_id, cliente_id, valor_estimado, valor_realizado) 
VALUES
('OS-2024-001', 'InstalaÃ§Ã£o de rede estruturada', 'Cliente solicitou cabeamento Cat6', 
  'concluida', 'alta', '2024-01-10', '2024-01-15', '2024-01-15', '2024-01-17', 1, 1, 5000.00, 5200.00),

('OS-2024-002', 'ManutenÃ§Ã£o preventiva de servidores', 'Limpeza e atualizaÃ§Ã£o de softwares',
  'em_andamento', 'media', '2024-01-14', '2024-01-20', '2024-01-20', NULL, 2, 2, 2500.00, NULL),

('OS-2024-003', 'Suporte tÃ©cnico por telefone', 'DÃºvidas sobre uso do sistema',
  'concluida', 'baixa', '2024-01-08', '2024-01-08', '2024-01-08', '2024-01-08', 3, 3, 500.00, 500.00),

('OS-2024-004', 'ImplantaÃ§Ã£o de seguranÃ§a de rede', 'Firewall e configuraÃ§Ã£o de acesso',
  'em_andamento', 'urgente', '2024-01-18', '2024-01-25', '2024-01-20', NULL, 5, 4, 8000.00, NULL),

('OS-2024-005', 'Backup completo do sistema', 'Backup em nuvem',
  'aberta', 'media', '2024-01-19', '2024-01-28', NULL, NULL, 4, 1, 1500.00, NULL),

('OS-2024-006', 'Consultoria de licenÃ§as de software', 'Auditoria e otimizaÃ§Ã£o',
  'concluida', 'media', '2024-01-12', '2024-01-19', '2024-01-19', '2024-01-19', 1, 2, 3000.00, 3200.00),

('OS-2024-007', 'Treinamento de usuÃ¡rios', 'Duas sessÃµes de treinamento',
  'cancelada', 'baixa', '2024-01-05', NULL, NULL, NULL, 2, 5, 2000.00, NULL),

('OS-2024-008', 'InstalaÃ§Ã£o de cÃ¢meras de seguranÃ§a', 'Sistema de vigilÃ¢ncia com NVR',
  'aberta', 'alta', '2024-01-20', '2024-02-05', NULL, NULL, 1, 3, 6000.00, NULL),

('OS-2024-009', 'OtimizaÃ§Ã£o de banco de dados', 'IndexaÃ§Ã£o e performance',
  'em_andamento', 'alta', '2024-01-16', '2024-01-23', '2024-01-21', NULL, 4, 4, 4000.00, NULL),

('OS-2024-010', 'Suporte emergencial de rede', 'Problema de queda na internet',
  'concluida', 'urgente', '2024-01-17', '2024-01-17', '2024-01-17', '2024-01-17', 5, 2, 1200.00, 1200.00);

-- ===============================================================================
-- VERIFICAÃ‡ÃƒO
-- ===============================================================================

-- Exibir resumo dos dados inseridos
SELECT 'Total de TÃ©cnicos' as Campo, COUNT(*) as Total FROM tecnicos
UNION ALL
SELECT 'Total de Clientes', COUNT(*) FROM clientes
UNION ALL
SELECT 'Total de Ordens', COUNT(*) FROM ordens_servico
UNION ALL
SELECT 'Ordens Abertas', COUNT(*) FROM ordens_servico WHERE status = 'aberta'
UNION ALL
SELECT 'Ordens em Andamento', COUNT(*) FROM ordens_servico WHERE status = 'em_andamento'
UNION ALL
SELECT 'Ordens ConcluÃ­das', COUNT(*) FROM ordens_servico WHERE status = 'concluida'
UNION ALL
SELECT 'Ordens Canceladas', COUNT(*) FROM ordens_servico WHERE status = 'cancelada';

-- ===============================================================================
-- FIM DO SCRIPT
-- ===============================================================================
-- Criado para: Dashboard de Ordens de ServiÃ§o
-- Data: 2024-01-21
-- VersÃ£o: 1.0
-- ===============================================================================
