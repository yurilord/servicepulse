import express from 'express';
import cors from 'cors';
import mysql from 'mysql2/promise';
import dotenv from 'dotenv';
import path from 'path';
import os from 'os';
import { readFile } from 'node:fs/promises';
import { mkdir, rename, writeFile, readFile as readFileFs } from 'node:fs/promises';
import { fileURLToPath } from 'url';
import { randomUUID } from 'crypto';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const HOST = process.env.HOST || '0.0.0.0';
const NODE_ENV = process.env.NODE_ENV || 'development';
const CORS_ORIGIN = process.env.CORS_ORIGIN || '';
const isDevelopment = NODE_ENV === 'development';
const QUARTERLY_TARGET_VALUE = 750000;
const ANNUAL_TARGET_VALUE = QUARTERLY_TARGET_VALUE * 4;

const clampInt = (value, { min, max, fallback }) => {
  const parsed = Number.parseInt(String(value ?? ''), 10);
  const normalized = Number.isFinite(parsed) ? parsed : fallback;
  return Math.min(max, Math.max(min, normalized));
};

// Evita truncar itens da proposta no "Ver" (documento).
const PROPOSAL_ITEMS_LIMIT = clampInt(process.env.PROPOSAL_ITEMS_LIMIT, {
  min: 50,
  max: 10000,
  fallback: 2000,
});

const getLocalIPv4Addresses = () => {
  const networks = os.networkInterfaces();
  const addresses = [];

  for (const net of Object.values(networks)) {
    for (const entry of net || []) {
      if (!entry) continue;
      if (entry.internal) continue;
      if (entry.family !== 'IPv4') continue;
      addresses.push(entry.address);
    }
  }

  return Array.from(new Set(addresses));
};

const DATA_DIR = path.join(__dirname, 'data');
const QUADRO_FILE = path.join(DATA_DIR, 'quadro.json');

const ensureDataFile = async () => {
  await mkdir(DATA_DIR, { recursive: true });

  try {
    await readFileFs(QUADRO_FILE, 'utf8');
  } catch (e) {
    if (e && e.code !== 'ENOENT') throw e;
    await writeFile(QUADRO_FILE, JSON.stringify({ notes: [] }, null, 2), 'utf8');
  }
};

const readQuadro = async () => {
  await ensureDataFile();
  const raw = await readFileFs(QUADRO_FILE, 'utf8');
  const parsed = JSON.parse(raw);
  const notes = Array.isArray(parsed?.notes) ? parsed.notes : [];
  return { notes };
};

let quadroWriteQueue = Promise.resolve();
const writeQuadro = async (data) => {
  await ensureDataFile();
  const payload = JSON.stringify(data, null, 2);
  const tmp = `${QUADRO_FILE}.${Date.now()}.tmp`;

  await writeFile(tmp, payload, 'utf8');
  await rename(tmp, QUADRO_FILE);
};

const withQuadroLock = async (handler) => {
  const next = quadroWriteQueue.then(handler, handler);
  // Mantem a fila viva mesmo com erro no handler
  quadroWriteQueue = next.catch(() => {});
  return next;
};

const sanitizeString = (value, { max = 4000 } = {}) => {
  const text = String(value ?? '').trim();
  if (!text) return '';
  return text.length > max ? text.slice(0, max) : text;
};

const normalizeDateOnly = (value) => {
  const raw = String(value ?? '').trim();
  if (!raw) return '';
  return /^\d{4}-\d{2}-\d{2}$/.test(raw) ? raw : '';
};

const normalizeMonthOnly = (value) => {
  const raw = String(value ?? '').trim();
  if (!raw) return '';
  return /^\d{4}-\d{2}$/.test(raw) ? raw : '';
};

const normalizeHexColor = (value, fallback = '#f6f1d3') => {
  const raw = String(value ?? '').trim();
  return /^#[0-9a-fA-F]{6}$/.test(raw) ? raw : fallback;
};

const normalizeFontSize = (value, fallback = 24) => {
  const parsed = Number.parseInt(String(value ?? ''), 10);
  const normalized = Number.isFinite(parsed) ? parsed : fallback;
  return Math.min(56, Math.max(14, normalized));
};

const normalizeTecnicos = (value) => {
  const list = Array.isArray(value) ? value : String(value ?? '').split(',');
  return list
    .map((item) => sanitizeString(item, { max: 120 }))
    .filter(Boolean)
    .slice(0, 50);
};

const computeQuadroTitle = ({ cliente_nome, numero_proposta, tema }) => {
  const parts = [];
  if (cliente_nome) parts.push(cliente_nome);
  if (numero_proposta) parts.push(`#${numero_proposta}`);
  if (tema) parts.push(tema);
  return parts.join(' â€¢ ');
};

const app = express();

app.use(
  cors({
    origin(origin, callback) {
      if (!origin || !CORS_ORIGIN) {
        callback(null, true);
        return;
      }

      const allowedOrigins = CORS_ORIGIN.split(',')
        .map((item) => item.trim())
        .filter(Boolean);

      if (allowedOrigins.includes(origin)) {
        callback(null, true);
        return;
      }

      callback(new Error('Origem nao permitida pelo CORS'));
    },
  })
);
app.use(express.json({ limit: '1mb' }));
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});
app.use(express.static(path.join(__dirname, 'public')));

let pool;

const sendError = (res, statusCode, message, error) => {
  res.status(statusCode).json({
    success: false,
    message,
    error: isDevelopment ? error?.message : undefined,
  });
};

const withConnection = async (handler) => {
  const connection = await pool.getConnection();

  try {
    return await handler(connection);
  } finally {
    connection.release();
  }
};

const escapeIdentifier = (value) => `\`${String(value).replace(/`/g, '``')}\``;

const pickFirstColumn = (columns, candidates) =>
  candidates.find((candidate) => columns.includes(candidate)) || null;

const loadTableColumns = async (connection, tableName) => {
  const [rows] = await connection.query(
    `
      SELECT column_name as name
      FROM information_schema.columns
      WHERE table_schema = DATABASE()
        AND table_name = ?
    `,
    [tableName]
  );

  return (rows || []).map((row) => row.name);
};

const parseFlexibleNumber = (value) => {
  if (value === null || value === undefined || value === '') return 0;
  if (typeof value === 'number') return Number.isFinite(value) ? value : 0;

  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!trimmed) return 0;

    // Mantem apenas numeros e separadores comuns (pt-BR / en-US).
    let normalized = trimmed.replace(/[^\d.,-]/g, '');

    // "1.234,56" -> "1234.56"
    if (normalized.includes(',') && normalized.includes('.')) {
      normalized = normalized.replace(/\./g, '').replace(/,/g, '.');
    } else if (normalized.includes(',')) {
      // "1234,56" -> "1234.56"
      normalized = normalized.replace(/,/g, '.');
    }

    const parsed = Number.parseFloat(normalized);
    return Number.isFinite(parsed) ? parsed : 0;
  }

  const coerced = Number(value);
  return Number.isFinite(coerced) ? coerced : 0;
};

const normalizeProposalItem = (row) => {
  const quantidade = parseFlexibleNumber(
    row.quantidade ??
      row.qtd ??
      row.qtde ??
      row.quant ??
      row.qtd_item ??
      row.qt_item ??
      row.qtd_servico ??
      row.qt_servico ??
      0
  );

  const valorUnitario = parseFlexibleNumber(
    row.valor_unitario ??
      row.valor_venda_unitario ??
      (row.valor_venda && quantidade ? parseFlexibleNumber(row.valor_venda) / quantidade : null) ??
      row.valor_unidade ??
      row.vl_unitario ??
      row.valorUnitario ??
      row.preco_unitario ??
      row.vl_preco ??
      row.vl ??
      row.valor ??
      row.preco ??
      row.vl_servico ??
      row.vl_serv ??
      0
  );

  const valorTotalRaw =
    row.valor_total ??
    row.vl_total ??
    row.total ??
    row.vl_total_item ??
    row.vl_total_servico ??
    row.valor_total_servico ??
    row.valor_venda ??
    row.valor ??
    row.vl_servico ??
    row.vl_serv ??
    row.preco_total ??
    null;
  const valorTotal =
    valorTotalRaw === null || valorTotalRaw === undefined || valorTotalRaw === ''
      ? quantidade && valorUnitario
        ? quantidade * valorUnitario
        : 0
      : parseFlexibleNumber(valorTotalRaw);

  return {
    ...row,
    descricao:
      row.descricao ??
      row.desc ??
      row.nome ??
      row.item ??
      row.produto_nome ??
      row.servico_nome ??
      row.descr ??
      '',
    quantidade,
    valor_unitario: valorUnitario,
    valor_total: valorTotal,
  };
};

const withoutOrderItemValues = (item) => ({
  ...item,
  valor_unitario: 0,
  valor_total: 0,
  valor_venda: 0,
  valor_venda_unitario: 0,
  valor_unidade: 0,
});

const loadItemsFromTable = async ({
  connection,
  tableName,
  proposalId,
  kind,
  limit = PROPOSAL_ITEMS_LIMIT,
}) => {
  const columns = await loadTableColumns(connection, tableName);
  const foreignKey = pickFirstColumn(columns, [
    'proposta',
    'proposta_id',
    'id_proposta',
    'proposta_fk',
    'idproposta',
  ]);

  if (!foreignKey) {
    return { kind, table: tableName, items: [] };
  }

  const safeLimit = clampInt(limit, { min: 1, max: 10000, fallback: PROPOSAL_ITEMS_LIMIT });
  const sql = `SELECT * FROM ${escapeIdentifier(tableName)} WHERE ${escapeIdentifier(foreignKey)} = ? LIMIT ?`;
  const [rows] = await connection.query(sql, [proposalId, safeLimit + 1]);
  const truncated = (rows || []).length > safeLimit;
  const items = truncated ? rows.slice(0, safeLimit) : rows;

  return {
    kind,
    table: tableName,
    items: items || [],
    truncated,
    limit: safeLimit,
  };
};

const loadProposalItems = async (connection, proposalId, { limit = PROPOSAL_ITEMS_LIMIT } = {}) => {
  const candidateTables = [
    { table: 'proposta_produto', kind: 'produtos' },
    { table: 'proposta_produtos', kind: 'produtos' },
    { table: 'proposta_material', kind: 'produtos' },
    { table: 'proposta_item_produto', kind: 'produtos' },
    { table: 'proposta_servico', kind: 'servicos' },
    { table: 'proposta_servicos', kind: 'servicos' },
    { table: 'proposta_item_servico', kind: 'servicos' },
    { table: 'proposta_item', kind: 'produtos' },
    { table: 'proposta_itens', kind: 'produtos' },
    { table: 'itens_proposta', kind: 'produtos' },
    { table: 'item_proposta', kind: 'produtos' },
  ];

  const placeholders = candidateTables.map(() => '?').join(', ');
  const [existingTables] = await connection.query(
    `
      SELECT table_name as name
      FROM information_schema.tables
      WHERE table_schema = DATABASE()
        AND table_name IN (${placeholders})
    `,
    candidateTables.map((candidate) => candidate.table)
  );

  const existing = new Set((existingTables || []).map((row) => row.name));
  const results = [];

  for (const candidate of candidateTables) {
    if (!existing.has(candidate.table)) continue;

    try {
      results.push(
        await loadItemsFromTable({
          connection,
          tableName: candidate.table,
          proposalId,
          kind: candidate.kind,
          limit,
        })
      );
    } catch (error) {
      console.log(`Info: Falha ao ler itens em ${candidate.table}:`, error.message);
    }
  }

  const produtos = [];
  const servicos = [];
  const fontes = [];
  let truncatedAny = false;

  for (const result of results) {
    if (!result.items.length) continue;

    truncatedAny = truncatedAny || Boolean(result.truncated);
    fontes.push({
      tabela: result.table,
      tipo: result.kind,
      total: result.items.length,
      truncado: Boolean(result.truncated),
      limite: result.limit,
    });
    const normalized = result.items.map(normalizeProposalItem);

    if (result.kind === 'servicos') {
      servicos.push(...normalized);
    } else {
      produtos.push(...normalized);
    }
  }

  return { produtos, servicos, fontes, truncated: truncatedAny };
};

const tableExists = async (connection, tableName) => {
  const [rows] = await connection.query(
    `
      SELECT table_name
      FROM information_schema.tables
      WHERE table_schema = DATABASE()
        AND table_name = ?
      LIMIT 1
    `,
    [tableName]
  );

  return rows.length > 0;
};

const copyProposalItemsToOrder = async (connection, { proposal, orderId, createdBy, now }) => {
  const result = {
    produtos: 0,
    servicos: 0,
  };

  if (await tableExists(connection, 'proposta_produto') && await tableExists(connection, 'ordem_servico_produto')) {
    const [insertResult] = await connection.query(
      `
        INSERT INTO ordem_servico_produto (
          id, ordem_servico, revendedor, cliente, distribuidor, produto, quant, descricao,
          valor_unidade, dt_cad, usuario_cad, dt_alt, usuario_alt, obs, fl_pedido,
          pedido, margem_lucro, valor_venda, valor_frete, inf_comercial, valor_total,
          valor_venda_unitario
        )
        SELECT
          UPPER(UUID()), ?, pp.revendedor, ?, pp.distribuidor, pp.produto, pp.quant,
          pp.descricao, 0, ?, ?, ?, ?, pp.obs, pp.fl_pedido, pp.pedido, 0, 0, 0,
          pp.inf_comercial, 0, 0
        FROM proposta_produto pp
        WHERE pp.proposta = ?
      `,
      [orderId, proposal.cliente, now, createdBy, now, createdBy, proposal.proposta]
    );

    result.produtos = insertResult.affectedRows || 0;
  }

  if (await tableExists(connection, 'proposta_servico') && await tableExists(connection, 'ordem_servico_servico')) {
    const [insertResult] = await connection.query(
      `
        INSERT INTO ordem_servico_servico (
          id, ordem_servico, revendedor, cliente, servico, quant, descricao,
          valor_unidade, valor_total, dt_cad, usuario_cad, dt_alt, usuario_alt
        )
        SELECT
          UPPER(UUID()), ?, ps.revendedor, ?, ps.servico, 1,
          COALESCE(NULLIF(ps.descricao, ''), NULLIF(ps.descricao2, ''), ''),
          0, 0, ?, ?, ?, ?
        FROM proposta_servico ps
        WHERE ps.proposta = ?
      `,
      [orderId, proposal.cliente, now, createdBy, now, createdBy, proposal.proposta]
    );

    result.servicos = insertResult.affectedRows || 0;
  }

  return result;
};

