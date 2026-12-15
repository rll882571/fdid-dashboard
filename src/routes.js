import express from 'express';
import {
  showDashboard,
  apiGetDashboardData,
  apiUpdateProjeto,
  apiAgendarVisita,
  apiExcluirVisita,
  apiConcluirVisita
} from './controllers/dashboardController.js';
import {
  registerValidation,
  loginValidation,
  showRegisterForm,
  processRegisterForm,
  showLoginForm,
  processLoginForm,
  processLogout,
  requireLogin,
  requireRole
} from './controllers/authController.js';
import {
  uploadPdfMiddleware,
  showProjetoDocumentos,
  uploadDocumentoProjeto,
  streamDocumentoPdf,
  apiDeleteDocumento,
  clonarPlanoTrabalho,
  criarDespesaPlano,
  editarDespesaPlano,
  apiDeleteDespesaPlano
} from './controllers/documentosController.js';

const router = express.Router();

// Rotas Públicas de Autenticação
router.get('/register', showRegisterForm);
router.post('/register', registerValidation, processRegisterForm);
router.get('/login', showLoginForm);
router.post('/login', loginValidation, processLoginForm);
router.get('/logout', processLogout);

// Dashboard protegido (exige login)
router.get('/', requireLogin, showDashboard);
router.get('/api/dashboard', requireLogin, apiGetDashboardData);

// Página e Visualização de Documentos do Projeto
router.get('/projetos/:id', requireLogin, showProjetoDocumentos);
router.get('/documentos/:docId/ver', requireLogin, streamDocumentoPdf);
router.post(
  '/projetos/:id/documentos',
  requireRole('admin'),
  uploadPdfMiddleware.single('arquivo_pdf'),
  uploadDocumentoProjeto
);
router.delete('/api/documentos/:docId', requireRole('admin'), apiDeleteDocumento);

// Endpoints de alteração (exige perfil 'admin')
router.put('/api/projetos/:id', requireRole('admin'), apiUpdateProjeto);
router.patch('/api/projetos/:id/visita', requireRole('admin'), apiAgendarVisita);
router.patch('/api/projetos/:id/visita/concluir', requireRole('admin'), apiConcluirVisita);
router.delete('/api/projetos/:id/visita', requireRole('admin'), apiExcluirVisita);
router.post('/projetos/:id/planos/clonar', requireLogin, requireRole('admin'), clonarPlanoTrabalho);
router.post('/projetos/:id/despesas', requireLogin, requireRole('admin'), criarDespesaPlano);
router.post('/projetos/:id/despesas/:despesaId/editar', requireLogin, requireRole('admin'), editarDespesaPlano);
router.delete('/api/despesas/:despesaId', requireLogin, requireRole('admin'), apiDeleteDespesaPlano);


export default router;