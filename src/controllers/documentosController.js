import fs from 'fs';
import path from 'path';
import multer from 'multer';
import {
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
} from '../models/projetosModel.js';

const UPLOADS_BASE = path.resolve('uploads', 'documentos');


// Configuração do Multer para PDFs volumosos (até 300 MB)
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const projetoId = String(req.params.id).replace(/\D/g, '');
    const dir = path.join(UPLOADS_BASE, `projeto_${projetoId}`);
    fs.mkdirSync(dir, { recursive: true });
    cb(null, dir);
  },
  filename: (req, file, cb) => {
    const timestamp = Date.now();
    const safeName = file.originalname
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-zA-Z0-9._-]/g, '_');
    cb(null, `${timestamp}_${safeName}`);
  }
});

const uploadPdfMiddleware = multer({
  storage,
  limits: { fileSize: 300 * 1024 * 1024 }, // 300 MB
  fileFilter: (req, file, cb) => {
    if (file.mimetype === 'application/pdf' || file.originalname.toLowerCase().endsWith('.pdf')) {
      cb(null, true);
    } else {
      cb(new Error('Apenas arquivos no formato PDF são permitidos.'));
    }
  }
});

// GET /projetos/:id — Renderiza a página de documentos e despesas do projeto
const showProjetoDocumentos = async (req, res, next) => {
  try {
    const projeto = await getProjetoById(req.params.id);
    if (!projeto) {
      req.flash('error', 'Projeto não encontrado.');
      return res.redirect('/');
    }

    const [documentos, despesas] = await Promise.all([
      getDocumentosByProjeto(projeto.id),
      getDespesasByProjeto(projeto.id)
    ]);

    res.render('projetoDetalhes', {
      title: `Documentos • ${projeto.nome_projeto || projeto.prop_entidade}`,
      projeto,
      documentos,
      despesas
    });
  } catch (err) {
    next(err);
  }
};

// POST /projetos/:id/documentos — Recebe o PDF e salva no disco + MySQL
const uploadDocumentoProjeto = async (req, res) => {
  const projetoId = req.params.id;
  try {
    if (!req.file) {
      req.flash('error', 'Selecione um arquivo PDF válido para anexar.');
      return res.redirect(`/projetos/${projetoId}`);
    }

    const nomeOriginalUtf8 = Buffer.from(req.file.originalname, 'latin1').toString('utf8');
    const tituloInformado = (req.body.titulo || '').trim();
    const tituloFinal = tituloInformado !== ''
      ? (tituloInformado.toLowerCase().endsWith('.pdf') ? tituloInformado : `${tituloInformado}.pdf`)
      : nomeOriginalUtf8;

    const caminhoRelativo = path.join(`projeto_${projetoId}`, req.file.filename);

    await addDocumentoProjeto({
      projeto_id: projetoId,
      titulo: tituloFinal,
      nome_arquivo: nomeOriginalUtf8,
      caminho_relativo: caminhoRelativo,
      tamanho_bytes: req.file.size
    });

    req.flash('success', `Documento "${tituloFinal}" anexado com sucesso!`);
    return res.redirect(`/projetos/${projetoId}`);
  } catch (err) {
    console.error('Erro no upload:', err);
    req.flash('error', 'Erro ao anexar documento: ' + err.message);
    return res.redirect(`/projetos/${projetoId}`);
  }
};

