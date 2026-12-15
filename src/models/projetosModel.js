import db from './db.js';

const getAllProjetos = async () => {
  const query = `
    SELECT
      ep.id,
      ep.prop_entidade,
      ep.prop_cnpj,
      ep.prop_cidade,
      ep.nome_projeto,
      ep.status,
      ep.gestor,
      ep.numero_processo,
      ep.data_vigencia,
      DATE_FORMAT(ep.data_vigencia, '%Y-%m-%d') AS data_vigencia_iso,
      DATE_FORMAT(ep.data_vigencia, '%d/%m/%Y') AS data_vigencia_br,
      DATEDIFF(ep.data_vigencia, CURDATE()) AS dias_para_vencer,
      ep.primeira_parcela_paga,
      CAST(COALESCE(ep.valor_primeira_parcela, 0) AS DECIMAL(15,2)) AS valor_primeira_parcela,
      ep.segunda_parcela_paga,
      CAST(COALESCE(ep.valor_segunda_parcela, 0) AS DECIMAL(15,2)) AS valor_segunda_parcela,
      ep.visita_realizada,
      COALESCE(ep.quantidade_visitas, 0) AS quantidade_visitas,
      ep.data_visitas,
      ep.visita_realizada_por,
      ep.visitas_agendadas,
      DATE_FORMAT(ep.visitas_agendadas, '%Y-%m-%d') AS visitas_agendadas_iso,
      DATE_FORMAT(ep.visitas_agendadas, '%d/%m/%Y') AS visitas_agendadas_br,
      DATEDIFF(ep.visitas_agendadas, CURDATE()) AS dias_para_visita,
      CAST(COALESCE(orc.valor_total_projeto, 0) AS DECIMAL(15,2)) AS valor_total_projeto
    FROM entidade_proponente ep
    LEFT JOIN orcamento_resumo orc ON orc.proponente_id = ep.id
    ORDER BY ep.id ASC;
  `;
  const [rows] = await db.query(query);
  return rows;
};

const getDashboardData = async () => {
  const projetos = await getAllProjetos();

  const totalProjetos = projetos.length;
  const formalizados = projetos.filter(p => p.data_vigencia_iso !== null);
  const aguardando = projetos.filter(p => p.data_vigencia_iso === null);

  const projetosPagos1 = projetos.filter(p => p.primeira_parcela_paga === 'Sim');
  const totalPago1 = projetosPagos1.reduce((acc, p) => acc + Number(p.valor_primeira_parcela || 0), 0);

  const projetosPagos2 = projetos.filter(p => p.segunda_parcela_paga === 'Sim');
  const totalPago2 = projetosPagos2.reduce((acc, p) => acc + Number(p.valor_segunda_parcela || 0), 0);

  const totalVisitasRealizadas = projetos.reduce((acc, p) => acc + Number(p.quantidade_visitas || 0), 0);

  // Próximas visitas agendadas (hoje ou futuras)
  const proximasVisitas = projetos
    .filter(p => p.visitas_agendadas_iso !== null && p.dias_para_visita >= 0)
    .sort((a, b) => a.dias_para_visita - b.dias_para_visita);

  // Vigências próximas do vencimento (próximos 60 dias ou já vencidas)
  const vigenciasAlerta = formalizados
    .filter(p => p.dias_para_vencer !== null && p.dias_para_vencer <= 60)
    .sort((a, b) => a.dias_para_vencer - b.dias_para_vencer);

  // Agrupamento financeiro e de projetos por Gestor (para gráficos)
  const gestoresMap = {};
  projetos.forEach(p => {
    const nomeGestor = p.gestor && p.gestor.trim() !== '' ? p.gestor.trim() : 'Sem Gestor';
    if (!gestoresMap[nomeGestor]) {
      gestoresMap[nomeGestor] = {
        gestor: nomeGestor,
        qtdProjetos: 0,
        parcela1: 0,
        parcela2: 0,
        visitas: 0
      };
    }
    gestoresMap[nomeGestor].qtdProjetos += 1;
    if (p.primeira_parcela_paga === 'Sim') {
      gestoresMap[nomeGestor].parcela1 += Number(p.valor_primeira_parcela || 0);
    }
    if (p.segunda_parcela_paga === 'Sim') {
      gestoresMap[nomeGestor].parcela2 += Number(p.valor_segunda_parcela || 0);
    }
    gestoresMap[nomeGestor].visitas += Number(p.quantidade_visitas || 0);
  });

  const porGestor = Object.values(gestoresMap).sort((a, b) => b.parcela1 - a.parcela1);

  return {
    projetos,
    kpis: {
      totalProjetos,
      qtdFormalizados: formalizados.length,
      qtdAguardando: aguardando.length,
      totalPago1,
      qtdPagos1: projetosPagos1.length,
      totalPago2,
      qtdPagos2: projetosPagos2.length,
      totalVisitasRealizadas,
      qtdVisitasAgendadas: proximasVisitas.length
    },
    proximasVisitas,
    vigenciasAlerta,
    porGestor
  };
};