const loadProposalDetail = async (connection, proposalId, { itensLimit }) => {
  // Buscar proposta principal
  const [propostaRows] = await connection.query(
    `
      SELECT
        p.proposta as id,
        p.cod_proposta as numero_proposta,
        p.id_filha,
        p.cliente as cliente_id,
        ${getProposalResponsibleSql('p')} as tecnico_id,
        ${getProposalCreatorSql('p')} as criador_id,
        COALESCE(c.nome, p.cliente_nome, 'Cliente nao informado') as cliente_nome,
        COALESCE(u.nome, p.usuario_nome, 'Responsavel nao informado') as tecnico_nome,
        COALESCE(uc.nome, 'Criador nao informado') as criador_nome,
        p.dt_proposta as data_proposta,
        p.vl_total as valor_total,
        p.vl_produto as valor_produtos,
        p.vl_servico as valor_servicos,
        p.perc_desc as percentual_desconto_produtos,
        p.vl_desc as valor_desconto_produtos,
        p.perc_desc_serv as percentual_desconto_servicos,
        p.vl_desc_serv as valor_desconto_servicos,
        p.cond_pagto as condicao_pagamento,
        p.perc_entrada as percentual_entrada,
        p.vl_entrada as valor_entrada,
        p.vl_parcela as valor_parcela,
        p.tipo_entrada as tipo_entrada,
        p.campo01, p.campo02, p.campo03, p.campo04, p.campo05,
        p.campo06, p.campo07, p.campo08, p.campo09, p.campo10,
        p.campo11, p.campo12, p.campo13, p.campo14, p.campo15,
        p.campo16, p.campo17, p.campo18, p.campo19, p.campo20,
        p.campo21, p.campo22, p.campo23, p.campo24, p.campo25,
        p.campo26, p.campo27, p.campo28, p.campo29, p.campo30,
        p.campo31, p.campo32, p.campo33, p.campo34, p.campo35,
        p.campo36, p.campo37, p.campo39, p.campo40, p.campo41,
        p.campo42, p.campo43, p.campo44, p.campo45,
        p.campo_total_01, p.campo_total_02, p.campo_total_03,
        p.memo01, p.memo02, p.memo03, p.memo04, p.memo05,
        p.memo06, p.memo07, p.memo08, p.memo09, p.memo10,
        p.memo11, p.memo12, p.memo13, p.memo14, p.memo15,
        p.data01 as pagamento_data_entrada,
        p.data02 as pagamento_data_01,
        p.data03 as pagamento_data_02,
        p.data04 as pagamento_data_03,
        p.data05 as pagamento_data_04,
        p.data06 as pagamento_data_05,
        ${getProposalStatusCase('p')} as status,
        COALESCE(NULLIF(p.obs, ''), NULLIF(p.andamento, ''), '') as descricao,
        p.obs as observacoes,
        p.data01 as data_validade,
        p.ordem_servico as ordem_servico_id
      FROM proposta p
      LEFT JOIN cliente c ON c.cliente = p.cliente
      LEFT JOIN usuario u ON u.usuario = ${getProposalResponsibleSql('p')}
      LEFT JOIN usuario uc ON uc.usuario = ${getProposalCreatorSql('p')}
      WHERE p.proposta = ?
      LIMIT 1
    `,
    [proposalId]
  );

  if (!propostaRows[0]) {
    return null;
  }

  const proposta = propostaRows[0];
  let propostaInicial = null;

  if (proposta.numero_proposta) {
    const [initialRows] = await connection.query(
      `
        SELECT
          p.proposta as id,
          p.cod_proposta as numero_proposta,
          p.id_filha,
          p.dt_proposta as data_proposta,
          p.vl_total as valor_total,
          p.vl_produto as valor_produtos,
          p.vl_servico as valor_servicos,
          p.perc_desc as percentual_desconto_produtos,
          p.vl_desc as valor_desconto_produtos,
          p.perc_desc_serv as percentual_desconto_servicos,
          p.vl_desc_serv as valor_desconto_servicos,
          p.cond_pagto as condicao_pagamento,
          p.perc_entrada as percentual_entrada,
          p.vl_entrada as valor_entrada,
          p.vl_parcela as valor_parcela,
          p.tipo_entrada as tipo_entrada,
          p.campo01, p.campo02, p.campo03, p.campo04, p.campo05,
          p.campo06, p.campo07, p.campo08, p.campo09, p.campo10,
          p.campo11, p.campo12, p.campo13, p.campo14, p.campo15,
          p.campo16, p.campo17, p.campo18, p.campo19, p.campo20,
          p.campo21, p.campo22, p.campo23, p.campo24, p.campo25,
          p.campo26, p.campo27, p.campo28, p.campo29, p.campo30,
          p.campo31, p.campo32, p.campo33, p.campo34, p.campo35,
          p.campo36, p.campo37, p.campo39, p.campo40, p.campo41,
          p.campo42, p.campo43, p.campo44, p.campo45,
          p.campo_total_01, p.campo_total_02, p.campo_total_03,
          p.memo01, p.memo02, p.memo03, p.memo04, p.memo05,
          p.memo06, p.memo07, p.memo08, p.memo09, p.memo10,
          p.memo11, p.memo12, p.memo13, p.memo14, p.memo15,
          p.data01 as pagamento_data_entrada,
          p.data02 as pagamento_data_01,
          p.data03 as pagamento_data_02,
          p.data04 as pagamento_data_03,
          p.data05 as pagamento_data_04,
          p.data06 as pagamento_data_05,
          p.data01 as data_validade
        FROM proposta p
        WHERE p.cod_proposta = ?
        ORDER BY
          CASE
            WHEN p.id_filha IS NULL OR p.id_filha = '' OR p.id_filha = '0' THEN 0
            ELSE 1
          END,
          p.dt_proposta ASC
        LIMIT 1
      `,
      [proposta.numero_proposta]
    );

    propostaInicial = initialRows[0] || null;
  }

  // Buscar itens da proposta
  let servicos = [];
  let produtos = [];
  let itensFontes = [];
  let itensTruncados = false;

  if (proposta.ordem_servico_id) {
    try {
      // Tenta buscar serviÃƒÂ§os
      const [servicosRows] = await connection.query(
        `SELECT * FROM ordem_servico_servico WHERE ordem_servico = ? LIMIT ?`,
        [proposta.ordem_servico_id, itensLimit + 1]
      );
      const rawServicos = servicosRows || [];
      const servicosTruncados = rawServicos.length > itensLimit;
      itensTruncados = itensTruncados || servicosTruncados;
      servicos = servicosTruncados ? rawServicos.slice(0, itensLimit) : rawServicos;
      if (servicos.length > 0) {
        itensFontes.push({
          tabela: 'ordem_servico_servico',
          tipo: 'servicos',
          total: servicos.length,
          truncado: servicosTruncados,
          limite: itensLimit,
        });
      }
    } catch (e) {
      console.log('Info: Tabela ordem_servico_servico nÃƒÂ£o encontrada ou vazia');
    }

    try {
      // Tenta buscar produtos
      const [produtosRows] = await connection.query(
        `SELECT * FROM ordem_servico_produto WHERE ordem_servico = ? LIMIT ?`,
        [proposta.ordem_servico_id, itensLimit + 1]
      );
      const rawProdutos = produtosRows || [];
      const produtosTruncados = rawProdutos.length > itensLimit;
      itensTruncados = itensTruncados || produtosTruncados;
      produtos = produtosTruncados ? rawProdutos.slice(0, itensLimit) : rawProdutos;
      if (produtos.length > 0) {
        itensFontes.push({
          tabela: 'ordem_servico_produto',
          tipo: 'produtos',
          total: produtos.length,
          truncado: produtosTruncados,
          limite: itensLimit,
        });
      }
    } catch (e) {
      console.log('Info: Tabela ordem_servico_produto nÃƒÂ£o encontrada ou vazia');
    }
  }

  // Se nao vieram itens pela OS, tenta tabelas de itens de proposta no banco.
  if (servicos.length === 0 && produtos.length === 0) {
    try {
      const legacyItems = await loadProposalItems(connection, proposta.id, { limit: itensLimit });
      servicos = legacyItems.servicos;
      produtos = legacyItems.produtos;
      itensFontes = [...itensFontes, ...(legacyItems.fontes || [])];
      itensTruncados = itensTruncados || Boolean(legacyItems.truncated);
    } catch (error) {
      console.log('Info: Nao foi possivel buscar itens em tabelas de proposta:', error.message);
    }
  }

  // Normaliza itens para o formato esperado pelo documento
  servicos = (servicos || []).map(normalizeProposalItem);
  produtos = (produtos || []).map(normalizeProposalItem);

  if (isDevelopment && itensTruncados) {
    console.log(
      `Warn: Itens truncados para proposta ${proposta.id} (limite=${itensLimit}). Ajuste PROPOSAL_ITEMS_LIMIT ou use ?itensLimite=`
    );
  }

  return {
    ...proposta,
    proposta_inicial: propostaInicial || undefined,
    itens: {
      servicos,
      produtos,
    },
    itens_truncados: itensTruncados || undefined,
    itens_fontes: isDevelopment ? itensFontes : undefined,
  };
};

const normalizeMonth = (month) => {
  if (typeof month !== 'string') {
    return null;
  }

  const trimmed = month.trim();
  return /^\d{4}-\d{2}$/.test(trimmed) ? trimmed : null;
};

const getMonthRange = (month) => {
  const normalizedMonth = normalizeMonth(month);
  if (!normalizedMonth) {
    return null;
  }

  return {
    start: `${normalizedMonth}-01`,
    month: normalizedMonth,
  };
};