// GET /documentos/:docId/ver — Envia o PDF por streaming (suporta Range Requests para 1.000+ páginas)
const streamDocumentoPdf = async (req, res) => {
  try {
    const doc = await getDocumentoById(req.params.docId);
    if (!doc) {
      return res.status(404).send('Documento não encontrado.');
    }

    const filePath = path.join(UPLOADS_BASE, doc.caminho_relativo);
    if (!fs.existsSync(filePath)) {
      return res.status(404).send('Arquivo PDF não localizado no servidor.');
    }

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="${encodeURIComponent(doc.titulo)}"`);
    return res.sendFile(filePath);
  } catch (err) {
    console.error('Erro ao abrir PDF:', err);
    return res.status(500).send('Erro interno ao carregar o PDF.');
  }
};

// DELETE /api/documentos/:docId — Exclui do disco e do MySQL
const apiDeleteDocumento = async (req, res) => {
  try {
    const doc = await getDocumentoById(req.params.docId);
    if (!doc) {
      return res.status(404).json({ ok: false, message: 'Documento não encontrado.' });
    }

    const filePath = path.join(UPLOADS_BASE, doc.caminho_relativo);
    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }

    await deleteDocumentoProjeto(doc.id);
    return res.json({ ok: true });
  } catch (err) {
    console.error('Erro ao excluir documento:', err);
    return res.status(500).json({ ok: false, message: err.message });
  }
};

// POST /projetos/:id/planos/clonar — Cria Plano N+1 copiando os itens do último plano
const clonarPlanoTrabalho = async (req, res) => {
  const projetoId = req.params.id;
  try {
    const novoPlano = await clonarUltimoPlanoDespesas(projetoId);
    req.flash('success', `Plano de Trabalho ${novoPlano} criado com base no plano anterior!`);
    return res.redirect(`/projetos/${projetoId}?plano=${novoPlano}#secao-despesas`);
  } catch (err) {
    console.error('Erro ao clonar plano de trabalho:', err);
    req.flash('error', 'Erro ao criar novo plano de trabalho: ' + err.message);
    return res.redirect(`/projetos/${projetoId}#secao-despesas`);
  }
};

// POST /projetos/:id/despesas — Adiciona um novo item no plano selecionado
const criarDespesaPlano = async (req, res) => {
  const projetoId = req.params.id;
  const numeroPlano = Number(req.body.numero_plano) || 1;
  try {
    await addDespesaPlano({
      proponente_id: projetoId,
      numero_plano: numeroPlano,
      codigo_despesa: (req.body.codigo_despesa || '').trim(),
      especificacao: (req.body.especificacao || '').trim(),
      unidade: (req.body.unidade || '').trim(),
      quantidade: req.body.quantidade,
      valor_concedente: req.body.valor_concedente,
      valor_proponente: req.body.valor_proponente
    });

    req.flash('success', `Item adicionado ao Plano de Trabalho ${numeroPlano}!`);
    return res.redirect(`/projetos/${projetoId}?plano=${numeroPlano}#secao-despesas`);
  } catch (err) {
    console.error('Erro ao adicionar despesa:', err);
    req.flash('error', 'Erro ao adicionar despesa: ' + err.message);
    return res.redirect(`/projetos/${projetoId}?plano=${numeroPlano}#secao-despesas`);
  }
};

// POST /projetos/:id/despesas/:despesaId/editar — Edita uma linha existente
const editarDespesaPlano = async (req, res) => {
  const { id: projetoId, despesaId } = req.params;
  const numeroPlano = Number(req.body.numero_plano) || 1;
  try {
    await updateDespesaPlano(despesaId, {
      codigo_despesa: (req.body.codigo_despesa || '').trim(),
      especificacao: (req.body.especificacao || '').trim(),
      unidade: (req.body.unidade || '').trim(),
      quantidade: req.body.quantidade,
      valor_concedente: req.body.valor_concedente,
      valor_proponente: req.body.valor_proponente
    });

    req.flash('success', `Item atualizado no Plano de Trabalho ${numeroPlano}!`);
    return res.redirect(`/projetos/${projetoId}?plano=${numeroPlano}#secao-despesas`);
  } catch (err) {
    console.error('Erro ao editar despesa:', err);
    req.flash('error', 'Erro ao editar despesa: ' + err.message);
    return res.redirect(`/projetos/${projetoId}?plano=${numeroPlano}#secao-despesas`);
  }
};

// DELETE /api/despesas/:despesaId — Exclui uma linha do plano
const apiDeleteDespesaPlano = async (req, res) => {
  try {
    const ok = await deleteDespesaPlano(req.params.despesaId);
    if (!ok) {
      return res.status(404).json({ ok: false, message: 'Item não encontrado.' });
    }
    return res.json({ ok: true });
  } catch (err) {
    console.error('Erro ao excluir despesa:', err);
    return res.status(500).json({ ok: false, message: err.message });
  }
};

export {
  uploadPdfMiddleware,
  showProjetoDocumentos,
  uploadDocumentoProjeto,
  streamDocumentoPdf,
  apiDeleteDocumento,
  clonarPlanoTrabalho,
  criarDespesaPlano,
  editarDespesaPlano,
  apiDeleteDespesaPlano
};