const updateProjeto = async (id, dados) => {
  const proponenteId = Number(id);

  const query = `
    UPDATE entidade_proponente
    SET
      status = ?,
      gestor = ?,
      numero_processo = ?,
      data_vigencia = ?,
      primeira_parcela_paga = ?,
      valor_primeira_parcela = ?,
      segunda_parcela_paga = ?,
      valor_segunda_parcela = ?,
      visita_realizada = ?,
      quantidade_visitas = ?,
      data_visitas = ?,
      visita_realizada_por = ?,
      visitas_agendadas = ?
    WHERE id = ?;
  `;

  const params = [
    dados.status || 'Aguardando Convocação',
    dados.gestor || null,
    dados.numero_processo || null,
    dados.data_vigencia || null,
    dados.primeira_parcela_paga === 'Sim' ? 'Sim' : 'Não',
    Number(dados.valor_primeira_parcela) || 0,
    dados.segunda_parcela_paga === 'Sim' ? 'Sim' : 'Não',
    Number(dados.valor_segunda_parcela) || 0,
    dados.visita_realizada === 'Sim' ? 'Sim' : 'Não',
    Number(dados.quantidade_visitas) || 0,
    dados.data_visitas || null,
    dados.visita_realizada_por || null,
    dados.visitas_agendadas || null,
    proponenteId
  ];

  const [result] = await db.query(query, params);

  // Atualiza ou insere o valor_total_projeto na tabela orcamento_resumo
  if (dados.valor_total_projeto !== undefined) {
    const valorTotal = Number(dados.valor_total_projeto) || 0;
    const [orcRows] = await db.query(
      'SELECT id FROM orcamento_resumo WHERE proponente_id = ? LIMIT 1',
      [proponenteId]
    );

    if (orcRows.length > 0) {
      await db.query(
        'UPDATE orcamento_resumo SET valor_total_projeto = ? WHERE proponente_id = ?',
        [valorTotal, proponenteId]
      );
    } else if (valorTotal > 0) {
      await db.query(
        'INSERT INTO orcamento_resumo (proponente_id, valor_total_projeto) VALUES (?, ?)',
        [proponenteId, valorTotal]
      );
    }
  }

  return result.affectedRows > 0;
};

const agendarVisita = async (id, dataVisita) => {
  const query = `
    UPDATE entidade_proponente
    SET visitas_agendadas = ?
    WHERE id = ?;
  `;
  const [result] = await db.query(query, [dataVisita, Number(id)]);
  return result.affectedRows > 0;
};

const excluirVisitaAgendada = async (id) => {
  const query = `
    UPDATE entidade_proponente
    SET visitas_agendadas = NULL
    WHERE id = ?;
  `;
  const [result] = await db.query(query, [Number(id)]);
  return result.affectedRows > 0;
};

const concluirVisitaAgendada = async (id) => {
  const query = `
    UPDATE entidade_proponente
    SET
      visita_realizada = 'Sim',
      quantidade_visitas = COALESCE(quantidade_visitas, 0) + 1,
      data_visitas = CASE
        WHEN data_visitas IS NULL OR TRIM(data_visitas) = ''
          THEN DATE_FORMAT(visitas_agendadas, '%d/%m/%Y')
        ELSE CONCAT(data_visitas, ', ', DATE_FORMAT(visitas_agendadas, '%d/%m/%Y'))
      END,
      visitas_agendadas = NULL
    WHERE id = ? AND visitas_agendadas IS NOT NULL;
  `;
  const [result] = await db.query(query, [Number(id)]);
  return result.affectedRows > 0;
};

const getProjetoById = async (id) => {
  const query = `
    SELECT
      ep.id,
      ep.prop_entidade,
      ep.prop_cnpj,
      ep.prop_cidade,
      ep.nome_projeto,
      ep.status,
      ep.gestor,
      ep.numero_processo
    FROM entidade_proponente ep
    WHERE ep.id = ?
    LIMIT 1;
  `;
  const [rows] = await db.query(query, [Number(id)]);
  return rows[0] || null;
};

const getDocumentosByProjeto = async (projetoId) => {
  const query = `
    SELECT
      id,
      projeto_id,
      titulo,
      nome_arquivo,
      caminho_relativo,
      tamanho_bytes,
      DATE_FORMAT(criado_em, '%d/%m/%Y %H:%i') AS criado_em_br
    FROM projeto_documentos
    WHERE projeto_id = ?
    ORDER BY criado_em ASC, id ASC;
  `;
  const [rows] = await db.query(query, [Number(projetoId)]);
  return rows;
};

const getDocumentoById = async (docId) => {
  const [rows] = await db.query(
    'SELECT * FROM projeto_documentos WHERE id = ? LIMIT 1',
    [Number(docId)]
  );
  return rows[0] || null;
};

