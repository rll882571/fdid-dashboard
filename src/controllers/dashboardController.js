import {
  getDashboardData,
  updateProjeto,
  agendarVisita,
  excluirVisitaAgendada,
  concluirVisitaAgendada
} from '../models/projetosModel.js';

const showDashboard = async (req, res, next) => {
  try {
    const data = await getDashboardData();
    res.render('dashboard', {
      title: 'FDID - Gestão e Monitoramento de Projetos',
      ...data
    });
  } catch (error) {
    next(error);
  }
};

const apiGetDashboardData = async (req, res, next) => {
  try {
    const data = await getDashboardData();
    res.json({ ok: true, data });
  } catch (error) {
    next(error);
  }
};

const apiUpdateProjeto = async (req, res) => {
  try {
    const { id } = req.params;
    const atualizado = await updateProjeto(id, req.body);

    if (!atualizado) {
      return res.status(404).json({ ok: false, message: 'Projeto não encontrado no banco.' });
    }

    res.json({ ok: true, message: 'Projeto atualizado com sucesso no MySQL!' });
  } catch (error) {
    console.error('Erro ao atualizar projeto:', error.message);
    res.status(500).json({ ok: false, message: 'Erro ao salvar no banco: ' + error.message });
  }
};

const apiAgendarVisita = async (req, res) => {
  try {
    const { id } = req.params;
    const { data_visita } = req.body;

    if (!data_visita) {
      return res.status(400).json({ ok: false, message: 'Informe a data da visita.' });
    }

    const ok = await agendarVisita(id, data_visita);
    if (!ok) {
      return res.status(404).json({ ok: false, message: 'Projeto não encontrado.' });
    }

    res.json({ ok: true, message: 'Visita agendada no MySQL!' });
  } catch (error) {
    res.status(500).json({ ok: false, message: 'Erro ao agendar visita: ' + error.message });
  }
};

const apiExcluirVisita = async (req, res) => {
  try {
    const { id } = req.params;
    const ok = await excluirVisitaAgendada(id);
    if (!ok) {
      return res.status(404).json({ ok: false, message: 'Projeto não encontrado.' });
    }

    res.json({ ok: true, message: 'Agendamento excluído do MySQL!' });
  } catch (error) {
    res.status(500).json({ ok: false, message: 'Erro ao excluir agendamento: ' + error.message });
  }
};

const apiConcluirVisita = async (req, res) => {
  try {
    const { id } = req.params;
    const ok = await concluirVisitaAgendada(id);
    if (!ok) {
      return res.status(404).json({ ok: false, message: 'Nenhuma visita agendada encontrada para este projeto.' });
    }

    res.json({ ok: true, message: 'Visita marcada como realizada!' });
  } catch (error) {
    res.status(500).json({ ok: false, message: 'Erro ao concluir visita: ' + error.message });
  }
};

export {
  showDashboard,
  apiGetDashboardData,
  apiUpdateProjeto,
  apiAgendarVisita,
  apiExcluirVisita,
  apiConcluirVisita
};