const addMonthsToMonth = (month, offset) => {
  const normalizedMonth = normalizeMonth(month);
  if (!normalizedMonth) {
    return null;
  }

  const [year, monthIndex] = normalizedMonth.split('-').map(Number);
  const date = new Date(Date.UTC(year, monthIndex - 1 + offset, 1));
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`;
};

const formatDateOnly = (date) => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const getTodayExclusiveDate = () => {
  const now = new Date();
  return formatDateOnly(new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1));
};

const minDateOnly = (...dates) => {
  const validDates = dates.filter((date) => /^\d{4}-\d{2}-\d{2}$/.test(String(date || '')));
  return validDates.length ? validDates.sort()[0] : null;
};

const normalizeQuarter = (value) => {
  const parsed = Number.parseInt(String(value ?? ''), 10);
  return [1, 2, 3, 4].includes(parsed) ? parsed : null;
};

const getQuarterlyTargetRange = (query = {}) => {
  const currentMonth = new Date().toISOString().slice(0, 7);
  const dataFim = normalizeDateOnly(query.dataFim);
  const dataInicio = normalizeDateOnly(query.dataInicio);
  const referenceMonth = normalizeMonth(query.mes) || dataFim.slice(0, 7) || dataInicio.slice(0, 7) || currentMonth;
  const [referenceYear, referenceMonthNumber] = referenceMonth.split('-').map(Number);
  const quarter = normalizeQuarter(query.trimestreMeta) || normalizeQuarter(query.trimestre) || Math.ceil(referenceMonthNumber / 3);
  const startMonthNumber = ((quarter - 1) * 3) + 1;
  const endMonthNumber = startMonthNumber + 2;
  const startMonth = `${referenceYear}-${String(startMonthNumber).padStart(2, '0')}`;
  const endMonth = `${referenceYear}-${String(endMonthNumber).padStart(2, '0')}`;
  const nextMonth = addMonthsToMonth(endMonth, 1);
  const end = `${nextMonth}-01`;

  return {
    start: `${startMonth}-01`,
    end,
    effectiveEnd: minDateOnly(end, getTodayExclusiveDate()) || end,
    startMonth,
    endMonth,
    quarter,
    year: referenceYear,
  };
};

const buildMonthFilter = (month, columnName = 'dt_os') => {
  const range = getMonthRange(month);
  if (!range) {
    return { clause: '', params: [] };
  }

  return {
    clause: ` WHERE ${columnName} >= ? AND ${columnName} < DATE_ADD(?, INTERVAL 1 MONTH)`,
    params: [range.start, range.start],
  };
};

const buildDateFilter = (query, columnName = 'dt_os') => {
  const conditions = [];
  const params = [];
  const dataInicio = typeof query.dataInicio === 'string' ? query.dataInicio.trim() : '';
  const dataFim = typeof query.dataFim === 'string' ? query.dataFim.trim() : '';

  if (dataInicio) {
    conditions.push(`${columnName} >= ?`);
    params.push(`${dataInicio} 00:00:00`);
  }

  if (dataFim) {
    conditions.push(`${columnName} < DATE_ADD(?, INTERVAL 1 DAY)`);
    params.push(dataFim);
  }

  if (conditions.length > 0) {
    return {
      clause: ` WHERE ${conditions.join(' AND ')}`,
      params,
      mode: 'range',
    };
  }

  const monthFilter = buildMonthFilter(query.mes, columnName);
  return {
    ...monthFilter,
    mode: monthFilter.clause ? 'month' : 'all',
  };
};

const ORDER_SERVICE_SUM_JOIN = `
  LEFT JOIN (
    SELECT ordem_servico, SUM(COALESCE(valor_total, 0)) as valor_servicos
    FROM ordem_servico_servico
    GROUP BY ordem_servico
  ) os_serv ON os_serv.ordem_servico = os.ordem_servico
`;

const ORDER_PRODUCT_SUM_JOIN = `
  LEFT JOIN (
    SELECT ordem_servico, SUM(COALESCE(valor_total, 0)) as valor_produtos
    FROM ordem_servico_produto
    GROUP BY ordem_servico
  ) os_prod ON os_prod.ordem_servico = os.ordem_servico
`;

const ORDER_PROPOSAL_JOIN = `
  LEFT JOIN proposta os_prop ON os_prop.proposta = os.proposta
`;

const ORDER_PROPOSAL_COUNT_JOIN = `
  LEFT JOIN (
    SELECT proposta, COUNT(*) as total_os_proposta
    FROM ordem_servico
    WHERE proposta IS NOT NULL
    GROUP BY proposta
  ) os_prop_count ON os_prop_count.proposta = os.proposta
`;

const ORDER_EFFECTIVE_VALUE_SQL = `
  COALESCE(
    NULLIF(os.vl_total, 0),
    NULLIF(COALESCE(os_serv.valor_servicos, 0) + COALESCE(os_prod.valor_produtos, 0), 0),
    NULLIF(os_prop.vl_total / NULLIF(os_prop_count.total_os_proposta, 0), 0),
    0
  )
`;

const ORDER_DIRECT_VALUE_SQL = `
  COALESCE(
    NULLIF(os.vl_total, 0),
    NULLIF(COALESCE(os_serv.valor_servicos, 0) + COALESCE(os_prod.valor_produtos, 0), 0),
    0
  )
`;

const ORDER_STATUS_LABEL_SQL = `
  CASE os.sit
    WHEN 'A' THEN 'Aberta'
    WHEN 'E' THEN 'Em Andamento'
    WHEN 'F' THEN 'Concluida'
    WHEN 'C' THEN 'Cancelada'
    ELSE COALESCE(os.sit, 'Nao informado')
  END
`;

const ORDER_VALUE_TARGET_CONDITION_SQL = `
  os.sit <> 'C'
  AND ${ORDER_DIRECT_VALUE_SQL} > 0
`;

const getDashboardDetailDefinition = (type) => {
  const definitions = {
    valor_zerado: {
      title: 'OS Zeradas',
      description: 'Ordens de servico cujo valor efetivo ficou zerado no periodo filtrado.',
      condition: `${ORDER_EFFECTIVE_VALUE_SQL} = 0`,
    },
    depende_proposta: {
      title: 'OS que Dependem de Proposta',
      description: 'Ordens cujo valor veio do rateio da proposta porque a OS nao possui valor proprio nem itens.',
      condition: `
        COALESCE(os.vl_total, 0) = 0
        AND COALESCE(os_serv.valor_servicos, 0) + COALESCE(os_prod.valor_produtos, 0) = 0
        AND COALESCE(os_prop.vl_total, 0) > 0
      `,
    },
    sem_proposta: {
      title: 'OS sem Proposta',
      description: 'Ordens sem proposta vinculada.',
      condition: `(os.proposta IS NULL OR os.proposta = '')`,
    },
    sem_tecnico: {
      title: 'OS sem Tecnico',
      description: 'Ordens ainda nao atribuidas a um tecnico.',
      condition: `(os.usuario_tec IS NULL OR os.usuario_tec = '')`,
    },
    sem_cliente: {
      title: 'OS sem Cliente',
      description: 'Ordens com cadastro de cliente ausente.',
      condition: `(os.cliente IS NULL OR os.cliente = '')`,
    },
    sem_inicio: {
      title: 'OS sem Inicio',
      description: 'Ordens abertas ou em andamento sem data de inicio registrada.',
      condition: `os.dt_inicio IS NULL AND os.sit IN ('A', 'E')`,
    },
    inicio_invalido: {
      title: 'OS com Inicio Invalido',
      description: 'Ordens cuja data de inicio ficou anterior a data de abertura.',
      condition: `os.dt_inicio IS NOT NULL AND os.dt_inicio < os.dt_os`,
    },
    termino_invalido: {
      title: 'OS com Termino Invalido',
      description: 'Ordens cuja data de termino ficou anterior ao inicio.',
      condition: `os.dt_termino IS NOT NULL AND os.dt_inicio IS NOT NULL AND os.dt_termino < os.dt_inicio`,
    },
    backlog: {
      title: 'OS em Backlog',
      description: 'Ordens em aberto ou em andamento no periodo filtrado.',
      condition: `os.sit IN ('A', 'E')`,
    },
  };

  return definitions[type] || null;
};

const getProposalStatusCase = (alias = 'p') => `
  CASE
    WHEN ${alias}.sit = 'I' THEN 'REPROVADA'
    WHEN ${alias}.sit = 'C' THEN 'CANCELADA'
    WHEN COALESCE(${alias}.fl_aceite, '') = 'S' OR ${alias}.sit = 'F' OR ${alias}.ordem_servico IS NOT NULL THEN 'APROVADA'
    WHEN ${alias}.dt_envio IS NOT NULL OR ${alias}.sit = 'E' THEN 'ENVIADA'
    ELSE 'EM ABERTO'
  END
`;

const getProposalReferenceDateSql = (alias = 'p') => `
  CASE
    WHEN ${alias}.sit = 'F' OR (${alias}.sit <> 'C' AND COALESCE(${alias}.fl_aceite, '') = 'S') OR ${alias}.ordem_servico IS NOT NULL
    THEN COALESCE(${alias}.dt_aceite, ${alias}.dt_sit, ${alias}.dt_proposta)
    ELSE ${alias}.dt_proposta
  END
`;

const getProposalInstallationTypeCondition = (alias = 'p', typeAlias = 'pt') => `
  (
    COALESCE(${typeAlias}.categoria, '') = '1'
    OR (
      COALESCE(${typeAlias}.descricao, '') NOT LIKE '%MANUTEN%'
      AND COALESCE(${typeAlias}.descricao, '') NOT LIKE '%LOCA%'
      AND COALESCE(${typeAlias}.titulo, '') NOT LIKE '%MANUTEN%'
      AND COALESCE(${typeAlias}.titulo, '') NOT LIKE '%LOCA%'
    )
  )
`;

const getProposalInstallationExistsCondition = (alias = 'p') => `
  EXISTS (
    SELECT 1
    FROM proposta_tipo pt
    WHERE pt.tipo = ${alias}.tipo
      AND ${getProposalInstallationTypeCondition(alias, 'pt')}
  )
`;

const getProposalCategoryExistsCondition = (alias = 'p', category) => `
  EXISTS (
    SELECT 1
    FROM proposta_tipo pt
    WHERE pt.tipo = ${alias}.tipo
      AND COALESCE(pt.categoria, '') = '${category}'
  )
`;

const PROPOSAL_GROSS_PRODUCTS_SQL = `
  COALESCE(NULLIF(p.vl_produto, 0), prod.valor_produtos, 0)
`;

const PROPOSAL_GROSS_SERVICES_SQL = `
  COALESCE(NULLIF(p.vl_servico, 0), serv.valor_servicos, 0)
`;

const PROPOSAL_DISCOUNTED_PRODUCTS_SQL = `
  GREATEST(${PROPOSAL_GROSS_PRODUCTS_SQL} - COALESCE(p.vl_desc, 0), 0)
`;

const PROPOSAL_DISCOUNTED_SERVICES_SQL = `
  GREATEST(${PROPOSAL_GROSS_SERVICES_SQL} - COALESCE(p.vl_desc_serv, 0), 0)
`;

const PROPOSAL_DISCOUNTED_ITEMS_TOTAL_SQL = `
  (${PROPOSAL_DISCOUNTED_PRODUCTS_SQL} + ${PROPOSAL_DISCOUNTED_SERVICES_SQL})
`;

const PROPOSAL_NET_PRODUCTS_SQL = `
  CASE
    WHEN COALESCE(p.vl_total, 0) > 0 AND ${PROPOSAL_DISCOUNTED_ITEMS_TOTAL_SQL} > 0
    THEN COALESCE(p.vl_total, 0) * ${PROPOSAL_DISCOUNTED_PRODUCTS_SQL} / ${PROPOSAL_DISCOUNTED_ITEMS_TOTAL_SQL}
    ELSE ${PROPOSAL_DISCOUNTED_PRODUCTS_SQL}
  END
`;

const PROPOSAL_NET_SERVICES_SQL = `
  CASE
    WHEN COALESCE(p.vl_total, 0) > 0 AND ${PROPOSAL_DISCOUNTED_ITEMS_TOTAL_SQL} > 0
    THEN COALESCE(p.vl_total, 0) * ${PROPOSAL_DISCOUNTED_SERVICES_SQL} / ${PROPOSAL_DISCOUNTED_ITEMS_TOTAL_SQL}
    ELSE ${PROPOSAL_DISCOUNTED_SERVICES_SQL}
  END
`;

const getProposalResponsibleSql = (alias = 'p') => `
  COALESCE(NULLIF(${alias}.consultor_interno, ''), NULLIF(${alias}.usuario, ''))
`;

const getProposalCreatorSql = (alias = 'p') => `
  COALESCE(NULLIF(${alias}.usuario_cad, ''), NULLIF(${alias}.usuario, ''))
`;

const normalizeProposalStatus = (status) => {
  if (typeof status !== 'string') {
    return '';
  }

  return status.trim().toUpperCase();
};

const mapProposalBusinessToLegacy = (status) => {
  switch (normalizeProposalStatus(status)) {
    case 'EM ABERTO':
      return { sit: 'A', flAceite: null, defineEnvio: false, defineAceite: false };
    case 'ENVIADA':
      return { sit: 'E', flAceite: null, defineEnvio: true, defineAceite: false };
    case 'APROVADA':
      return { sit: 'F', flAceite: 'S', defineEnvio: true, defineAceite: true };
    case 'REPROVADA':
      return { sit: 'I', flAceite: null, defineEnvio: false, defineAceite: false };
    case 'CANCELADA':
      return { sit: 'C', flAceite: null, defineEnvio: false, defineAceite: false };
    default:
      return null;
  }
};

const buildProposalFilters = (query, alias = 'p') => {
  const conditions = [];
  const params = [];
  const referenceDateSql = getProposalReferenceDateSql(alias);
  const numeroProposta = typeof query.numeroProposta === 'string' ? query.numeroProposta.trim() : '';
  const cliente = typeof query.cliente === 'string' ? query.cliente.trim() : '';
  const tecnico = typeof query.tecnico === 'string' ? query.tecnico.trim() : '';
  const status = normalizeProposalStatus(query.status);
  const tipoProposta = String(query.tipoProposta || query.tipo_proposta || '').trim().toLowerCase();
  const dataInicio = typeof query.dataInicio === 'string' ? query.dataInicio.trim() : '';
  const dataFim = typeof query.dataFim === 'string' ? query.dataFim.trim() : '';

  if (numeroProposta) {
    conditions.push(`CAST(${alias}.cod_proposta AS CHAR) LIKE ?`);
    params.push(`%${numeroProposta}%`);
  }

  if (cliente) {
    conditions.push(`${alias}.cliente = ?`);
    params.push(cliente);
  }

  if (tecnico) {
    conditions.push(`${getProposalResponsibleSql(alias)} = ?`);
    params.push(tecnico);
  }

  if (status) {
    conditions.push(`${getProposalStatusCase(alias)} = ?`);
    params.push(status);
  }

  if (tipoProposta === 'instalacao' || tipoProposta === 'instalaÃ§Ã£o') {
    conditions.push(getProposalInstallationExistsCondition(alias));
  } else if (tipoProposta === 'manutencao' || tipoProposta === 'manutenÃ§Ã£o') {
    conditions.push(getProposalCategoryExistsCondition(alias, '2'));
  } else if (tipoProposta === 'locacao' || tipoProposta === 'locaÃ§Ã£o') {
    conditions.push(getProposalCategoryExistsCondition(alias, '3'));
  }

  if (dataInicio) {
    conditions.push(`${referenceDateSql} >= ?`);
    params.push(`${dataInicio} 00:00:00`);
  }

  if (dataFim) {
    conditions.push(`${referenceDateSql} < DATE_ADD(?, INTERVAL 1 DAY)`);
    params.push(dataFim);
  }

  if (!dataInicio && !dataFim) {
    const monthFilter = buildMonthFilter(query.mes, referenceDateSql);
    if (monthFilter.clause) {
      conditions.push(monthFilter.clause.replace(/^ WHERE /, ''));
      params.push(...monthFilter.params);
    }
  }

  return {
    clause: conditions.length > 0 ? ` WHERE ${conditions.join(' AND ')}` : '',
    params,
  };
};

const getLatestProposalDefaults = async (connection) => {
  const [rows] = await connection.query(`
    SELECT revendedor, tipo, modelo, usuario, usuario_cad
    FROM proposta
    ORDER BY dt_proposta DESC
    LIMIT 1
  `);

  return rows[0] || null;
};

const getLatestOrderDefaults = async (connection) => {
  const [rows] = await connection.query(`
    SELECT revendedor, tipo, usuario, usuario_cad
    FROM ordem_servico
    ORDER BY dt_os DESC
    LIMIT 1
  `);

  return rows[0] || null;
};

const getClientNameById = async (connection, clientId) => {
  const [rows] = await connection.query(
    'SELECT nome FROM cliente WHERE cliente = ? LIMIT 1',
    [clientId]
  );

  return rows[0]?.nome || null;
};

const getUserNameById = async (connection, userId) => {
  const [rows] = await connection.query(
    'SELECT nome FROM usuario WHERE usuario = ? LIMIT 1',
    [userId]
  );

  return rows[0]?.nome || null;
};

const getNextProposalCode = async (connection) => {
  const [rows] = await connection.query('SELECT COALESCE(MAX(cod_proposta), 0) + 1 as nextCode FROM proposta');
  return Number(rows[0]?.nextCode || 1);
};

const getNextOrderCode = async (connection) => {
  const [rows] = await connection.query('SELECT COALESCE(MAX(cod_os), 0) + 1 as nextCode FROM ordem_servico');
  return Number(rows[0]?.nextCode || 1);
};

const initializePool = async () => {
  try {
    pool = mysql.createPool({
      host: process.env.DB_HOST,
      port: process.env.DB_PORT,
      user: process.env.DB_USER,
      password: process.env.DB_PASSWORD,
      database: process.env.DB_NAME,
      waitForConnections: true,
      connectionLimit: 10,
      queueLimit: 0,
    });

    await withConnection(async (connection) => {
      await connection.ping();
    });

    console.log('Conexao com banco de dados estabelecida com sucesso');
  } catch (error) {
    console.error('Erro ao conectar ao banco de dados:', error.message);
    process.exit(1);
  }
};

app.get('/api/health', async (req, res) => {
  try {
    await withConnection(async (connection) => {
      await connection.ping();
    });

    res.json({
      success: true,
      status: 'ok',
      timestamp: new Date().toISOString(),
      database: 'connected',
    });
  } catch (error) {
    console.error('Erro em /api/health:', error.message);
    sendError(res, 500, 'Falha na conexao com o banco de dados', error);
  }
});

app.get('/api/layouts/proposta-documento', async (req, res) => {
  try {
    const layoutPath = path.join(__dirname, 'public', 'proposta-documento.html');
    res.download(layoutPath, 'layout-proposta-documento.html');
  } catch (error) {
    console.error('Erro em /api/layouts/proposta-documento:', error.message);
    sendError(res, 500, 'Erro ao baixar layout do documento', error);
  }
});

app.get('/api/quadro', async (req, res) => {
  try {
    const { notes } = await readQuadro();
    res.json({ success: true, data: notes });
  } catch (error) {
    console.error('Erro em /api/quadro:', error.message);
    sendError(res, 500, 'Erro ao carregar anotaÃ§Ãµes', error);
  }
});

app.post('/api/quadro', async (req, res) => {
  try {
    const body = req.body || {};
    const id = sanitizeString(body.id, { max: 80 });

    const cliente_nome = sanitizeString(body.cliente_nome, { max: 220 });
    const numero_proposta = sanitizeString(body.numero_proposta, { max: 80 });
    const tema = sanitizeString(body.tema, { max: 120 });
    const data = normalizeDateOnly(body.data);
    const tecnicos = normalizeTecnicos(body.tecnicos);
    const data_inicio = normalizeDateOnly(body.data_inicio);
    const data_fim = normalizeDateOnly(body.data_fim);
    const month = normalizeMonthOnly(body.month ?? body.mes);
    const font_size = normalizeFontSize(body.font_size ?? body.fontSize);
    const text_color = normalizeHexColor(body.text_color ?? body.textColor);

    const observacoes = String(body.observacoes ?? body.content ?? '');
    const content = String(body.content ?? body.observacoes ?? '');

    const computedTitle = computeQuadroTitle({ cliente_nome, numero_proposta, tema });
    const title = sanitizeString(body.title || computedTitle || 'Anotacao do mes', { max: 220 });
    const now = new Date().toISOString();

    const result = await withQuadroLock(async () => {
      const quadro = await readQuadro();
      const notes = quadro.notes;

      if (id) {
        const idx = notes.findIndex((n) => n.id === id);
        if (idx === -1) {
          const created = {
            id,
            title,
            content,
            observacoes,
            cliente_nome,
            numero_proposta,
            tema,
            data,
            tecnicos,
            data_inicio,
            data_fim,
            month,
            font_size,
            text_color,
            created_at: now,
            updated_at: now,
          };
          notes.unshift(created);
          await writeQuadro({ notes });
          return created;
        }

        const updated = {
          ...notes[idx],
          title,
          content,
          observacoes,
          cliente_nome,
          numero_proposta,
          tema,
          data,
          tecnicos,
          data_inicio,
          data_fim,
          month,
          font_size,
          text_color,
          updated_at: now,
        };
        notes[idx] = updated;
        await writeQuadro({ notes });
        return updated;
      }

      const created = {
        id: randomUUID().toUpperCase(),
        title,
        content,
        observacoes,
        cliente_nome,
        numero_proposta,
        tema,
        data,
        tecnicos,
        data_inicio,
        data_fim,
        month,
        font_size,
        text_color,
        created_at: now,
        updated_at: now,
      };
      notes.unshift(created);
      await writeQuadro({ notes });
      return created;
    });

    res.json({ success: true, data: result });
  } catch (error) {
    console.error('Erro em POST /api/quadro:', error.message);
    sendError(res, 500, 'Erro ao salvar anotaÃ§Ã£o', error);
  }
});

app.delete('/api/quadro/:id', async (req, res) => {
  try {
    const { id } = req.params;
    if (!id) {
      res.status(400).json({ success: false, message: 'ID e obrigatorio' });
      return;
    }

    await withQuadroLock(async () => {
      const quadro = await readQuadro();
      const notes = quadro.notes.filter((n) => n.id !== id);
      await writeQuadro({ notes });
    });

    res.json({ success: true });
  } catch (error) {
    console.error('Erro em DELETE /api/quadro/:id:', error.message);
    sendError(res, 500, 'Erro ao excluir anotaÃ§Ã£o', error);
  }
});

app.get('/api/tecnicos', async (req, res) => {
  try {
    const rows = await withConnection(async (connection) => {
      const [result] = await connection.query(
        'SELECT usuario as id, nome FROM usuario WHERE sit = "A" ORDER BY nome ASC'
      );

      return result;
    });

    res.json({
      success: true,
      data: rows,
      total: rows.length,
    });
  } catch (error) {
    console.error('Erro em /api/tecnicos:', error.message);
    sendError(res, 500, 'Erro ao buscar tecnicos', error);
  }
});

app.get('/api/clientes', async (req, res) => {
  try {
    const rows = await withConnection(async (connection) => {
      const [result] = await connection.query(
        'SELECT cliente as id, nome FROM cliente WHERE sit = "A" ORDER BY nome ASC'
      );

      return result;
    });

    res.json({
      success: true,
      data: rows,
      total: rows.length,
    });
  } catch (error) {
    console.error('Erro em /api/clientes:', error.message);
    sendError(res, 500, 'Erro ao buscar clientes', error);
  }
});

app.get('/api/propostas', async (req, res) => {
  try {
    const { pagina = 1, limite = 10 } = req.query;
    const nPagina = Math.max(1, parseInt(pagina, 10) || 1);
    const nLimite = Math.min(Math.max(1, parseInt(limite, 10) || 10), 100);
    const offset = (nPagina - 1) * nLimite;
    const { clause, params } = buildProposalFilters(req.query, 'p');

    const data = await withConnection(async (connection) => {
      const [countResult] = await connection.query(
        `SELECT COUNT(*) as total FROM proposta p ${clause}`,
        params
      );

      const [rows] = await connection.query(
        `
          SELECT
            p.proposta as id,
            p.cod_proposta as numero_proposta,
            CONCAT(p.cod_proposta, '/', COALESCE(NULLIF(p.id_filha, ''), '0')) as numero_proposta_completo,
            p.cliente as cliente_id,
            ${getProposalResponsibleSql('p')} as tecnico_id,
            ${getProposalCreatorSql('p')} as criador_id,
            COALESCE(c.nome, p.cliente_nome, 'Cliente nao informado') as cliente_nome,
            COALESCE(u.nome, p.usuario_nome, 'Responsavel nao informado') as tecnico_nome,
            COALESCE(uc.nome, 'Criador nao informado') as criador_nome,
            p.dt_proposta as data_proposta,
            p.dt_aceite as data_aceite,
            ${getProposalReferenceDateSql('p')} as data_referencia,
            p.vl_total as valor_total,
            p.vl_produto as valor_produtos,
            p.vl_servico as valor_servicos,
            p.perc_desc as percentual_desconto_produtos,
            p.vl_desc as valor_desconto_produtos,
            p.perc_desc_serv as percentual_desconto_servicos,
            p.vl_desc_serv as valor_desconto_servicos,
            ${getProposalStatusCase('p')} as status,
            COALESCE(NULLIF(p.obs, ''), NULLIF(p.andamento, ''), '') as descricao,
            p.obs as observacoes,
            p.data01 as data_validade,
            p.ordem_servico as ordem_servico_id
          FROM proposta p
          LEFT JOIN cliente c ON c.cliente = p.cliente
          LEFT JOIN usuario u ON u.usuario = ${getProposalResponsibleSql('p')}
          LEFT JOIN usuario uc ON uc.usuario = ${getProposalCreatorSql('p')}
          ${clause}
          ORDER BY p.dt_proposta DESC, p.cod_proposta DESC
          LIMIT ? OFFSET ?
        `,
        [...params, nLimite, offset]
      );

      return {
        rows,
        total: countResult[0].total,
      };
    });

    res.json({
      success: true,
      data: data.rows,
      paginacao: {
        pagina: nPagina,
        limite: nLimite,
        total: data.total,
        totalPaginas: Math.ceil(data.total / nLimite),
      },
    });
  } catch (error) {
    console.error('Erro em /api/propostas:', error.message);
    sendError(res, 500, 'Erro ao buscar propostas', error);
  }
});

app.get('/api/propostas/resumo', async (req, res) => {
  try {
    const { clause, params } = buildProposalFilters(req.query, 'p');

    const data = await withConnection(async (connection) => {
      const [rows] = await connection.query(
        `
          SELECT
            COUNT(*) as total_propostas,
            SUM(CASE WHEN ${getProposalStatusCase('p')} = 'EM ABERTO' THEN 1 ELSE 0 END) as em_aberto,
            SUM(CASE WHEN ${getProposalStatusCase('p')} = 'ENVIADA' THEN 1 ELSE 0 END) as enviadas,
            SUM(CASE WHEN ${getProposalStatusCase('p')} = 'APROVADA' THEN 1 ELSE 0 END) as aprovadas,
            SUM(CASE WHEN ${getProposalStatusCase('p')} = 'REPROVADA' THEN 1 ELSE 0 END) as reprovadas,
            SUM(CASE WHEN ${getProposalStatusCase('p')} = 'CANCELADA' THEN 1 ELSE 0 END) as canceladas,
            ROUND(SUM(COALESCE(p.vl_total, 0)), 2) as valor_total,
            ROUND(SUM(CASE WHEN ${getProposalStatusCase('p')} = 'APROVADA' THEN COALESCE(p.vl_total, 0) ELSE 0 END), 2) as valor_aprovado
          FROM proposta p
          ${clause}
        `,
        params
      );

      return rows[0];
    });

    res.json({ success: true, data });
  } catch (error) {
    console.error('Erro em /api/propostas/resumo:', error.message);
    sendError(res, 500, 'Erro ao buscar resumo de propostas', error);
  }
});

app.get('/api/propostas/:id', async (req, res) => {
  try {
    const data = await withConnection(async (connection) => {
      const itensLimit = clampInt(req.query.itensLimite, {
        min: 50,
        max: 10000,
        fallback: PROPOSAL_ITEMS_LIMIT,
      });

      return await loadProposalDetail(connection, req.params.id, { itensLimit });

      // Buscar proposta principal
      const [propostaRows] = await connection.query(
        `
          SELECT
            p.proposta as id,
            p.cod_proposta as numero_proposta,
            CONCAT(p.cod_proposta, '/', COALESCE(NULLIF(p.id_filha, ''), '0')) as numero_proposta_completo,
            p.cliente as cliente_id,
            ${getProposalResponsibleSql('p')} as tecnico_id,
            ${getProposalCreatorSql('p')} as criador_id,
            COALESCE(c.nome, p.cliente_nome, 'Cliente nao informado') as cliente_nome,
            COALESCE(u.nome, p.usuario_nome, 'Responsavel nao informado') as tecnico_nome,
            COALESCE(uc.nome, 'Criador nao informado') as criador_nome,
            p.dt_proposta as data_proposta,
            p.dt_aceite as data_aceite,
            ${getProposalReferenceDateSql('p')} as data_referencia,
            p.vl_total as valor_total,
            p.vl_produto as valor_produtos,
            p.vl_servico as valor_servicos,
            ${getProposalStatusCase('p')} as status,
            COALESCE(NULLIF(p.obs, ''), NULLIF(p.andamento, ''), '') as descricao,
            p.obs as observacoes,
            p.data01 as data_validade,
            p.ordem_servico as ordem_servico_id
          FROM proposta p
          LEFT JOIN cliente c ON c.cliente = p.cliente
          LEFT JOIN usuario u ON u.usuario = ${getProposalResponsibleSql('p')}
          LEFT JOIN usuario uc ON uc.usuario = ${getProposalCreatorSql('p')}
          WHERE p.proposta = ?
          LIMIT 1
        `,
        [req.params.id]
      );

      if (!propostaRows[0]) {
        return null;
      }

      const proposta = propostaRows[0];

      // Buscar itens da proposta
      let servicos = [];
      let produtos = [];
      let itensFontes = [];
      let itensTruncados = false;
      
      if (proposta.ordem_servico_id) {
        try {
          // Tenta buscar serviÃ§os
          const [servicosRows] = await connection.query(
            `SELECT * FROM ordem_servico_servico WHERE ordem_servico = ? LIMIT ?`,
            [proposta.ordem_servico_id, itensLimit + 1]
          );
          const rawServicos = servicosRows || [];
          const servicosTruncados = rawServicos.length > itensLimit;
          itensTruncados = itensTruncados || servicosTruncados;
          servicos = servicosTruncados ? rawServicos.slice(0, itensLimit) : rawServicos;
          if (servicos.length > 0) {
            itensFontes.push({
              tabela: 'ordem_servico_servico',
              tipo: 'servicos',
              total: servicos.length,
              truncado: servicosTruncados,
              limite: itensLimit,
            });
          }
        } catch (e) {
          console.log('Info: Tabela ordem_servico_servico nÃ£o encontrada ou vazia');
        }

        try {
          // Tenta buscar produtos
          const [produtosRows] = await connection.query(
            `SELECT * FROM ordem_servico_produto WHERE ordem_servico = ? LIMIT ?`,
            [proposta.ordem_servico_id, itensLimit + 1]
          );
          const rawProdutos = produtosRows || [];
          const produtosTruncados = rawProdutos.length > itensLimit;
          itensTruncados = itensTruncados || produtosTruncados;
          produtos = produtosTruncados ? rawProdutos.slice(0, itensLimit) : rawProdutos;
          if (produtos.length > 0) {
            itensFontes.push({
              tabela: 'ordem_servico_produto',
              tipo: 'produtos',
              total: produtos.length,
              truncado: produtosTruncados,
              limite: itensLimit,
            });
          }
        } catch (e) {
          console.log('Info: Tabela ordem_servico_produto nÃ£o encontrada ou vazia');
        }
      }

      // Se nao vieram itens pela OS, tenta tabelas de itens de proposta no banco.
      if (servicos.length === 0 && produtos.length === 0) {
        try {
          const legacyItems = await loadProposalItems(connection, proposta.id, { limit: itensLimit });
          servicos = legacyItems.servicos;
          produtos = legacyItems.produtos;
          itensFontes = [...itensFontes, ...(legacyItems.fontes || [])];
          itensTruncados = itensTruncados || Boolean(legacyItems.truncated);
        } catch (error) {
          console.log('Info: Nao foi possivel buscar itens em tabelas de proposta:', error.message);
        }
      }

      // Normaliza itens para o formato esperado pelo documento
      servicos = (servicos || []).map(normalizeProposalItem);
      produtos = (produtos || []).map(normalizeProposalItem);

      if (isDevelopment && itensTruncados) {
        console.log(
          `Warn: Itens truncados para proposta ${proposta.id} (limite=${itensLimit}). Ajuste PROPOSAL_ITEMS_LIMIT ou use ?itensLimite=`
        );
      }

      return {
        ...proposta,
        itens: {
          servicos,
          produtos,
        },
        itens_truncados: itensTruncados || undefined,
        itens_fontes: isDevelopment ? itensFontes : undefined,
      };
    });

    if (!data) {
      res.status(404).json({ success: false, message: 'Proposta nao encontrada' });
      return;
    }

    res.json({ success: true, data });
  } catch (error) {
    console.error('Erro em /api/propostas/:id:', error.message);
    sendError(res, 500, 'Erro ao buscar proposta', error);
  }
});

app.get('/api/propostas/:id/documento', async (req, res) => {
  try {
    const itensLimit = clampInt(req.query.itensLimite, {
      min: 50,
      max: 10000,
      fallback: PROPOSAL_ITEMS_LIMIT,
    });

    const proposta = await withConnection(async (connection) =>
      loadProposalDetail(connection, req.params.id, { itensLimit })
    );

    if (!proposta) {
      res.status(404).json({ success: false, message: 'Proposta nao encontrada' });
      return;
    }

    const templatePath = path.join(__dirname, 'public', 'proposta-documento-embed.html');
    const [template, logoPng] = await Promise.all([
      readFile(templatePath, 'utf8'),
      readFile(path.join(__dirname, 'public', 'images', 'logo-empresa.png')),
    ]);

    const logoDataUri = `data:image/png;base64,${logoPng.toString('base64')}`;

    const propostaJson = JSON.stringify(proposta).replace(/</g, '\\u003c');
    const html = template
      .replaceAll('src="images/logo-empresa.png"', `src="${logoDataUri}"`)
      .replace(
        '/*__PROPOSTA_EMBED__*/',
        `window.__PROPOSTA_EMBED__ = ${propostaJson};`
      );

    const filename = proposta.numero_proposta
      ? `proposta-${proposta.numero_proposta}.html`
      : `proposta-${proposta.id}.html`;

    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(html);
  } catch (error) {
    console.error('Erro em /api/propostas/:id/documento:', error.message);
    sendError(res, 500, 'Erro ao gerar documento da proposta', error);
  }
});

app.get('/api/propostas/:id/pdf', async (req, res) => {
  try {
    const pdf = await withConnection(async (connection) => {
      const coercePdfBuffer = (value) => {
        if (!value) return null;

        if (Buffer.isBuffer(value)) {
          if (value.slice(0, 4).toString('utf8') === '%PDF') {
            return value;
          }

          const prefix = value.slice(0, 10).toString('utf8').trim();
          if (/^JVBERi0/.test(prefix)) {
            const buf = Buffer.from(value.toString('utf8').trim(), 'base64');
            if (buf.slice(0, 4).toString('utf8') === '%PDF') {
              return buf;
            }
          }

          return null;
        }

        if (typeof value === 'string') {
          const trimmed = value.trim();
          if (/^[A-Za-z0-9+/=\r\n]+$/.test(trimmed) && trimmed.length > 200) {
            const buf = Buffer.from(trimmed, 'base64');
            if (buf.slice(0, 4).toString('utf8') === '%PDF') {
              return buf;
            }
          }
        }

        return null;
      };

      // (servicecore) PDFs de proposta geralmente ficam em anexo.imagem, vinculados por anexo.chave = proposta(proposta UUID)
      try {
        const [proposalInfoRows] = await connection.query(
          `SELECT cod_proposta as numero_proposta FROM proposta WHERE proposta = ? LIMIT 1`,
          [req.params.id]
        );
        const numeroProposta = proposalInfoRows?.[0]?.numero_proposta ?? null;

        const [byKeyRows] = await connection.query(
          `
            SELECT imagem as file
            FROM anexo
            WHERE chave = ? AND tipo = 'pdf'
            ORDER BY versao DESC, dt_cad DESC
            LIMIT 1
          `,
          [req.params.id]
        );
        const pdfByKey = coercePdfBuffer(byKeyRows?.[0]?.file);
        if (pdfByKey) return pdfByKey;

        if (numeroProposta) {
          const [byCodeRows] = await connection.query(
            `
              SELECT imagem as file
              FROM anexo
              WHERE codigo = ? AND tipo = 'pdf'
              ORDER BY versao DESC, dt_cad DESC
              LIMIT 1
            `,
            [numeroProposta]
          );
          const pdfByCode = coercePdfBuffer(byCodeRows?.[0]?.file);
          if (pdfByCode) return pdfByCode;
        }
      } catch (e) {
        // Ignora e segue para busca generica
      }

      const [candidates] = await connection.query(
        `
          SELECT table_name as tableName, column_name as columnName
          FROM information_schema.columns
          WHERE table_schema = DATABASE()
            AND (
              column_name LIKE '%pdf%'
              OR column_name LIKE '%arquivo%'
              OR column_name LIKE '%anexo%'
              OR column_name = 'imagem'
            )
          LIMIT 50
        `
      );

      for (const candidate of candidates || []) {
        try {
          const columns = await loadTableColumns(connection, candidate.tableName);
          const foreignKey = pickFirstColumn(columns, [
            'proposta',
            'proposta_id',
            'id_proposta',
            'proposta_fk',
            'idproposta',
            'chave',
          ]);
          if (!foreignKey) continue;

          const orderBy = pickFirstColumn(columns, [
            'dt_alt',
            'dt_cad',
            'data',
            'created_at',
            'updated_at',
            'id',
          ]);

          const sql = `
            SELECT ${escapeIdentifier(candidate.columnName)} as file
            FROM ${escapeIdentifier(candidate.tableName)}
            WHERE ${escapeIdentifier(foreignKey)} = ?
            ${orderBy ? `ORDER BY ${escapeIdentifier(orderBy)} DESC` : ''}
            LIMIT 1
          `;

          const [rows] = await connection.query(sql, [req.params.id]);
          const file = rows?.[0]?.file;
          if (!file) continue;

          const buf = coercePdfBuffer(file);
          if (buf) return buf;
        } catch (error) {
          // Ignora e tenta proximo candidato
        }
      }

      return null;
    });

    if (!pdf) {
      res.status(404).json({ success: false, message: 'PDF da proposta nao encontrado no banco' });
      return;
    }

    const download = String(req.query.download || '').toLowerCase();
    const wantsDownload = download === '1' || download === 'true' || download === 'yes' || download === 'on';

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader(
      'Content-Disposition',
      `${wantsDownload ? 'attachment' : 'inline'}; filename="proposta-${req.params.id}.pdf"`
    );
    res.send(pdf);
  } catch (error) {
    console.error('Erro em /api/propostas/:id/pdf:', error.message);
    sendError(res, 500, 'Erro ao buscar PDF da proposta', error);
  }
});

app.post('/api/propostas', async (req, res) => {
  try {
    const {
      cliente_id: clienteId,
      tecnico_id: tecnicoId,
      data_proposta: dataProposta,
      descricao = '',
      valor_total: valorTotal,
      status = 'EM ABERTO',
      observacoes = '',
      data_validade: dataValidade,
    } = req.body || {};

    if (!clienteId) {
      res.status(400).json({ success: false, message: 'Cliente e obrigatorio para criar proposta' });
      return;
    }

    const legacyStatus = mapProposalBusinessToLegacy(status);
    if (!legacyStatus) {
      res.status(400).json({ success: false, message: 'Status de proposta invalido' });
      return;
    }

    const created = await withConnection(async (connection) => {
      const defaults = await getLatestProposalDefaults(connection);
      if (!defaults) {
        throw new Error('Nao foi possivel obter defaults da tabela proposta');
      }

      const clientName = await getClientNameById(connection, clienteId);
      if (!clientName) {
        throw new Error('Cliente informado nao foi encontrado');
      }

      const responsibleId = tecnicoId || defaults.usuario;
      const responsibleName = responsibleId ? await getUserNameById(connection, responsibleId) : null;
      const proposalId = randomUUID().toUpperCase();
      const proposalCode = await getNextProposalCode(connection);
      const now = new Date();

      await connection.query(
        `
          INSERT INTO proposta (
            proposta, revendedor, usuario, usuario_nome, cod_proposta, dt_proposta,
            tipo, modelo, cliente, cliente_nome, sit, vl_total, obs, data01,
            dt_cad, usuario_cad, dt_alt, usuario_alt, consultor_interno,
            dt_envio, fl_aceite, dt_aceite
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `,
        [
          proposalId,
          defaults.revendedor,
          responsibleId,
          responsibleName,
          proposalCode,
          dataProposta || now,
          defaults.tipo,
          defaults.modelo,
          clienteId,
          clientName,
          legacyStatus.sit,
          Number(valorTotal) || 0,
          observacoes || descricao || '',
          dataValidade || null,
          now,
          responsibleId || defaults.usuario_cad,
          now,
          responsibleId || defaults.usuario_cad,
          tecnicoId || null,
          legacyStatus.defineEnvio ? now : null,
          legacyStatus.flAceite,
          legacyStatus.defineAceite ? now : null,
        ]
      );

      return proposalId;
    });

    res.status(201).json({ success: true, id: created });
  } catch (error) {
    console.error('Erro em POST /api/propostas:', error.message);
    sendError(res, 500, 'Erro ao criar proposta', error);
  }
});

app.put('/api/propostas/:id', async (req, res) => {
  try {
    const {
      cliente_id: clienteId,
      tecnico_id: tecnicoId,
      data_proposta: dataProposta,
      descricao = '',
      valor_total: valorTotal,
      status = 'EM ABERTO',
      observacoes = '',
      data_validade: dataValidade,
    } = req.body || {};

    const legacyStatus = mapProposalBusinessToLegacy(status);
    if (!legacyStatus) {
      res.status(400).json({ success: false, message: 'Status de proposta invalido' });
      return;
    }

    const updated = await withConnection(async (connection) => {
      const [existingRows] = await connection.query(
        'SELECT proposta, cliente, usuario, usuario_cad, dt_envio, dt_aceite FROM proposta WHERE proposta = ? LIMIT 1',
        [req.params.id]
      );

      const existing = existingRows[0];
      if (!existing) {
        return false;
      }

      const resolvedClientId = clienteId || existing.cliente;
      const clientName = await getClientNameById(connection, resolvedClientId);
      if (!clientName) {
        throw new Error('Cliente informado nao foi encontrado');
      }

      const responsibleId = tecnicoId || existing.usuario;
      const responsibleName = responsibleId ? await getUserNameById(connection, responsibleId) : null;
      const now = new Date();

      await connection.query(
        `
          UPDATE proposta
          SET
            usuario = ?,
            usuario_nome = ?,
            dt_proposta = ?,
            cliente = ?,
            cliente_nome = ?,
            sit = ?,
            vl_total = ?,
            obs = ?,
            data01 = ?,
            dt_alt = ?,
            usuario_alt = ?,
            consultor_interno = ?,
            dt_envio = ?,
            fl_aceite = ?,
            dt_aceite = ?
          WHERE proposta = ?
        `,
        [
          responsibleId,
          responsibleName,
          dataProposta || now,
          resolvedClientId,
          clientName,
          legacyStatus.sit,
          Number(valorTotal) || 0,
          observacoes || descricao || '',
          dataValidade || null,
          now,
          responsibleId || existing.usuario_cad,
          tecnicoId || null,
          legacyStatus.defineEnvio ? existing.dt_envio || now : null,
          legacyStatus.flAceite,
          legacyStatus.defineAceite ? existing.dt_aceite || now : null,
          req.params.id,
        ]
      );

      return true;
    });

    if (!updated) {
      res.status(404).json({ success: false, message: 'Proposta nao encontrada' });
      return;
    }

    res.json({ success: true });
  } catch (error) {
    console.error('Erro em PUT /api/propostas/:id:', error.message);
    sendError(res, 500, 'Erro ao atualizar proposta', error);
  }
});

app.post('/api/propostas/:id/gerar-os', async (req, res) => {
  try {
    const created = await withConnection(async (connection) => {
      const [proposalRows] = await connection.query(
        `
          SELECT
            p.*,
            ${getProposalStatusCase('p')} as status_negocio,
            ${getProposalResponsibleSql('p')} as responsavel_id
          FROM proposta p
          WHERE p.proposta = ?
          LIMIT 1
        `,
        [req.params.id]
      );

      const proposal = proposalRows[0];
      if (!proposal) {
        return { error: { status: 404, message: 'Proposta nao encontrada' } };
      }

      if (proposal.status_negocio !== 'APROVADA') {
        return { error: { status: 400, message: 'Somente propostas aprovadas podem gerar OS' } };
      }

      if (proposal.ordem_servico) {
        return { error: { status: 400, message: 'Esta proposta ja possui uma OS vinculada' } };
      }

      const orderDefaults = await getLatestOrderDefaults(connection);
      if (!orderDefaults) {
        throw new Error('Nao foi possivel obter defaults da tabela ordem_servico');
      }

      const orderId = randomUUID().toUpperCase();
      const orderCode = await getNextOrderCode(connection);
      const now = new Date();
      const createdBy = proposal.usuario || orderDefaults.usuario || orderDefaults.usuario_cad;
      const executantId = proposal.consultor_interno || null;

      await connection.beginTransaction();

      try {
        await connection.query(
          `
            INSERT INTO ordem_servico (
              ordem_servico, revendedor, cliente, cod_os, tipo, dt_os,
              usuario, proposta, sit, serv_solicitado, usuario_tec,
              dt_cad, usuario_cad, dt_alt, usuario_alt, vl_total
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          `,
          [
            orderId,
            proposal.revendedor || orderDefaults.revendedor,
            proposal.cliente,
            orderCode,
            orderDefaults.tipo,
            now,
            createdBy,
            proposal.proposta,
            'A',
            proposal.obs || proposal.andamento || '',
            executantId,
            now,
            createdBy,
            now,
            createdBy,
            0,
          ]
        );

        const itensCopiados = await copyProposalItemsToOrder(connection, {
          proposal,
          orderId,
          createdBy,
          now,
        });

        await connection.query(
          'UPDATE proposta SET ordem_servico = ?, dt_alt = ?, usuario_alt = ? WHERE proposta = ?',
          [orderId, now, createdBy, proposal.proposta]
        );

        await connection.commit();

        return {
          id: orderId,
          numero_os: orderCode,
          itens_copiados: itensCopiados,
        };
      } catch (error) {
        await connection.rollback();
        throw error;
      }
    });

    if (created?.error) {
      res.status(created.error.status).json({ success: false, message: created.error.message });
      return;
    }

    res.status(201).json({ success: true, data: created });
  } catch (error) {
    console.error('Erro em POST /api/propostas/:id/gerar-os:', error.message);
    sendError(res, 500, 'Erro ao gerar ordem de servico a partir da proposta', error);
  }
});

app.get('/api/resumo', async (req, res) => {
  try {
    const data = await withConnection(async (connection) => {
      const [result] = await connection.query(`
        SELECT
          COUNT(*) as total_os,
          SUM(CASE WHEN sit = 'A' THEN 1 ELSE 0 END) as abertas,
          SUM(CASE WHEN sit = 'E' THEN 1 ELSE 0 END) as em_andamento,
          SUM(CASE WHEN sit = 'F' THEN 1 ELSE 0 END) as concluidas,
          SUM(CASE WHEN sit = 'C' THEN 1 ELSE 0 END) as canceladas
        FROM ordem_servico
      `);

      return result[0];
    });

    res.json({
      success: true,
      data,
    });
  } catch (error) {
    console.error('Erro em /api/resumo:', error.message);
    sendError(res, 500, 'Erro ao buscar resumo', error);
  }
});

const formatCurrencyBR = (value) =>
  new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(Number(value) || 0);

const formatDateBR = (value) => {
  if (!value) return '-';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '-' : date.toLocaleDateString('pt-BR');
};

const escapeHtmlValue = (value) =>
  String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

const getOrderStatusLabel = (status) => ({
  A: 'Aberta',
  E: 'Em Andamento',
  F: 'Concluida',
  C: 'Cancelada',
}[status] || status || '-');

const loadOrderDetail = async (connection, orderId) => {
  const [rows] = await connection.query(
    `
      SELECT
        os.ordem_servico as id,
        os.cod_os as numero_os,
        os.proposta as proposta_id,
        p.cod_proposta as numero_proposta,
        os.dt_os as data_abertura,
        os.dt_inicio as data_agendada,
        os.dt_termino as data_termino,
        os.dt_sit as data_status,
        os.sit as status,
        os.serv_solicitado as descricao,
        os.serv_executado,
        os.contato_fin,
        COALESCE(u.nome, 'Tecnico nao informado') as tecnico_nome,
        COALESCE(c.nome, 'Cliente nao informado') as cliente_nome,
        ROUND(${ORDER_EFFECTIVE_VALUE_SQL}, 2) as valor_total,
        COALESCE(os.vl_total, 0) as valor_os,
        COALESCE(os_serv.valor_servicos, 0) as valor_servicos,
        COALESCE(os_prod.valor_produtos, 0) as valor_produtos,
        COALESCE(os_prop.vl_total, 0) as valor_proposta
      FROM ordem_servico os
      LEFT JOIN usuario u ON os.usuario_tec = u.usuario
      LEFT JOIN cliente c ON os.cliente = c.cliente
      LEFT JOIN proposta p ON p.proposta = os.proposta
      ${ORDER_SERVICE_SUM_JOIN}
      ${ORDER_PRODUCT_SUM_JOIN}
      ${ORDER_PROPOSAL_JOIN}
      ${ORDER_PROPOSAL_COUNT_JOIN}
      WHERE os.ordem_servico = ?
      LIMIT 1
    `,
    [orderId]
  );

  if (!rows[0]) return null;

  const [produtosRows] = await connection.query(
    `SELECT * FROM ordem_servico_produto WHERE ordem_servico = ? ORDER BY descricao ASC`,
    [orderId]
  );
  const [servicosRows] = await connection.query(
    `SELECT * FROM ordem_servico_servico WHERE ordem_servico = ? ORDER BY descricao ASC`,
    [orderId]
  );

  let produtos = (produtosRows || []).map(normalizeProposalItem);
  let servicos = (servicosRows || []).map(normalizeProposalItem);

  if (rows[0].proposta_id && produtos.length === 0 && servicos.length === 0) {
    const proposalItems = await loadProposalItems(connection, rows[0].proposta_id);
    produtos = proposalItems.produtos;
    servicos = proposalItems.servicos;
  }

  return {
    ...rows[0],
    valor_total: 0,
    valor_os: 0,
    valor_servicos: 0,
    valor_produtos: 0,
    itens: {
      produtos: produtos.map(withoutOrderItemValues),
      servicos: servicos.map(withoutOrderItemValues),
    },
  };
};

const renderOrderItemsRows = (items) => {
  if (!items || !items.length) {
    return '<tr><td colspan="2" style="text-align:center;color:#607282;">Nenhum item cadastrado.</td></tr>';
  }

  return items
    .map(
      (item) => `
        <tr>
          <td>${escapeHtmlValue(item.descricao || '-')}</td>
          <td style="text-align:right;">${Number(item.quantidade || 0).toFixed(2)}</td>
        </tr>
      `
    )
    .join('');
};

const renderOrderDocumentHtml = (order) => `
<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8">
  <title>OS ${escapeHtmlValue(order.numero_os || '')} - NexoLabs</title>
  <style>
    body{font-family:Arial,sans-serif;margin:0;background:#f4f7fa;color:#17384d}
    .doc{max-width:980px;margin:28px auto;background:#fff;border:1px solid #dfe7ee;border-radius:12px;overflow:hidden;box-shadow:0 18px 42px rgba(23,56,77,.14)}
    header{display:flex;justify-content:space-between;gap:24px;padding:30px 34px;border-bottom:1px solid rgba(255,255,255,.18);background:linear-gradient(135deg,#17384d 0%,#1f7a8c 64%,#2fb95d 100%);color:#fff}
    h1{margin:0 0 6px;font-size:26px}.muted{color:rgba(255,255,255,.82);margin:2px 0}.right{text-align:right}.right p{color:rgba(255,255,255,.82)}.right strong{color:#fff}
    main{padding:28px 32px;display:grid;gap:24px}h2{font-size:15px;text-transform:uppercase;letter-spacing:.06em;margin:0 0 12px}
    .grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}.field{border:1px solid #e5edf2;border-radius:8px;padding:12px;background:#fbfcfd}
    .field span{display:block;color:#607282;font-size:11px;font-weight:700;text-transform:uppercase;margin-bottom:6px}.field strong,.field p{margin:0;line-height:1.45}
    table{width:100%;border-collapse:collapse;font-size:13px}th,td{border:1px solid #e4ebf1;padding:10px;text-align:left}th{background:#f5f8fa;font-size:11px;text-transform:uppercase}.tr{text-align:right}
  </style>
</head>
<body>
  <div class="doc">
    <header>
      <div><h1>Ordem de Servico</h1><p class="muted">Documento operacional NexoLabs</p></div>
      <div class="right">
        <p><strong>OS:</strong> ${escapeHtmlValue(order.numero_os || '-')}</p>
        <p><strong>Proposta:</strong> ${escapeHtmlValue(order.numero_proposta || '-')}</p>
        <p><strong>Status:</strong> ${escapeHtmlValue(getOrderStatusLabel(order.status))}</p>
      </div>
    </header>
    <main>
      <section>
        <h2>Dados Gerais</h2>
        <div class="grid">
          <div class="field"><span>Cliente</span><strong>${escapeHtmlValue(order.cliente_nome || '-')}</strong></div>
          <div class="field"><span>Tecnico</span><strong>${escapeHtmlValue(order.tecnico_nome || '-')}</strong></div>
          <div class="field"><span>Data de Abertura</span><strong>${formatDateBR(order.data_abertura)}</strong></div>
          <div class="field"><span>Data Agendada/Inicio</span><strong>${formatDateBR(order.data_agendada)}</strong></div>
        </div>
      </section>
      <section><h2>Servico Solicitado</h2><div class="field"><p>${escapeHtmlValue(order.descricao || 'Sem descricao informada.')}</p></div></section>
      <section><h2>Servico Executado</h2><div class="field"><p>${escapeHtmlValue(order.serv_executado || 'Sem execucao registrada.')}</p></div></section>
      <section><h2>Produtos</h2><table><thead><tr><th>Descricao</th><th class="tr">Qtd</th></tr></thead><tbody>${renderOrderItemsRows(order.itens?.produtos)}</tbody></table></section>
      <section><h2>Servicos</h2><table><thead><tr><th>Descricao</th><th class="tr">Qtd</th></tr></thead><tbody>${renderOrderItemsRows(order.itens?.servicos)}</tbody></table></section>
    </main>
  </div>
</body>
</html>
`;

app.get('/api/os', async (req, res) => {
  try {
    const {
      tecnico,
      cliente,
      status,
      propostaNumero,
      dataInicio,
      dataFim,
      pagina = 1,
      limite = 10,
    } = req.query;
    const nPagina = Math.max(1, parseInt(pagina, 10) || 1);
    const nLimite = Math.min(Math.max(1, parseInt(limite, 10) || 10), 100);
    const offset = (nPagina - 1) * nLimite;

    const whereConditions = [];
    const params = [];

    if (typeof tecnico === 'string' && tecnico.trim() !== '') {
      whereConditions.push('os.usuario_tec = ?');
      params.push(tecnico.trim());
    }

    if (typeof cliente === 'string' && cliente.trim() !== '') {
      whereConditions.push('os.cliente = ?');
      params.push(cliente.trim());
    }

    if (typeof status === 'string' && status.trim() !== '') {
      whereConditions.push('os.sit = ?');
      params.push(status.trim());
    }

    if (typeof propostaNumero === 'string' && propostaNumero.trim() !== '') {
      whereConditions.push('CAST(p.cod_proposta AS CHAR) LIKE ?');
      params.push(`%${propostaNumero.trim()}%`);
    }

    if (typeof dataInicio === 'string' && dataInicio.trim() !== '') {
      whereConditions.push('os.dt_os >= ?');
      params.push(`${dataInicio.trim()} 00:00:00`);
    }

    if (typeof dataFim === 'string' && dataFim.trim() !== '') {
      whereConditions.push('os.dt_os < DATE_ADD(?, INTERVAL 1 DAY)');
      params.push(dataFim.trim());
    }

    const whereClause = whereConditions.length > 0 ? ` WHERE ${whereConditions.join(' AND ')}` : '';

    const data = await withConnection(async (connection) => {
      const [countResult] = await connection.query(
        `
          SELECT COUNT(*) as total
          FROM ordem_servico os
          LEFT JOIN proposta p ON p.proposta = os.proposta
          ${whereClause}
        `,
        params
      );

      const [rows] = await connection.query(
        `SELECT
          os.ordem_servico as id,
          os.cod_os as numero_os,
          os.proposta as proposta_id,
          p.cod_proposta as numero_proposta,
          os.dt_os as data_abertura,
          os.dt_inicio as data_agendada,
          os.sit as status,
          os.serv_solicitado as descricao,
          u.nome as tecnico_nome,
          c.nome as cliente_nome,
          os.contato_fin,
          os.serv_executado
        FROM ordem_servico os
        LEFT JOIN usuario u ON os.usuario_tec = u.usuario
        LEFT JOIN cliente c ON os.cliente = c.cliente
        LEFT JOIN proposta p ON p.proposta = os.proposta
        ${whereClause}
        ORDER BY os.dt_os DESC
        LIMIT ? OFFSET ?`,
        [...params, nLimite, offset]
      );

      return {
        rows,
        total: countResult[0].total,
      };
    });

    res.json({
      success: true,
      data: data.rows,
      paginacao: {
        pagina: nPagina,
        limite: nLimite,
        total: data.total,
        totalPaginas: Math.ceil(data.total / nLimite),
      },
    });
  } catch (error) {
    console.error('Erro em /api/os:', error.message);
    sendError(res, 500, 'Erro ao buscar ordens de servico', error);
  }
});

app.get('/api/os/:id', async (req, res) => {
  try {
    const data = await withConnection((connection) => loadOrderDetail(connection, req.params.id));

    if (!data) {
      res.status(404).json({ success: false, message: 'Ordem de servico nao encontrada' });
      return;
    }

    res.json({ success: true, data });
  } catch (error) {
    console.error('Erro em /api/os/:id:', error.message);
    sendError(res, 500, 'Erro ao buscar ordem de servico', error);
  }
});

app.get('/api/os/:id/documento', async (req, res) => {
  try {
    const data = await withConnection((connection) => loadOrderDetail(connection, req.params.id));

    if (!data) {
      res.status(404).json({ success: false, message: 'Ordem de servico nao encontrada' });
      return;
    }

    const filename = `os-${data.numero_os || data.id}.html`.replace(/[^\w.-]+/g, '-');
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(renderOrderDocumentHtml(data));
  } catch (error) {
    console.error('Erro em /api/os/:id/documento:', error.message);
    sendError(res, 500, 'Erro ao gerar documento da OS', error);
  }
});

app.get('/api/dashboard/propostas/status', async (req, res) => {
  try {
    const { clause, params } = buildProposalFilters(req.query, 'p');

    const data = await withConnection(async (connection) => {
      const [rows] = await connection.query(
        `
          SELECT
            ${getProposalStatusCase('p')} as status,
            COUNT(*) as total,
            ROUND(SUM(COALESCE(p.vl_total, 0)), 2) as valor_total
          FROM proposta p
          ${clause}
          GROUP BY ${getProposalStatusCase('p')}
          ORDER BY total DESC
        `,
        params
      );

      return rows;
    });

    res.json({ success: true, data });
  } catch (error) {
    console.error('Erro em /api/dashboard/propostas/status:', error.message);
    sendError(res, 500, 'Erro ao processar status de propostas', error);
  }
});

app.get('/api/dashboard/propostas/clientes', async (req, res) => {
  try {
    const { clause, params } = buildProposalFilters(req.query, 'p');

    const data = await withConnection(async (connection) => {
      const [rows] = await connection.query(
        `
          SELECT
            COALESCE(c.nome, p.cliente_nome, 'Cliente nao informado') as cliente,
            COUNT(*) as total_propostas,
            ROUND(SUM(COALESCE(p.vl_total, 0)), 2) as valor_total
          FROM proposta p
          LEFT JOIN cliente c ON c.cliente = p.cliente
          ${clause}
          GROUP BY p.cliente, COALESCE(c.nome, p.cliente_nome, 'Cliente nao informado')
          ORDER BY valor_total DESC, total_propostas DESC
          LIMIT 8
        `,
        params
      );

      return rows;
    });

    res.json({ success: true, data });
  } catch (error) {
    console.error('Erro em /api/dashboard/propostas/clientes:', error.message);
    sendError(res, 500, 'Erro ao processar clientes de propostas', error);
  }
});

app.get('/api/dashboard/propostas/tecnicos', async (req, res) => {
  try {
    const { clause, params } = buildProposalFilters(req.query, 'p');

    const data = await withConnection(async (connection) => {
      const [rows] = await connection.query(
        `
          SELECT
            COALESCE(u.nome, p.usuario_nome, 'Responsavel nao informado') as tecnico,
            COUNT(*) as total_propostas,
            ROUND(SUM(COALESCE(p.vl_total, 0)), 2) as valor_total
          FROM proposta p
          LEFT JOIN usuario u ON u.usuario = ${getProposalResponsibleSql('p')}
          ${clause}
          GROUP BY ${getProposalResponsibleSql('p')}, COALESCE(u.nome, p.usuario_nome, 'Responsavel nao informado')
          ORDER BY valor_total DESC, total_propostas DESC
          LIMIT 8
        `,
        params
      );

      return rows;
    });

    res.json({ success: true, data });
  } catch (error) {
    console.error('Erro em /api/dashboard/propostas/tecnicos:', error.message);
    sendError(res, 500, 'Erro ao processar responsaveis de propostas', error);
  }
});

app.get('/api/dashboard/propostas/periodo', async (req, res) => {
  try {
    // Para grÃ¡ficos de perÃ­odo (histÃ³rico), sempre retornar os Ãºltimos 12 meses
    // Ignorar filtro de mÃªs especÃ­fico (mes) pois nÃ£o faz sentido para histÃ³rico
    const dataInicio = typeof req.query.dataInicio === 'string' ? req.query.dataInicio.trim() : '';
    const dataFim = typeof req.query.dataFim === 'string' ? req.query.dataFim.trim() : '';
    
    let clause = '';
    let params = [];
    const referenceDateSql = getProposalReferenceDateSql('p');
    
    if (dataInicio && dataFim) {
      clause = ` WHERE ${referenceDateSql} >= ? AND ${referenceDateSql} < DATE_ADD(?, INTERVAL 1 DAY)`;
      params = [`${dataInicio} 00:00:00`, dataFim];
    }

    const data = await withConnection(async (connection) => {
      const [rows] = await connection.query(
        `
          SELECT *
          FROM (
            SELECT
              DATE_FORMAT(${referenceDateSql}, '%Y-%m') as periodo,
              DATE_FORMAT(${referenceDateSql}, '%m/%Y') as periodo_label,
              COUNT(*) as total,
              ROUND(SUM(COALESCE(p.vl_total, 0)), 2) as valor_total
            FROM proposta p
            ${clause}
            GROUP BY DATE_FORMAT(${referenceDateSql}, '%Y-%m'), DATE_FORMAT(${referenceDateSql}, '%m/%Y')
            ORDER BY periodo DESC
            LIMIT 12
          ) periodo_recente
          ORDER BY periodo ASC
        `,
        params
      );

      return rows;
    });

    res.json({ success: true, data });
  } catch (error) {
    console.error('Erro em /api/dashboard/propostas/periodo:', error.message);
    sendError(res, 500, 'Erro ao processar periodo de propostas', error);
  }
});

app.get('/api/dashboard/os/status', async (req, res) => {
  try {
    const { clause, params } = buildDateFilter(req.query, 'os.dt_os');

    const data = await withConnection(async (connection) => {
      const [rows] = await connection.query(
        `
          SELECT
            ${ORDER_STATUS_LABEL_SQL} as status,
            COUNT(*) as total,
            ROUND(SUM(${ORDER_EFFECTIVE_VALUE_SQL}), 2) as valor_total
          FROM ordem_servico os
          ${ORDER_SERVICE_SUM_JOIN}
          ${ORDER_PRODUCT_SUM_JOIN}
          ${ORDER_PROPOSAL_JOIN}
          ${ORDER_PROPOSAL_COUNT_JOIN}
          ${clause}
          GROUP BY ${ORDER_STATUS_LABEL_SQL}
          ORDER BY total DESC
        `,
        params
      );

      return rows;
    });

    res.json({ success: true, data });
  } catch (error) {
    console.error('Erro em /api/dashboard/os/status:', error.message);
    sendError(res, 500, 'Erro ao processar status das OS', error);
  }
});

app.get('/api/dashboard/os/tecnicos', async (req, res) => {
  try {
    const { clause, params } = buildDateFilter(req.query, 'os.dt_os');

    const data = await withConnection(async (connection) => {
      const [rows] = await connection.query(
        `
          SELECT
            COALESCE(u.nome, 'Tecnico nao informado') as tecnico,
            COUNT(*) as total_os,
            SUM(CASE WHEN os.sit = 'F' THEN 1 ELSE 0 END) as concluidas,
            ROUND(SUM(${ORDER_EFFECTIVE_VALUE_SQL}), 2) as valor_total
          FROM ordem_servico os
          LEFT JOIN usuario u ON u.usuario = os.usuario_tec
          ${ORDER_SERVICE_SUM_JOIN}
          ${ORDER_PRODUCT_SUM_JOIN}
          ${ORDER_PROPOSAL_JOIN}
          ${ORDER_PROPOSAL_COUNT_JOIN}
          ${clause}
          GROUP BY os.usuario_tec, COALESCE(u.nome, 'Tecnico nao informado')
          ORDER BY valor_total DESC, total_os DESC
          LIMIT 8
        `,
        params
      );

      return rows;
    });

    res.json({ success: true, data });
  } catch (error) {
    console.error('Erro em /api/dashboard/os/tecnicos:', error.message);
    sendError(res, 500, 'Erro ao processar tecnicos das OS', error);
  }
});

app.get('/api/dashboard/os/clientes', async (req, res) => {
  try {
    const { clause, params } = buildDateFilter(req.query, 'os.dt_os');

    const data = await withConnection(async (connection) => {
      const [rows] = await connection.query(
        `
          SELECT
            COALESCE(c.nome, 'Cliente nao informado') as cliente,
            COUNT(*) as total_os,
            ROUND(SUM(${ORDER_EFFECTIVE_VALUE_SQL}), 2) as valor_total
          FROM ordem_servico os
          LEFT JOIN cliente c ON c.cliente = os.cliente
          ${ORDER_SERVICE_SUM_JOIN}
          ${ORDER_PRODUCT_SUM_JOIN}
          ${ORDER_PROPOSAL_JOIN}
          ${ORDER_PROPOSAL_COUNT_JOIN}
          ${clause}
          GROUP BY os.cliente, COALESCE(c.nome, 'Cliente nao informado')
          ORDER BY valor_total DESC, total_os DESC
          LIMIT 8
        `,
        params
      );

      return rows;
    });

    res.json({ success: true, data });
  } catch (error) {
    console.error('Erro em /api/dashboard/os/clientes:', error.message);
    sendError(res, 500, 'Erro ao processar clientes das OS', error);
  }
});

app.get('/api/dashboard/os/periodo', async (req, res) => {
  try {
    // Para grÃ¡ficos de perÃ­odo (histÃ³rico), sempre retornar os Ãºltimos 12 meses
    // Ignorar filtro de mÃªs especÃ­fico (mes) pois nÃ£o faz sentido para histÃ³rico
    const dataInicio = typeof req.query.dataInicio === 'string' ? req.query.dataInicio.trim() : '';
    const dataFim = typeof req.query.dataFim === 'string' ? req.query.dataFim.trim() : '';
    
    let clause = '';
    let params = [];
    
    if (dataInicio && dataFim) {
      clause = ` WHERE os.dt_os >= ? AND os.dt_os < DATE_ADD(?, INTERVAL 1 DAY)`;
      params = [`${dataInicio} 00:00:00`, dataFim];
    }

    const data = await withConnection(async (connection) => {
      const [rows] = await connection.query(
        `
          SELECT *
          FROM (
            SELECT
              DATE_FORMAT(os.dt_os, '%Y-%m') as periodo,
              DATE_FORMAT(os.dt_os, '%m/%Y') as periodo_label,
              COUNT(*) as total,
              SUM(CASE WHEN os.sit = 'F' THEN 1 ELSE 0 END) as concluidas,
              ROUND(SUM(${ORDER_EFFECTIVE_VALUE_SQL}), 2) as valor_total
            FROM ordem_servico os
            ${ORDER_SERVICE_SUM_JOIN}
            ${ORDER_PRODUCT_SUM_JOIN}
            ${ORDER_PROPOSAL_JOIN}
            ${ORDER_PROPOSAL_COUNT_JOIN}
            ${clause}
            GROUP BY DATE_FORMAT(os.dt_os, '%Y-%m'), DATE_FORMAT(os.dt_os, '%m/%Y')
            ORDER BY periodo DESC
            LIMIT 12
          ) periodo_recente
          ORDER BY periodo ASC
        `,
        params
      );

      return rows;
    });

    res.json({ success: true, data });
  } catch (error) {
    console.error('Erro em /api/dashboard/os/periodo:', error.message);
    sendError(res, 500, 'Erro ao processar periodo das OS', error);
  }
});

app.get('/api/dashboard/status', async (req, res) => {
  try {
    const { clause, params } = buildDateFilter(req.query);

    const data = await withConnection(async (connection) => {
      const [result] = await connection.query(
        `
          SELECT
            CASE os.sit
              WHEN 'A' THEN 'Aberta'
              WHEN 'E' THEN 'Em Andamento'
              WHEN 'F' THEN 'Concluida'
              WHEN 'C' THEN 'Cancelada'
              ELSE os.sit
            END as status,
            COUNT(*) as total,
            ROUND(SUM(${ORDER_EFFECTIVE_VALUE_SQL}), 2) as valor_total
          FROM ordem_servico os
          ${ORDER_SERVICE_SUM_JOIN}
          ${ORDER_PRODUCT_SUM_JOIN}
          ${ORDER_PROPOSAL_JOIN}
          ${ORDER_PROPOSAL_COUNT_JOIN}
          ${clause.replace(/dt_os/g, 'os.dt_os')}
          GROUP BY os.sit
          ORDER BY total DESC
        `,
        params
      );

      return result;
    });

    res.json({ success: true, data });
  } catch (error) {
    console.error('Erro em /api/dashboard/status:', error.message);
    sendError(res, 500, 'Erro ao processar dados de status', error);
  }
});

app.get('/api/dashboard/tecnicos', async (req, res) => {
  try {
    const monthFilter = buildDateFilter(req.query, 'os.dt_os');
    const joinConditions = ['u.usuario = os.usuario_tec'];

    if (monthFilter.mode === 'month') {
      joinConditions.push('os.dt_os >= ?');
      joinConditions.push('os.dt_os < DATE_ADD(?, INTERVAL 1 MONTH)');
    } else if (monthFilter.mode === 'range') {
      if (typeof req.query.dataInicio === 'string' && req.query.dataInicio.trim()) {
        joinConditions.push('os.dt_os >= ?');
      }
      if (typeof req.query.dataFim === 'string' && req.query.dataFim.trim()) {
        joinConditions.push('os.dt_os < DATE_ADD(?, INTERVAL 1 DAY)');
      }
    }

    const data = await withConnection(async (connection) => {
      const [result] = await connection.query(
        `
          SELECT
            u.usuario as id,
            u.nome as tecnico,
            COUNT(os.ordem_servico) as total_os,
            SUM(CASE WHEN os.sit = 'F' THEN 1 ELSE 0 END) as concluidas,
            SUM(CASE WHEN os.sit = 'A' THEN 1 ELSE 0 END) as abertas,
            SUM(CASE WHEN os.sit = 'E' THEN 1 ELSE 0 END) as em_andamento,
            ROUND(SUM(CASE WHEN os.sit = 'F' THEN ${ORDER_EFFECTIVE_VALUE_SQL} ELSE 0 END), 2) as valor_concluido,
            ROUND(SUM(${ORDER_EFFECTIVE_VALUE_SQL}), 2) as valor_total
          FROM usuario u
          LEFT JOIN ordem_servico os ON ${joinConditions.join(' AND ')}
          LEFT JOIN (
            SELECT ordem_servico, SUM(COALESCE(valor_total, 0)) as valor_servicos
            FROM ordem_servico_servico
            GROUP BY ordem_servico
          ) os_serv ON os_serv.ordem_servico = os.ordem_servico
          LEFT JOIN (
            SELECT ordem_servico, SUM(COALESCE(valor_total, 0)) as valor_produtos
            FROM ordem_servico_produto
            GROUP BY ordem_servico
          ) os_prod ON os_prod.ordem_servico = os.ordem_servico
          LEFT JOIN proposta os_prop ON os_prop.proposta = os.proposta
          LEFT JOIN (
            SELECT proposta, COUNT(*) as total_os_proposta
            FROM ordem_servico
            WHERE proposta IS NOT NULL
            GROUP BY proposta
          ) os_prop_count ON os_prop_count.proposta = os.proposta
          WHERE u.sit = 'A'
          GROUP BY u.usuario, u.nome
          HAVING COUNT(os.ordem_servico) > 0
          ORDER BY valor_total DESC, total_os DESC
          LIMIT 50
        `,
        monthFilter.params
      );

      return result;
    });

    res.json({ success: true, data });
  } catch (error) {
    console.error('Erro em /api/dashboard/tecnicos:', error.message);
    sendError(res, 500, 'Erro ao processar dados de tecnicos', error);
  }
});

app.get('/api/dashboard/clientes', async (req, res) => {
  try {
    const monthFilter = buildDateFilter(req.query, 'os.dt_os');
    const joinConditions = ['c.cliente = os.cliente'];

    if (monthFilter.mode === 'month') {
      joinConditions.push('os.dt_os >= ?');
      joinConditions.push('os.dt_os < DATE_ADD(?, INTERVAL 1 MONTH)');
    } else if (monthFilter.mode === 'range') {
      if (typeof req.query.dataInicio === 'string' && req.query.dataInicio.trim()) {
        joinConditions.push('os.dt_os >= ?');
      }
      if (typeof req.query.dataFim === 'string' && req.query.dataFim.trim()) {
        joinConditions.push('os.dt_os < DATE_ADD(?, INTERVAL 1 DAY)');
      }
    }

    const data = await withConnection(async (connection) => {
      const [result] = await connection.query(
        `
          SELECT
            c.cliente as id,
            c.nome as cliente,
            COUNT(os.ordem_servico) as total_os,
            SUM(CASE WHEN os.sit = 'F' THEN 1 ELSE 0 END) as concluidas,
            ROUND(SUM(${ORDER_EFFECTIVE_VALUE_SQL}), 2) as valor_total
          FROM cliente c
          LEFT JOIN ordem_servico os ON ${joinConditions.join(' AND ')}
          LEFT JOIN (
            SELECT ordem_servico, SUM(COALESCE(valor_total, 0)) as valor_servicos
            FROM ordem_servico_servico
            GROUP BY ordem_servico
          ) os_serv ON os_serv.ordem_servico = os.ordem_servico
          LEFT JOIN (
            SELECT ordem_servico, SUM(COALESCE(valor_total, 0)) as valor_produtos
            FROM ordem_servico_produto
            GROUP BY ordem_servico
          ) os_prod ON os_prod.ordem_servico = os.ordem_servico
          LEFT JOIN proposta os_prop ON os_prop.proposta = os.proposta
          LEFT JOIN (
            SELECT proposta, COUNT(*) as total_os_proposta
            FROM ordem_servico
            WHERE proposta IS NOT NULL
            GROUP BY proposta
          ) os_prop_count ON os_prop_count.proposta = os.proposta
          WHERE c.sit = 'A'
          GROUP BY c.cliente, c.nome
          HAVING COUNT(os.ordem_servico) > 0
          ORDER BY valor_total DESC, total_os DESC
          LIMIT 30
        `,
        monthFilter.params
      );

      return result;
    });

    res.json({ success: true, data });
  } catch (error) {
    console.error('Erro em /api/dashboard/clientes:', error.message);
    sendError(res, 500, 'Erro ao processar dados de clientes', error);
  }
});

app.get('/api/dashboard/periodo', async (req, res) => {
  try {
    const dateFilter = buildDateFilter(req.query);
    const selectedMonth = getMonthRange(req.query.mes);
    const referenceDate = selectedMonth ? `${selectedMonth.start} 00:00:00` : null;
    const rangeReference = typeof req.query.dataInicio === 'string' && req.query.dataInicio.trim()
      ? `${req.query.dataInicio.trim()} 00:00:00`
      : referenceDate;

    const data = await withConnection(async (connection) => {
      const [result] = await connection.query(
        `
          SELECT
            DATE_FORMAT(dt_os, '%Y-%m') as periodo,
            DATE_FORMAT(dt_os, '%m/%Y') as periodo_label,
            COUNT(*) as total,
            SUM(CASE WHEN os.sit = 'F' THEN 1 ELSE 0 END) as concluidas,
            SUM(CASE WHEN os.sit = 'A' THEN 1 ELSE 0 END) as abertas,
            SUM(CASE WHEN os.sit = 'E' THEN 1 ELSE 0 END) as em_andamento,
            ROUND(SUM(${ORDER_EFFECTIVE_VALUE_SQL}), 2) as valor_total
          FROM ordem_servico os
          ${ORDER_SERVICE_SUM_JOIN}
          ${ORDER_PRODUCT_SUM_JOIN}
          ${ORDER_PROPOSAL_JOIN}
          ${ORDER_PROPOSAL_COUNT_JOIN}
          WHERE os.dt_os >= DATE_SUB(COALESCE(?, NOW()), INTERVAL 11 MONTH)
            AND os.dt_os < DATE_ADD(COALESCE(?, NOW()), INTERVAL 1 MONTH)
          GROUP BY DATE_FORMAT(os.dt_os, '%Y-%m'), DATE_FORMAT(os.dt_os, '%m/%Y')
          ORDER BY periodo ASC
        `,
        [rangeReference, rangeReference]
      );

      return result;
    });

    res.json({ success: true, data });
  } catch (error) {
    console.error('Erro em /api/dashboard/periodo:', error.message);
    sendError(res, 500, 'Erro ao processar dados de periodo', error);
  }
});

app.get('/api/dashboard/diario', async (req, res) => {
  try {
    const dateFilter = buildDateFilter(req.query);

    if (!dateFilter.clause) {
      res.json({ success: true, data: [] });
      return;
    }

    const data = await withConnection(async (connection) => {
      const [result] = await connection.query(
        `
          SELECT
            DATE_FORMAT(dt_os, '%d/%m') as dia_label,
            DAY(dt_os) as dia_numero,
            COUNT(*) as total_os,
            SUM(CASE WHEN os.sit = 'F' THEN 1 ELSE 0 END) as concluidas,
            ROUND(SUM(${ORDER_EFFECTIVE_VALUE_SQL}), 2) as valor_total
          FROM ordem_servico os
          ${ORDER_SERVICE_SUM_JOIN}
          ${ORDER_PRODUCT_SUM_JOIN}
          ${ORDER_PROPOSAL_JOIN}
          ${ORDER_PROPOSAL_COUNT_JOIN}
          ${dateFilter.clause.replace(/dt_os/g, 'os.dt_os')}
          GROUP BY DAY(os.dt_os), DATE_FORMAT(os.dt_os, '%d/%m')
          ORDER BY dia_numero ASC
        `,
        dateFilter.params
      );

      return result;
    });

    res.json({ success: true, data });
  } catch (error) {
    console.error('Erro em /api/dashboard/diario:', error.message);
    sendError(res, 500, 'Erro ao processar dados diarios', error);
  }
});

const buildProposalKpiDetail = (query) => {
  const tipo = String(query.tipo || '').trim();
  const now = new Date();
  const currentYear = now.getFullYear();
  const quarterlyRange = getQuarterlyTargetRange(query);
  const statusSql = getProposalStatusCase('p');
  const referenceDateSql = getProposalReferenceDateSql('p');
  const installationSql = getProposalInstallationExistsCondition('p');
  const filtered = buildProposalFilters(query, 'p');
  const filteredConditions = filtered.clause ? [filtered.clause.replace(/^ WHERE /, '')] : [];
  const filteredParams = [...filtered.params];
  const osFiltered = buildDateFilter(query, 'os.dt_os');
  const osFilteredConditions = osFiltered.clause ? [osFiltered.clause.replace(/^ WHERE /, '')] : [];
  const osFilteredParams = [...osFiltered.params];

  const filteredPeriodLabel = (() => {
    if (query.dataInicio || query.dataFim) {
      return `${query.dataInicio || '...'} ate ${query.dataFim || '...'}`;
    }
    if (query.mes) {
      return String(query.mes);
    }
    return 'Filtro atual do dashboard';
  })();

  const withCondition = ({
    title,
    description,
    conditions = [],
    params = [],
    osConditions = [],
    osParams = [],
    includeOs = false,
    periodLabel = filteredPeriodLabel,
  }) => ({
    tipo,
    title,
    description,
    conditions,
    params,
    osConditions,
    osParams,
    includeOs,
    periodLabel,
  });

  switch (tipo) {
    case 'meta_anual':
      return withCondition({
        title: 'Meta Anual',
        description: 'Propostas aprovadas e OS com valor proprio que compoem a meta anual. Este detalhe ignora os filtros do dashboard.',
        conditions: [
          `${referenceDateSql} >= ?`,
          `${referenceDateSql} < ?`,
          `${statusSql} = 'APROVADA'`,
          installationSql,
        ],
        params: [`${currentYear}-01-01 00:00:00`, minDateOnly(`${currentYear + 1}-01-01`, getTodayExclusiveDate())],
        osConditions: [
          `os.dt_os >= ?`,
          `os.dt_os < ?`,
          ORDER_VALUE_TARGET_CONDITION_SQL,
        ],
        osParams: [`${currentYear}-01-01 00:00:00`, minDateOnly(`${currentYear + 1}-01-01`, getTodayExclusiveDate())],
        includeOs: true,
        periodLabel: `01/${currentYear} a 12/${currentYear}`,
      });
    case 'meta_trimestral':
      return withCondition({
        title: 'Meta Trimestral',
        description: 'Propostas aprovadas e OS com valor proprio que compoem o realizado da meta trimestral selecionada.',
        conditions: [
          `${referenceDateSql} >= ?`,
          `${referenceDateSql} < ?`,
          `${statusSql} = 'APROVADA'`,
          installationSql,
        ],
        params: [quarterlyRange.start, quarterlyRange.effectiveEnd],
        osConditions: [
          `os.dt_os >= ?`,
          `os.dt_os < ?`,
          ORDER_VALUE_TARGET_CONDITION_SQL,
        ],
        osParams: [quarterlyRange.start, quarterlyRange.effectiveEnd],
        includeOs: true,
        periodLabel: `${quarterlyRange.startMonth} a ${quarterlyRange.endMonth}`,
      });
    case 'valor_aprovado':
      return withCondition({
        title: 'Valor Aprovado',
        description: 'Propostas de instalacao aprovadas e OS com valor proprio dentro do periodo filtrado no dashboard.',
        conditions: [...filteredConditions, `${statusSql} = 'APROVADA'`, installationSql],
        params: filteredParams,
        osConditions: [...osFilteredConditions, ORDER_VALUE_TARGET_CONDITION_SQL],
        osParams: osFilteredParams,
        includeOs: true,
      });
    case 'resumo_valor_aprovado':
      return withCondition({
        title: 'Resumo do Valor Aprovado',
        description: 'Propostas fechadas, abertas e canceladas dentro do periodo filtrado no dashboard.',
        conditions: [...filteredConditions, `${statusSql} IN ('APROVADA', 'EM ABERTO', 'CANCELADA')`],
        params: filteredParams,
      });
    case 'pipeline':
      return withCondition({
        title: 'Pipeline em Andamento',
        description: 'Propostas em aberto ou enviadas dentro do periodo filtrado no dashboard.',
        conditions: [...filteredConditions, `${statusSql} IN ('EM ABERTO', 'ENVIADA')`],
        params: filteredParams,
      });
    case 'os_com_proposta':
      return withCondition({
        title: 'Propostas que Geraram OS',
        description: 'Propostas vinculadas a uma ordem de servico dentro do periodo filtrado no dashboard.',
        conditions: [
          ...filteredConditions,
          `p.ordem_servico IS NOT NULL`,
          `p.ordem_servico <> ''`,
        ],
        params: filteredParams,
      });
    case 'total_propostas':
      return withCondition({
        title: 'Total de Propostas',
        description: 'Todas as propostas consideradas pelos filtros atuais do dashboard.',
        conditions: filteredConditions,
        params: filteredParams,
      });
    default:
      return null;
  }
};

app.get('/api/dashboard/propostas-kpi', async (req, res) => {
  try {
    const definition = buildProposalKpiDetail(req.query);

    if (!definition) {
      res.status(400).json({
        success: false,
        message: 'Tipo de KPI invalido',
      });
      return;
    }

    const nPagina = Math.max(1, parseInt(req.query.pagina, 10) || 1);
    const nLimite = Math.min(Math.max(1, parseInt(req.query.limite, 10) || 25), 100);
    const offset = (nPagina - 1) * nLimite;
    const whereClause = definition.conditions.length > 0 ? ` WHERE ${definition.conditions.join(' AND ')}` : '';
    const osWhereClause = definition.osConditions.length > 0 ? ` WHERE ${definition.osConditions.join(' AND ')}` : '';

    const data = await withConnection(async (connection) => {
      const [summaryRows] = await connection.query(
        `
          SELECT
            COUNT(*) as total_propostas,
            ROUND(SUM(COALESCE(p.vl_total, 0)), 2) as valor_total
          FROM proposta p
          ${whereClause}
        `,
        definition.params
      );

      const [osSummaryRows] = definition.includeOs
        ? await connection.query(
          `
            SELECT
              COUNT(*) as total_os,
              ROUND(SUM(${ORDER_DIRECT_VALUE_SQL}), 2) as valor_total
            FROM ordem_servico os
            ${ORDER_SERVICE_SUM_JOIN}
            ${ORDER_PRODUCT_SUM_JOIN}
            ${ORDER_PROPOSAL_JOIN}
            ${ORDER_PROPOSAL_COUNT_JOIN}
            ${osWhereClause}
          `,
          definition.osParams
        )
        : [[{ total_os: 0, valor_total: 0 }]];

      const [rows] = await connection.query(
        `
          SELECT *
          FROM (
            SELECT
              'proposta' as tipo_registro,
              p.proposta as id,
              p.cod_proposta as numero_proposta,
              CONCAT(p.cod_proposta, '/', COALESCE(NULLIF(p.id_filha, ''), '0')) as numero_proposta_completo,
              p.cliente as cliente_id,
              ${getProposalResponsibleSql('p')} as tecnico_id,
              ${getProposalCreatorSql('p')} as criador_id,
              COALESCE(c.nome, p.cliente_nome, 'Cliente nao informado') as cliente_nome,
              COALESCE(u.nome, p.usuario_nome, 'Responsavel nao informado') as tecnico_nome,
              COALESCE(uc.nome, 'Criador nao informado') as criador_nome,
              p.dt_proposta as data_proposta,
              p.dt_aceite as data_aceite,
              ${getProposalReferenceDateSql('p')} as data_referencia,
              p.vl_total as valor_total,
              p.vl_produto as valor_produtos,
              p.vl_servico as valor_servicos,
              ${getProposalStatusCase('p')} as status,
              COALESCE(NULLIF(p.obs, ''), NULLIF(p.andamento, ''), '') as descricao,
              p.ordem_servico as ordem_servico_id
            FROM proposta p
            LEFT JOIN cliente c ON c.cliente = p.cliente
            LEFT JOIN usuario u ON u.usuario = ${getProposalResponsibleSql('p')}
            LEFT JOIN usuario uc ON uc.usuario = ${getProposalCreatorSql('p')}
            ${whereClause}
            ${definition.includeOs ? `
              UNION ALL
              SELECT
                'os' as tipo_registro,
                os.ordem_servico as id,
                os.cod_os as numero_proposta,
                CONCAT('OS ', COALESCE(os.cod_os, os.ordem_servico)) as numero_proposta_completo,
                os.cliente as cliente_id,
                os.usuario_tec as tecnico_id,
                os.usuario_cad as criador_id,
                COALESCE(cos.nome, 'Cliente nao informado') as cliente_nome,
                COALESCE(uos.nome, 'Tecnico nao informado') as tecnico_nome,
                COALESCE(uosc.nome, 'Criador nao informado') as criador_nome,
                os.dt_os as data_proposta,
                os.dt_sit as data_aceite,
                os.dt_os as data_referencia,
                ROUND(${ORDER_DIRECT_VALUE_SQL}, 2) as valor_total,
                COALESCE(os_prod.valor_produtos, 0) as valor_produtos,
                COALESCE(os_serv.valor_servicos, 0) as valor_servicos,
                ${ORDER_STATUS_LABEL_SQL} as status,
                COALESCE(NULLIF(os.serv_solicitado, ''), NULLIF(os.serv_executado, ''), '') as descricao,
                os.ordem_servico as ordem_servico_id
              FROM ordem_servico os
              LEFT JOIN cliente cos ON cos.cliente = os.cliente
              LEFT JOIN usuario uos ON uos.usuario = os.usuario_tec
              LEFT JOIN usuario uosc ON uosc.usuario = os.usuario_cad
              ${ORDER_SERVICE_SUM_JOIN}
              ${ORDER_PRODUCT_SUM_JOIN}
              ${ORDER_PROPOSAL_JOIN}
              ${ORDER_PROPOSAL_COUNT_JOIN}
              ${osWhereClause}
            ` : ''}
          ) itens
          ORDER BY data_referencia DESC, numero_proposta DESC
          LIMIT ? OFFSET ?
        `,
        [...definition.params, ...(definition.includeOs ? definition.osParams : []), nLimite, offset]
      );

      return {
        rows,
        summary: summaryRows[0] || {},
        osSummary: osSummaryRows[0] || {},
      };
    });

    const totalPropostas = Number(data.summary.total_propostas || 0);
    const totalOs = Number(data.osSummary.total_os || 0);
    const total = totalPropostas + totalOs;
    const valorPropostas = Number(data.summary.valor_total || 0);
    const valorOs = Number(data.osSummary.valor_total || 0);
    res.json({
      success: true,
      data: data.rows,
      resumo: {
        total_itens: total,
        total_propostas: totalPropostas,
        total_os: totalOs,
        valor_total: Number((valorPropostas + valorOs).toFixed(2)),
        valor_propostas: valorPropostas,
        valor_os: valorOs,
      },
      paginacao: {
        pagina: nPagina,
        limite: nLimite,
        total,
        totalPaginas: Math.max(1, Math.ceil(total / nLimite)),
      },
      meta: {
        tipo: definition.tipo,
        title: definition.title,
        description: definition.description,
        periodo_label: definition.periodLabel,
      },
    });
  } catch (error) {
    console.error('Erro em /api/dashboard/propostas-kpi:', error.message);
    sendError(res, 500, 'Erro ao buscar propostas do KPI', error);
  }
});

app.get('/api/dashboard/resumo-executivo', async (req, res) => {
  try {
    const range = getMonthRange(req.query.mes);
    const osFilter = buildDateFilter(req.query, 'os.dt_os');
    const proposalFilter = buildProposalFilters(req.query, 'p');
    const targetRange = getQuarterlyTargetRange(req.query);
    const proposalReferenceDateSql = getProposalReferenceDateSql('p');
    const proposalInstallationSql = getProposalInstallationExistsCondition('p');

    const data = await withConnection(async (connection) => {
      const [proposalRows] = await connection.query(
        `
          SELECT
            COUNT(*) as total_propostas,
            ROUND(SUM(COALESCE(p.vl_total, 0)), 2) as valor_total_propostas,
            ROUND(SUM(CASE WHEN ${getProposalStatusCase('p')} = 'APROVADA' AND ${proposalInstallationSql} THEN COALESCE(p.vl_total, 0) ELSE 0 END), 2) as valor_aprovado,
            ROUND(AVG(CASE WHEN ${getProposalStatusCase('p')} = 'APROVADA' AND ${proposalInstallationSql} THEN NULLIF(COALESCE(p.vl_total, 0), 0) ELSE NULL END), 2) as ticket_medio_aprovado,
            ROUND(SUM(CASE WHEN ${getProposalStatusCase('p')} IN ('EM ABERTO', 'ENVIADA') THEN COALESCE(p.vl_total, 0) ELSE 0 END), 2) as valor_pipeline,
            ROUND(SUM(CASE
              WHEN ${getProposalStatusCase('p')} = 'APROVADA' AND ${proposalInstallationSql}
              THEN ${PROPOSAL_NET_PRODUCTS_SQL}
              ELSE 0
            END), 2) as valor_produtos_aprovados,
            ROUND(SUM(CASE
              WHEN ${getProposalStatusCase('p')} = 'APROVADA' AND ${proposalInstallationSql}
              THEN ${PROPOSAL_NET_SERVICES_SQL}
              ELSE 0
            END), 2) as valor_servicos_aprovados,
            SUM(CASE WHEN ${getProposalStatusCase('p')} = 'EM ABERTO' THEN 1 ELSE 0 END) as propostas_em_aberto,
            SUM(CASE WHEN ${getProposalStatusCase('p')} = 'APROVADA' AND ${proposalInstallationSql} THEN 1 ELSE 0 END) as propostas_aprovadas,
            SUM(CASE WHEN ${getProposalStatusCase('p')} = 'ENVIADA' THEN 1 ELSE 0 END) as propostas_enviadas,
            SUM(CASE WHEN ${getProposalStatusCase('p')} IN ('EM ABERTO', 'ENVIADA') THEN 1 ELSE 0 END) as propostas_em_andamento,
            SUM(CASE WHEN ${getProposalStatusCase('p')} = 'CANCELADA' THEN 1 ELSE 0 END) as propostas_canceladas
          FROM proposta p
          LEFT JOIN (
            SELECT proposta, SUM(COALESCE(valor_total, valor_venda, 0)) as valor_produtos
            FROM proposta_produto
            GROUP BY proposta
          ) prod ON prod.proposta = p.proposta
          LEFT JOIN (
            SELECT proposta, SUM(COALESCE(valor, 0) + COALESCE(valor2, 0)) as valor_servicos
            FROM proposta_servico
            GROUP BY proposta
          ) serv ON serv.proposta = p.proposta
          ${proposalFilter.clause}
        `,
        proposalFilter.params
      );

      const [targetRows] = await connection.query(
        `
          SELECT
            COUNT(*) as total_propostas,
            ROUND(SUM(COALESCE(p.vl_total, 0)), 2) as valor_total_propostas,
            ROUND(SUM(CASE WHEN ${getProposalStatusCase('p')} = 'APROVADA' AND ${proposalInstallationSql} THEN COALESCE(p.vl_total, 0) ELSE 0 END), 2) as valor_aprovado,
            ROUND(SUM(CASE
              WHEN ${getProposalStatusCase('p')} = 'APROVADA' AND ${proposalInstallationSql}
              THEN ${PROPOSAL_NET_PRODUCTS_SQL}
              ELSE 0
            END), 2) as valor_produtos_aprovados,
            ROUND(SUM(CASE
              WHEN ${getProposalStatusCase('p')} = 'APROVADA' AND ${proposalInstallationSql}
              THEN ${PROPOSAL_NET_SERVICES_SQL}
              ELSE 0
            END), 2) as valor_servicos_aprovados,
            SUM(CASE WHEN ${getProposalStatusCase('p')} = 'EM ABERTO' THEN 1 ELSE 0 END) as propostas_em_aberto,
            SUM(CASE WHEN ${getProposalStatusCase('p')} = 'APROVADA' AND ${proposalInstallationSql} THEN 1 ELSE 0 END) as propostas_aprovadas,
            SUM(CASE WHEN ${getProposalStatusCase('p')} = 'ENVIADA' THEN 1 ELSE 0 END) as propostas_enviadas,
            SUM(CASE WHEN ${getProposalStatusCase('p')} IN ('EM ABERTO', 'ENVIADA') THEN 1 ELSE 0 END) as propostas_em_andamento,
            SUM(CASE WHEN ${getProposalStatusCase('p')} = 'CANCELADA' THEN 1 ELSE 0 END) as propostas_canceladas
          FROM proposta p
          LEFT JOIN (
            SELECT proposta, SUM(COALESCE(valor_total, valor_venda, 0)) as valor_produtos
            FROM proposta_produto
            GROUP BY proposta
          ) prod ON prod.proposta = p.proposta
          LEFT JOIN (
            SELECT proposta, SUM(COALESCE(valor, 0) + COALESCE(valor2, 0)) as valor_servicos
            FROM proposta_servico
            GROUP BY proposta
          ) serv ON serv.proposta = p.proposta
          WHERE ${proposalReferenceDateSql} >= ? AND ${proposalReferenceDateSql} < ?
        `,
        [targetRange.start, targetRange.effectiveEnd]
      );

      const annualYear = new Date().getFullYear();
      const annualStart = `${annualYear}-01-01 00:00:00`;
      const annualEnd = minDateOnly(`${annualYear + 1}-01-01`, getTodayExclusiveDate());
      const [annualRows] = await connection.query(
        `
          SELECT
            COUNT(*) as total_propostas,
            ROUND(SUM(COALESCE(p.vl_total, 0)), 2) as valor_total_propostas,
            ROUND(SUM(CASE WHEN ${getProposalStatusCase('p')} = 'APROVADA' AND ${proposalInstallationSql} THEN COALESCE(p.vl_total, 0) ELSE 0 END), 2) as valor_aprovado,
            ROUND(SUM(CASE
              WHEN ${getProposalStatusCase('p')} = 'APROVADA' AND ${proposalInstallationSql}
              THEN ${PROPOSAL_NET_PRODUCTS_SQL}
              ELSE 0
            END), 2) as valor_produtos_aprovados,
            ROUND(SUM(CASE
              WHEN ${getProposalStatusCase('p')} = 'APROVADA' AND ${proposalInstallationSql}
              THEN ${PROPOSAL_NET_SERVICES_SQL}
              ELSE 0
            END), 2) as valor_servicos_aprovados,
            SUM(CASE WHEN ${getProposalStatusCase('p')} = 'APROVADA' AND ${proposalInstallationSql} THEN 1 ELSE 0 END) as propostas_aprovadas
          FROM proposta p
          LEFT JOIN (
            SELECT proposta, SUM(COALESCE(valor_total, valor_venda, 0)) as valor_produtos
            FROM proposta_produto
            GROUP BY proposta
          ) prod ON prod.proposta = p.proposta
          LEFT JOIN (
            SELECT proposta, SUM(COALESCE(valor, 0) + COALESCE(valor2, 0)) as valor_servicos
            FROM proposta_servico
            GROUP BY proposta
          ) serv ON serv.proposta = p.proposta
          WHERE ${proposalReferenceDateSql} >= ? AND ${proposalReferenceDateSql} < ?
        `,
        [annualStart, annualEnd]
      );

      const filteredOsValueWhere = osFilter.clause
        ? `${osFilter.clause} AND ${ORDER_VALUE_TARGET_CONDITION_SQL}`
        : ` WHERE ${ORDER_VALUE_TARGET_CONDITION_SQL}`;

      const [filteredOsValueRows] = await connection.query(
        `
          SELECT
            COUNT(*) as total_os,
            ROUND(SUM(${ORDER_DIRECT_VALUE_SQL}), 2) as valor_os
          FROM ordem_servico os
          ${ORDER_SERVICE_SUM_JOIN}
          ${ORDER_PRODUCT_SUM_JOIN}
          ${ORDER_PROPOSAL_JOIN}
          ${ORDER_PROPOSAL_COUNT_JOIN}
          ${filteredOsValueWhere}
        `,
        osFilter.params
      );

      const [targetOsRows] = await connection.query(
        `
          SELECT
            COUNT(*) as total_os,
            ROUND(SUM(${ORDER_DIRECT_VALUE_SQL}), 2) as valor_os
          FROM ordem_servico os
          ${ORDER_SERVICE_SUM_JOIN}
          ${ORDER_PRODUCT_SUM_JOIN}
          ${ORDER_PROPOSAL_JOIN}
          ${ORDER_PROPOSAL_COUNT_JOIN}
          WHERE os.dt_os >= ? AND os.dt_os < ?
            AND ${ORDER_VALUE_TARGET_CONDITION_SQL}
        `,
        [targetRange.start, targetRange.effectiveEnd]
      );

      const [annualOsRows] = await connection.query(
        `
          SELECT
            COUNT(*) as total_os,
            ROUND(SUM(${ORDER_DIRECT_VALUE_SQL}), 2) as valor_os
          FROM ordem_servico os
          ${ORDER_SERVICE_SUM_JOIN}
          ${ORDER_PRODUCT_SUM_JOIN}
          ${ORDER_PROPOSAL_JOIN}
          ${ORDER_PROPOSAL_COUNT_JOIN}
          WHERE os.dt_os >= ? AND os.dt_os < ?
            AND ${ORDER_VALUE_TARGET_CONDITION_SQL}
        `,
        [annualStart, annualEnd]
      );

      const [osRows] = await connection.query(
        `
          SELECT
            COUNT(*) as total_os,
            SUM(CASE WHEN os.sit = 'A' THEN 1 ELSE 0 END) as os_abertas,
            SUM(CASE WHEN os.sit = 'E' THEN 1 ELSE 0 END) as os_em_andamento,
            SUM(CASE WHEN os.sit = 'F' THEN 1 ELSE 0 END) as os_concluidas,
            SUM(CASE WHEN os.sit = 'C' THEN 1 ELSE 0 END) as os_canceladas,
            SUM(CASE WHEN os.sit IN ('A', 'E') THEN 1 ELSE 0 END) as os_backlog,
            SUM(CASE WHEN os.dt_inicio IS NULL AND os.sit IN ('A', 'E') THEN 1 ELSE 0 END) as os_sem_inicio,
            ROUND(AVG(CASE WHEN os.sit = 'F' AND os.dt_sit IS NOT NULL THEN TIMESTAMPDIFF(HOUR, os.dt_os, os.dt_sit) ELSE NULL END), 1) as tempo_medio_resolucao_horas,
            SUM(CASE WHEN os.proposta IS NOT NULL AND os.proposta <> '' THEN 1 ELSE 0 END) as os_com_proposta
          FROM ordem_servico os
          ${osFilter.clause}
        `,
        osFilter.params
      );

      const proposalStats = proposalRows[0] || {};
      const targetStats = targetRows[0] || {};
      const annualStats = annualRows[0] || {};
      const filteredOsValueStats = filteredOsValueRows[0] || {};
      const targetOsStats = targetOsRows[0] || {};
      const annualOsStats = annualOsRows[0] || {};
      const osStats = osRows[0] || {};
      const totalPropostas = Number(proposalStats.total_propostas || 0);
      const osComProposta = Number(osStats.os_com_proposta || 0);
      const valorPropostasMeta = Number(targetStats.valor_aprovado || 0);
      const valorOsMeta = Number(targetOsStats.valor_os || 0);
      const valorRealizado = Number((valorPropostasMeta + valorOsMeta).toFixed(2));
      const valorPropostasAnual = Number(annualStats.valor_aprovado || 0);
      const valorOsAnual = Number(annualOsStats.valor_os || 0);
      const valorRealizadoAnual = Number((valorPropostasAnual + valorOsAnual).toFixed(2));
      const valorOsFiltrado = Number(filteredOsValueStats.valor_os || 0);
      const propostasAprovadas = Number(proposalStats.propostas_aprovadas || 0);
      const propostasEmAndamento = Number(proposalStats.propostas_em_andamento || 0);
      const valorPipeline = Number(proposalStats.valor_pipeline || 0);

      return {
        propostas: {
          ...proposalStats,
          valor_aprovado_propostas: Number(proposalStats.valor_aprovado || 0),
          valor_aprovado_os: valorOsFiltrado,
          valor_aprovado_com_os: Number((Number(proposalStats.valor_aprovado || 0) + valorOsFiltrado).toFixed(2)),
          os_com_valor: Number(filteredOsValueStats.total_os || 0),
        },
        ordens_servico: osStats,
        meta_trimestral: {
          valor_meta: QUARTERLY_TARGET_VALUE,
          valor_realizado: valorRealizado,
          valor_propostas: valorPropostasMeta,
          valor_os: valorOsMeta,
          valor_produtos: Number(targetStats.valor_produtos_aprovados || 0),
          valor_servicos: Number(targetStats.valor_servicos_aprovados || 0),
          valor_faltante: Number(Math.max(0, QUARTERLY_TARGET_VALUE - valorRealizado).toFixed(2)),
          periodo_inicio: targetRange.startMonth,
          periodo_fim: targetRange.endMonth,
          trimestre: targetRange.quarter,
          ano: targetRange.year,
          propostas: {
            ...targetStats,
            os_com_valor: Number(targetOsStats.total_os || 0),
            valor_os: valorOsMeta,
            valor_total_meta: Number(valorRealizado.toFixed(2)),
          },
        },
        meta_anual: {
          valor_meta: ANNUAL_TARGET_VALUE,
          valor_realizado: valorRealizadoAnual,
          valor_propostas: valorPropostasAnual,
          valor_os: valorOsAnual,
          valor_produtos: Number(annualStats.valor_produtos_aprovados || 0),
          valor_servicos: Number(annualStats.valor_servicos_aprovados || 0),
          valor_faltante: Number(Math.max(0, ANNUAL_TARGET_VALUE - valorRealizadoAnual).toFixed(2)),
          percentual_realizado: ANNUAL_TARGET_VALUE > 0 ? Number(((valorRealizadoAnual / ANNUAL_TARGET_VALUE) * 100).toFixed(1)) : 0,
          periodo_inicio: `${annualYear}-01`,
          periodo_fim: `${annualYear}-12`,
          ano: annualYear,
          propostas: {
            ...annualStats,
            os_com_valor: Number(annualOsStats.total_os || 0),
            valor_os: valorOsAnual,
            valor_total_meta: Number(valorRealizadoAnual.toFixed(2)),
          },
        },
        conversao: {
          os_geradas_de_proposta: osComProposta,
          taxa_conversao: totalPropostas > 0 ? Number(((osComProposta / totalPropostas) * 100).toFixed(1)) : 0,
        },
        kpis: {
          taxa_aprovacao: totalPropostas > 0 ? Number(((propostasAprovadas / totalPropostas) * 100).toFixed(1)) : 0,
          ticket_medio_aprovado: Number(proposalStats.ticket_medio_aprovado || 0),
          valor_pipeline: valorPipeline,
          propostas_pipeline: propostasEmAndamento,
          cobertura_meta: QUARTERLY_TARGET_VALUE > 0 ? Number((valorPipeline / QUARTERLY_TARGET_VALUE).toFixed(2)) : 0,
          os_backlog: Number(osStats.os_backlog || 0),
          os_concluidas: Number(osStats.os_concluidas || 0),
          os_sem_inicio: Number(osStats.os_sem_inicio || 0),
          tempo_medio_resolucao_horas: Number(osStats.tempo_medio_resolucao_horas || 0),
        },
        referencia: range?.month || new Date().toISOString().slice(0, 7),
      };
    });

    res.json({ success: true, data });
  } catch (error) {
    console.error('Erro em /api/dashboard/resumo-executivo:', error.message);
    sendError(res, 500, 'Erro ao processar resumo executivo', error);
  }
});

app.get('/api/dashboard/financeiro-geral', async (req, res) => {
  try {
    const dateFilter = buildDateFilter(req.query);
    const clause = dateFilter.clause ? dateFilter.clause.replace(/dt_os/g, 'os.dt_os') : '';

    const data = await withConnection(async (connection) => {
      const [result] = await connection.query(
        `
          SELECT
            ROUND(SUM(${ORDER_EFFECTIVE_VALUE_SQL}), 2) as faturamento_total,
            ROUND(SUM(CASE WHEN os.sit = 'F' THEN ${ORDER_EFFECTIVE_VALUE_SQL} ELSE 0 END), 2) as faturamento_concluido,
            ROUND(SUM(CASE WHEN os.sit <> 'F' THEN ${ORDER_EFFECTIVE_VALUE_SQL} ELSE 0 END), 2) as faturamento_em_aberto,
            ROUND(AVG(NULLIF(${ORDER_EFFECTIVE_VALUE_SQL}, 0)), 2) as ticket_medio,
            MAX(${ORDER_EFFECTIVE_VALUE_SQL}) as maior_os,
            SUM(CASE WHEN ${ORDER_EFFECTIVE_VALUE_SQL} > 0 THEN 1 ELSE 0 END) as os_com_valor,
            ROUND(SUM(COALESCE(os_serv.valor_servicos, 0)), 2) as origem_servicos,
            ROUND(SUM(COALESCE(os_prod.valor_produtos, 0)), 2) as origem_produtos,
            ROUND(SUM(
              CASE
                WHEN COALESCE(os.vl_total, 0) = 0
                  AND COALESCE(os_serv.valor_servicos, 0) + COALESCE(os_prod.valor_produtos, 0) = 0
                THEN COALESCE(os_prop.vl_total / NULLIF(os_prop_count.total_os_proposta, 0), 0)
                ELSE 0
              END
            ), 2) as origem_propostas
          FROM ordem_servico os
          ${ORDER_SERVICE_SUM_JOIN}
          ${ORDER_PRODUCT_SUM_JOIN}
          ${ORDER_PROPOSAL_JOIN}
          ${ORDER_PROPOSAL_COUNT_JOIN}
          ${clause}
        `,
        dateFilter.params
      );

      return result[0];
    });

    res.json({ success: true, data });
  } catch (error) {
    console.error('Erro em /api/dashboard/financeiro-geral:', error.message);
    sendError(res, 500, 'Erro ao processar resumo financeiro', error);
  }
});

app.get('/api/dashboard/operacional-resumo', async (req, res) => {
  try {
    const dateFilter = buildDateFilter(req.query);
    const clause = dateFilter.clause ? dateFilter.clause.replace(/dt_os/g, 'os.dt_os') : '';

    const data = await withConnection(async (connection) => {
      const [result] = await connection.query(
        `
          SELECT
            COUNT(*) as total_os,
            SUM(CASE WHEN os.sit = 'A' THEN 1 ELSE 0 END) as abertas,
            SUM(CASE WHEN os.sit = 'E' THEN 1 ELSE 0 END) as em_andamento,
            SUM(CASE WHEN os.sit = 'F' THEN 1 ELSE 0 END) as concluidas,
            SUM(CASE WHEN os.sit = 'C' THEN 1 ELSE 0 END) as canceladas,
            SUM(CASE WHEN os.sit IN ('A', 'E') THEN 1 ELSE 0 END) as backlog,
            ROUND(AVG(
              CASE
                WHEN os.dt_inicio IS NOT NULL THEN TIMESTAMPDIFF(HOUR, os.dt_os, os.dt_inicio)
                ELSE NULL
              END
            ), 1) as horas_ate_inicio,
            ROUND(AVG(
              CASE
                WHEN os.dt_termino IS NOT NULL THEN TIMESTAMPDIFF(HOUR, os.dt_os, os.dt_termino)
                WHEN os.sit = 'F' AND os.dt_sit IS NOT NULL THEN TIMESTAMPDIFF(HOUR, os.dt_os, os.dt_sit)
                ELSE NULL
              END
            ), 1) as horas_ate_conclusao,
            SUM(CASE WHEN os.dt_inicio IS NULL AND os.sit IN ('A', 'E') THEN 1 ELSE 0 END) as sem_inicio,
            SUM(CASE WHEN os.usuario_tec IS NULL OR os.usuario_tec = '' THEN 1 ELSE 0 END) as sem_tecnico
          FROM ordem_servico os
          ${clause}
        `,
        dateFilter.params
      );

      return result[0];
    });

    res.json({ success: true, data });
  } catch (error) {
    console.error('Erro em /api/dashboard/operacional-resumo:', error.message);
    sendError(res, 500, 'Erro ao processar resumo operacional', error);
  }
});

app.get('/api/dashboard/qualidade-dados', async (req, res) => {
  try {
    const dateFilter = buildDateFilter(req.query);
    const clause = dateFilter.clause ? dateFilter.clause.replace(/dt_os/g, 'os.dt_os') : '';

    const data = await withConnection(async (connection) => {
      const [result] = await connection.query(
        `
          SELECT
            COUNT(*) as total_os,
            SUM(CASE WHEN ${ORDER_EFFECTIVE_VALUE_SQL} = 0 THEN 1 ELSE 0 END) as valor_zerado,
            SUM(CASE WHEN os.usuario_tec IS NULL OR os.usuario_tec = '' THEN 1 ELSE 0 END) as sem_tecnico,
            SUM(CASE WHEN os.cliente IS NULL OR os.cliente = '' THEN 1 ELSE 0 END) as sem_cliente,
            SUM(CASE WHEN os.proposta IS NULL OR os.proposta = '' THEN 1 ELSE 0 END) as sem_proposta,
            SUM(CASE WHEN os.dt_inicio IS NOT NULL AND os.dt_inicio < os.dt_os THEN 1 ELSE 0 END) as inicio_invalido,
            SUM(CASE WHEN os.dt_termino IS NOT NULL AND os.dt_inicio IS NOT NULL AND os.dt_termino < os.dt_inicio THEN 1 ELSE 0 END) as termino_invalido,
            SUM(
              CASE
                WHEN COALESCE(os.vl_total, 0) = 0
                  AND COALESCE(os_serv.valor_servicos, 0) + COALESCE(os_prod.valor_produtos, 0) = 0
                  AND COALESCE(os_prop.vl_total, 0) > 0
                THEN 1
                ELSE 0
              END
            ) as depende_proposta
          FROM ordem_servico os
          ${ORDER_SERVICE_SUM_JOIN}
          ${ORDER_PRODUCT_SUM_JOIN}
          ${ORDER_PROPOSAL_JOIN}
          ${ORDER_PROPOSAL_COUNT_JOIN}
          ${clause}
        `,
        dateFilter.params
      );

      return result[0];
    });

    res.json({ success: true, data });
  } catch (error) {
    console.error('Erro em /api/dashboard/qualidade-dados:', error.message);
    sendError(res, 500, 'Erro ao processar qualidade dos dados', error);
  }
});

app.get('/api/dashboard/detalhes', async (req, res) => {
  try {
    const type = typeof req.query.tipo === 'string' ? req.query.tipo.trim() : '';
    const definition = getDashboardDetailDefinition(type);

    if (!definition) {
      res.status(400).json({
        success: false,
        message: 'Tipo de detalhe invalido',
      });
      return;
    }

    const dateFilter = buildDateFilter(req.query);
    const whereConditions = [];
    const params = [];

    if (dateFilter.clause) {
      const normalizedClause = dateFilter.clause.replace(/^ WHERE /, '');
      whereConditions.push(normalizedClause.replace(/dt_os/g, 'os.dt_os'));
      params.push(...dateFilter.params);
    }

    whereConditions.push(`(${definition.condition})`);

    const whereClause = whereConditions.length > 0 ? ` WHERE ${whereConditions.join(' AND ')}` : '';

    const data = await withConnection(async (connection) => {
      const [rows] = await connection.query(
        `
          SELECT
            os.ordem_servico as id,
            os.cod_os as numero_os,
            os.proposta,
            os.dt_os as data_abertura,
            os.dt_inicio as data_inicio,
            os.dt_termino as data_termino,
            os.dt_sit as data_status,
            os.serv_solicitado as descricao,
            ${ORDER_STATUS_LABEL_SQL} as status_label,
            COALESCE(c.nome, 'Cliente nao informado') as cliente_nome,
            COALESCE(u.nome, 'Tecnico nao informado') as tecnico_nome,
            COALESCE(os.vl_total, 0) as valor_os,
            COALESCE(os_serv.valor_servicos, 0) as valor_servicos,
            COALESCE(os_prod.valor_produtos, 0) as valor_produtos,
            COALESCE(os_prop.vl_total, 0) as valor_proposta,
            COALESCE(os_prop_count.total_os_proposta, 0) as total_os_proposta,
            ROUND(${ORDER_EFFECTIVE_VALUE_SQL}, 2) as valor_efetivo,
            CASE
              WHEN COALESCE(os.vl_total, 0) <> 0 THEN 'OS'
              WHEN COALESCE(os_serv.valor_servicos, 0) + COALESCE(os_prod.valor_produtos, 0) <> 0 THEN 'Itens'
              WHEN COALESCE(os_prop.vl_total, 0) <> 0 THEN 'Proposta rateada'
              ELSE 'Sem valor'
            END as origem_valor
          FROM ordem_servico os
          LEFT JOIN usuario u ON os.usuario_tec = u.usuario
          LEFT JOIN cliente c ON os.cliente = c.cliente
          ${ORDER_SERVICE_SUM_JOIN}
          ${ORDER_PRODUCT_SUM_JOIN}
          ${ORDER_PROPOSAL_JOIN}
          ${ORDER_PROPOSAL_COUNT_JOIN}
          ${whereClause}
          ORDER BY os.dt_os DESC, os.ordem_servico DESC
        `,
        params
      );

      return rows;
    });

    res.json({
      success: true,
      data,
      meta: {
        tipo: type,
        title: definition.title,
        description: definition.description,
        total: data.length,
      },
    });
  } catch (error) {
    console.error('Erro em /api/dashboard/detalhes:', error.message);
    sendError(res, 500, 'Erro ao buscar detalhes do dashboard', error);
  }
});

app.use((req, res) => {
  res.status(404).json({
    success: false,
    message: 'Rota nao encontrada',
    path: req.path,
  });
});

app.use((err, req, res, next) => {
  console.error('Erro nao tratado:', err);
  res.status(500).json({
    success: false,
    message: 'Erro interno do servidor',
    error: isDevelopment ? err.message : undefined,
  });
});

const startServer = async () => {
  await initializePool();

  app.listen(PORT, HOST, () => {
    console.log('\n========================================');
    console.log('ServicePulse - Servidor Rodando');
    console.log('========================================\n');
    const localIps = getLocalIPv4Addresses();
    console.log(`Servidor disponivel em: http://localhost:${PORT}`);
    console.log(`API Health: http://localhost:${PORT}/api/health`);

    if (HOST === '0.0.0.0' && localIps.length) {
      console.log('\nAcesso na rede local (LAN):');
      for (const ip of localIps) {
        console.log(`- http://${ip}:${PORT}`);
      }
    }

    console.log();
  });
};

startServer().catch((error) => {
  console.error('Erro fatal ao iniciar o servidor:', error);
  process.exit(1);
});