const addDocumentoProjeto = async ({ projeto_id, titulo, nome_arquivo, caminho_relativo, tamanho_bytes }) => {
  const query = `
    INSERT INTO projeto_documentos (projeto_id, titulo, nome_arquivo, caminho_relativo, tamanho_bytes)
    VALUES (?, ?, ?, ?, ?);
  `;
  const [result] = await db.query(query, [
    Number(projeto_id),
    titulo,
    nome_arquivo,
    caminho_relativo,
    Number(tamanho_bytes) || 0
  ]);
  return result.insertId;
};

const deleteDocumentoProjeto = async (docId) => {
  const [result] = await db.query(
    'DELETE FROM projeto_documentos WHERE id = ?',
    [Number(docId)]
  );
  return result.affectedRows > 0;
};

const getDespesasByProjeto = async (projetoId) => {
  const query = `
    SELECT
      id,
      proponente_id,
      numero_plano,
      tipo_despesa,
      codigo_despesa,
      especificacao,
      unidade,
      quantidade,
      CAST(COALESCE(valor_total, 0) AS DECIMAL(15,2)) AS valor_total,
      CAST(COALESCE(valor_concedente, 0) AS DECIMAL(15,2)) AS valor_concedente,
      CAST(COALESCE(valor_proponente, 0) AS DECIMAL(15,2)) AS valor_proponente
    FROM detalhamento_despesas
    WHERE proponente_id = ?
    ORDER BY numero_plano ASC, id ASC;
  `;
  const [rows] = await db.query(query, [Number(projetoId)]);
  return rows;
};

const clonarUltimoPlanoDespesas = async (projetoId) => {
  const idProj = Number(projetoId);

  const [[maxRow]] = await db.query(
    'SELECT COALESCE(MAX(numero_plano), 0) AS ultimo_plano FROM detalhamento_despesas WHERE proponente_id = ?;',
    [idProj]
  );

  const ultimoPlano = Number(maxRow?.ultimo_plano || 0);
  const novoPlano = ultimoPlano + 1;

  if (ultimoPlano > 0) {
    const insertCloneQuery = `
      INSERT INTO detalhamento_despesas
        (proponente_id, numero_plano, tipo_despesa, codigo_despesa, especificacao, unidade, quantidade, valor_concedente, valor_proponente, valor_total)
      SELECT
        proponente_id, ?, tipo_despesa, codigo_despesa, especificacao, unidade, quantidade, valor_concedente, valor_proponente, valor_total
      FROM detalhamento_despesas
      WHERE proponente_id = ? AND numero_plano = ?
      ORDER BY id ASC;
    `;
    await db.query(insertCloneQuery, [novoPlano, idProj, ultimoPlano]);
  }

  return novoPlano;
};
const addDespesaPlano = async ({
  proponente_id,
  numero_plano,
  tipo_despesa,
  codigo_despesa,
  especificacao,
  unidade,
  quantidade,
  valor_concedente,
  valor_proponente
}) => {
  const vConc = Number(valor_concedente) || 0;
  const vProp = Number(valor_proponente) || 0;
  const vTotal = Number((vConc + vProp).toFixed(2));

  const query = `
    INSERT INTO detalhamento_despesas
      (proponente_id, numero_plano, tipo_despesa, codigo_despesa, especificacao, unidade, quantidade, valor_concedente, valor_proponente, valor_total)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?);
  `;

  const [result] = await db.query(query, [
    Number(proponente_id),
    Number(numero_plano) || 1,
    tipo_despesa || null,
    codigo_despesa || null,
    especificacao,
    unidade || null,
    Number(quantidade) || 0,
    vConc,
    vProp,
    vTotal
  ]);

  return result.insertId;
};

const updateDespesaPlano = async (id, {
  codigo_despesa,
  especificacao,
  unidade,
  quantidade,
  valor_concedente,
  valor_proponente
}) => {
  const vConc = Number(valor_concedente) || 0;
  const vProp = Number(valor_proponente) || 0;
  const vTotal = Number((vConc + vProp).toFixed(2));

  const query = `
    UPDATE detalhamento_despesas
    SET
      codigo_despesa = ?,
      especificacao = ?,
      unidade = ?,
      quantidade = ?,
      valor_concedente = ?,
      valor_proponente = ?,
      valor_total = ?
    WHERE id = ?;
  `;

  const [result] = await db.query(query, [
    codigo_despesa || null,
    especificacao,
    unidade || null,
    Number(quantidade) || 0,
    vConc,
    vProp,
    vTotal,
    Number(id)
  ]);

  return result.affectedRows > 0;
};

const deleteDespesaPlano = async (id) => {
  const [result] = await db.query(
    'DELETE FROM detalhamento_despesas WHERE id = ?;',
    [Number(id)]
  );
  return result.affectedRows > 0;
};

export {
  getAllProjetos,
  getDashboardData,
  updateProjeto,
  agendarVisita,
  excluirVisitaAgendada,
  concluirVisitaAgendada,
  getProjetoById,
  getDocumentosByProjeto,
  getDocumentoById,
  addDocumentoProjeto,
  deleteDocumentoProjeto,
  getDespesasByProjeto,
  clonarUltimoPlanoDespesas,
  addDespesaPlano,
  updateDespesaPlano,
  deleteDespesaPlano
};