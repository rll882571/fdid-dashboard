document.addEventListener('DOMContentLoaded', () => {
  initCharts();
  initCearaMap();
  initVisitasTicker();
  initFilters();
  initEditForm();
});

// 1. GRÁFICOS INTERATIVOS (CHART.JS)
function initCharts() {
  const { kpis } = window.FDID_DATA;

  const statusCtx = document.getElementById('statusChart');
  if (statusCtx) {
    new Chart(statusCtx, {
      type: 'doughnut',
      data: {
        labels: ['Formalizados', 'Aguardando Formalização'],
        datasets: [{
          data: [kpis.qtdFormalizados, kpis.qtdAguardando],
          backgroundColor: ['#8c1622', '#15803d'],
          borderColor: '#ffffff',
          borderWidth: 3
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        cutout: '68%',
        plugins: {
          legend: {
            position: 'bottom',
            labels: { color: '#334155', font: { size: 11, weight: '600' } }
          }
        }
      }
    });
  }
}

// =========================================================
// MAPA INTERATIVO DO CEARÁ (PROJETOS POR MUNICÍPIO)
// =========================================================
let mapaCearaInstance = null;
const CEARA_CENTER = [-5.20, -39.50];
const CEARA_ZOOM = 6.5;

const COORDENADAS_CE = {
  'fortaleza': [-3.7319, -38.5267],
  'caucaia': [-3.7327, -38.6531],
  'juazeiro do norte': [-7.2131, -39.3153],
  'maracanau': [-3.8767, -38.6253],
  'sobral': [-3.6880, -40.3497],
  'crato': [-7.2342, -39.4094],
  'itapipoca': [-3.4944, -39.5786],
  'maranguape': [-3.8900, -38.6858],
  'iguatu': [-6.3594, -39.2986],
  'quixada': [-4.9714, -39.0153],
  'pacatuba': [-3.9844, -38.6203],
  'aquiraz': [-3.9014, -38.3911],
  'quixeramobim': [-5.1992, -39.2928],
  'caninde': [-4.3589, -39.3117],
  'russas': [-4.9403, -37.9758],
  'crateus': [-5.1783, -40.6775],
  'tiangua': [-3.7322, -40.9917],
  'aracati': [-4.5617, -37.7697],
  'cascavel': [-4.1311, -38.2414],
  'pacajus': [-4.1728, -38.4606],
  'ico': [-6.4011, -38.8622],
  'horizonte': [-4.0994, -38.4958],
  'camocim': [-2.9022, -40.8411],
  'morada nova': [-5.1067, -38.3725],
  'acarau': [-2.8856, -40.1200],
  'viçosa do ceara': [-3.5622, -41.0922],
  'vicosa do ceara': [-3.5622, -41.0922],
  'barbalha': [-7.3111, -39.3042],
  'limoeiro do norte': [-5.1456, -38.0981],
  'taua': [-6.0031, -40.2928],
  'trajiri': [-3.2778, -39.2689],
  'granja': [-3.1203, -40.8261],
  'boa viagem': [-5.1275, -39.7322],
  'acopiara': [-6.0953, -39.4525],
  'eusebio': [-3.8900, -38.4506],
  'itambe': [-3.9000, -38.4500],
  'pentecoste': [-3.7928, -39.2703],
  'baturite': [-4.3286, -38.8847],
  'sao benedito': [-4.0486, -40.8650],
  'ubajara': [-3.8544, -40.9211],
  'guaraciaba do norte': [-4.1669, -40.7475],
  'ipu': [-4.3222, -40.7108],
  'santa quiteria': [-4.3319, -40.1567],
  'brejo santo': [-7.4931, -38.9853],
  'mauriti': [-7.3892, -38.7744],
  'varzea alegre': [-6.7889, -39.2956],
  'lavras da mangabeira': [-6.7533, -38.9644],
  'senador pompeu': [-5.5881, -39.3717],
  'mombaca': [-5.7431, -39.6275],
  'pedra branca': [-5.4542, -39.7172],
  'jaguaribe': [-5.8906, -38.6219],
  'tabuleiro do norte': [-5.2522, -38.1297],
  'beberibe': [-4.1797, -38.1306],
  'itaitinga': [-3.9686, -38.5281],
  'guaiuba': [-4.0403, -38.6364],
  'redencao': [-4.2258, -38.7306],
  'acarape': [-4.2242, -38.7083],
  'pacoti': [-4.2250, -38.9233],
  'guaramiranga': [-4.2636, -38.9331],
  'paracuru': [-3.4100, -39.0306],
  'paraipaba': [-3.4394, -39.1483],
  'sao goncalo do amarante': [-3.6061, -38.9683],
  'amturismo': [-3.7319, -38.5267]
};

function normalizarCidade(nome) {
  return (nome || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s*-\s*ce$/i, '')
    .trim();
}

window.resetarZoomCeara = function () {
  if (mapaCearaInstance) {
    mapaCearaInstance.setView(CEARA_CENTER, CEARA_ZOOM, { animate: true });
  }
};

async function obterCoordenadaCidade(cidadeOriginal) {
  const chave = normalizarCidade(cidadeOriginal);
  if (!chave) return null;
  if (COORDENADAS_CE[chave]) return COORDENADAS_CE[chave];

  // Fallback automático caso apareça algum município menor não listado acima
  try {
    const url = `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(cidadeOriginal + ', Ceará, Brasil')}`;
    const res = await fetch(url);
    const data = await res.json();
    if (data && data.length > 0) {
      const coords = [parseFloat(data[0].lat), parseFloat(data[0].lon)];
      COORDENADAS_CE[chave] = coords;
      return coords;
    }
  } catch (e) {
    console.warn('Não foi possível geocodificar:', cidadeOriginal);
  }
  return null;
}

async function initCearaMap() {
  const mapEl = document.getElementById('cearaMap');
  if (!mapEl || typeof L === 'undefined') return;

  mapaCearaInstance = L.map('cearaMap', {
    center: CEARA_CENTER,
    zoom: CEARA_ZOOM,
    zoomControl: true,
    attributionControl: false
  });

  // Mapa base escuro combinando com o dashboard
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 18,
    className: 'dark-osm-tiles'
  }).addTo(mapaCearaInstance);
  // Contorno oficial do Estado do Ceará (GeoJSON IBGE)
  fetch('https://servicodados.ibge.gov.br/api/v3/malhas/estados/23?formato=application/vnd.geo+json')
    .then(r => r.json())
    .then(geojson => {
      const camadaCE = L.geoJSON(geojson, {
        style: {
          color: '#06b6d4',
          weight: 2,
          fillColor: '#06b6d4',
          fillOpacity: 0.08
        }
      }).addTo(mapaCearaInstance);
      mapaCearaInstance.fitBounds(camadaCE.getBounds(), { padding: [10, 10] });
    })
    .catch(() => {});

  // Agrupa os projetos por município
  const projetos = window.FDID_DATA.projetosMapa || [];
  const porCidade = {};

  projetos.forEach(p => {
    const cidadeRaw = (p.prop_cidade || '').trim();
    if (!cidadeRaw) return;
    const chave = normalizarCidade(cidadeRaw);
    if (!porCidade[chave]) {
      porCidade[chave] = {
        nomeExibicao: cidadeRaw,
        projetos: []
      };
    }
    porCidade[chave].projetos.push(p);
  });

  // Cria os marcadores interativos para cada município
  for (const chave of Object.keys(porCidade)) {
    const grupo = porCidade[chave];
    const coords = await obterCoordenadaCidade(grupo.nomeExibicao);
    if (!coords) continue;

    const qtd = grupo.projetos.length;
    const temFormalizado = grupo.projetos.some(p => p.formalizado);
    const corPino = temFormalizado ? '#10b981' : '#f59e0b';

    const iconeCustom = L.divIcon({
      className: 'ce-pin-wrapper',
      html: `<div style="
        background: ${corPino};
        color: #0b1320;
        font-weight: 800;
        font-size: 11px;
        width: ${qtd > 1 ? 26 : 22}px;
        height: ${qtd > 1 ? 26 : 22}px;
        border-radius: 50%;
        display: flex;
        align-items: center;
        justify-content: center;
        border: 2px solid #ffffff;
        box-shadow: 0 0 12px ${corPino};
        cursor: pointer;
      ">${qtd}</div>`,
      iconSize: [26, 26],
      iconAnchor: [13, 13]
    });

    const listaHtml = grupo.projetos
      .map(p => `<li style="margin-bottom:4px;"><strong>#${p.id}</strong> ${p.nome_projeto} <br><small style="color:#64748b;">${p.prop_entidade} • Gestor: ${p.gestor || 'N/I'}</small></li>`)
      .join('');

    const popupHtml = `
      <div style="min-width: 210px; max-width: 270px; font-family: sans-serif; color: #0f172a;">
        <div style="font-weight: 700; font-size: 13px; border-bottom: 1px solid #e2e8f0; padding-bottom: 4px; margin-bottom: 6px;">
          📍 ${grupo.nomeExibicao} (${qtd} ${qtd === 1 ? 'projeto' : 'projetos'})
        </div>
        <ul style="padding-left: 16px; margin: 0; font-size: 11.5px; max-height: 150px; overflow-y: auto;">
          ${listaHtml}
        </ul>
      </div>
    `;

    L.marker(coords, { icon: iconeCustom })
      .addTo(mapaCearaInstance)
      .bindPopup(popupHtml);
  }
}

// 2. ANIMAÇÃO AUTOMÁTICA DAS PRÓXIMAS VISITAS
function initVisitasTicker() {
  const items = document.querySelectorAll('.ticker-item');
  const toggleBtn = document.getElementById('toggleTickerBtn');
  if (items.length <= 1) return;

  let current = 0;
  let paused = false;

  setInterval(() => {
    if (paused) return;
    items[current].classList.remove('active');
    current = (current + 1) % items.length;
    items[current].classList.add('active');
    items[current].scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, 3500);

  if (toggleBtn) {
    toggleBtn.addEventListener('click', () => {
      paused = !paused;
      toggleBtn.textContent = paused ? '▶️' : '⏯️';
    });
  }
}

// 3. BUSCA E FILTROS DA TABELA
function initFilters() {
  const searchInput = document.getElementById('globalSearch');
  const statusSelect = document.getElementById('statusFilter');
  const parcelasSelect = document.getElementById('parcelasFilter');
  const gestorSelect = document.getElementById('gestorFilter');
  const rows = document.querySelectorAll('#projetosTable tbody tr');

  // Ordem cronológica das etapas no ciclo de vida do FDID
  const ORDEM_ETAPAS = {
    'Aguardando Convocação': 1,
    'Convocado': 2,
    'Aguardando Formalização': 3,
    'Formalizado': 4,
    'Em Execução (1ª Parcela)': 5,
    'Prestação de Contas (1ª Parcela)': 6,
    'Em Execução (2ª Parcela)': 7,
    'Prestação de Contas Final': 8,
    'Prestação Aprovada': 9,
    'Prestação Aprovada com Ressalvas': 9,
    'Prestação Reprovada': 9
  };

  let currentStatus = 'todos';
  let currentParcelas = 'todas';
  let currentGestor = 'todos';
  let currentTerm = '';

  function applyFilters() {
    rows.forEach(row => {
      const rowStatus = row.dataset.status;
      const rowParcelas = row.dataset.parcelas;
      const rowGestor = row.dataset.gestor;
      const rowSearch = row.dataset.search;

      let matchStatus = false;
      if (currentStatus === 'todos') {
        matchStatus = true;
      } else if (currentStatus === 'Aguardando Convocação') {
        // Etapa 1 mostra apenas quem ainda não foi convocado
        matchStatus = rowStatus === 'Aguardando Convocação';
      } else if (currentStatus.startsWith('Prestação ') && !currentStatus.startsWith('Prestação de Contas')) {
        // Desfechos finais (Aprovada, Ressalvas, Reprovada) filtram pelo resultado exato
        matchStatus = rowStatus === currentStatus;
      } else {
        // Etapas intermediárias (Convocado, Formalizado, Em Execução, etc.) mostram quem já atingiu ou passou daquela fase
        const nivelLinha = ORDEM_ETAPAS[rowStatus] || 0;
        const nivelFiltro = ORDEM_ETAPAS[currentStatus] || 0;
        matchStatus = nivelLinha >= nivelFiltro;
      }

      const matchParcelas = currentParcelas === 'todas' || rowParcelas === currentParcelas;
      const matchGestor = currentGestor === 'todos' || rowGestor === currentGestor;
      const matchSearch = currentTerm === '' || rowSearch.includes(currentTerm);

      row.style.display = (matchStatus && matchParcelas && matchGestor && matchSearch) ? '' : 'none';
    });
  }

  statusSelect?.addEventListener('change', (e) => {
    currentStatus = e.target.value;
    applyFilters();
  });

  parcelasSelect?.addEventListener('change', (e) => {
    currentParcelas = e.target.value;
    applyFilters();
  });

  gestorSelect?.addEventListener('change', (e) => {
    currentGestor = e.target.value;
    applyFilters();
  });

  searchInput?.addEventListener('input', (e) => {
    currentTerm = e.target.value.toLowerCase().trim();
    applyFilters();
  });
}

//// 4. MODAL E GRAVAÇÃO EM TEMPO REAL NO MYSQL
window.abrirModalEdicao = function (btn) {
  const p = JSON.parse(btn.dataset.projeto);

  document.getElementById('edit_id').value = p.id;
  document.getElementById('modalTitle').textContent = `#${p.id} — ${p.nome_projeto || p.prop_entidade}`;
  document.getElementById('modalSubtitle').textContent = `Entidade: ${p.prop_entidade}`;

  const statusInicial = (p.status && p.status.trim() !== '' && p.status !== 'Aguardando')
    ? p.status.trim()
    : (p.data_vigencia_iso ? 'Formalizado' : 'Aguardando Convocação');
  document.getElementById('edit_status').value = statusInicial;

  document.getElementById('edit_gestor').value = p.gestor || '';
  document.getElementById('edit_numero_processo').value = p.numero_processo || '';
  document.getElementById('edit_valor_total_projeto').value = p.valor_total_projeto || 0;
  document.getElementById('edit_data_vigencia').value = p.data_vigencia_iso || '';
  document.getElementById('edit_visitas_agendadas').value = p.visitas_agendadas_iso || '';
  document.getElementById('edit_primeira_parcela_paga').value = p.primeira_parcela_paga || 'Não';
  document.getElementById('edit_valor_primeira_parcela').value = p.valor_primeira_parcela || 0;
  document.getElementById('edit_segunda_parcela_paga').value = p.segunda_parcela_paga || 'Não';
  document.getElementById('edit_valor_segunda_parcela').value = p.valor_segunda_parcela || 0;
  document.getElementById('edit_visita_realizada').value = p.visita_realizada || 'Não';
  document.getElementById('edit_quantidade_visitas').value = p.quantidade_visitas || 0;
  document.getElementById('edit_data_visitas').value = p.data_visitas || '';
  document.getElementById('edit_visita_realizada_por').value = p.visita_realizada_por || '';

  document.getElementById('editModal').classList.add('open');
};

window.fecharModalEdicao = function () {
  document.getElementById('editModal').classList.remove('open');
};

function initEditForm() {
  const form = document.getElementById('editForm');
  const btnSalvar = document.getElementById('btnSalvarMysql');

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const id = document.getElementById('edit_id').value;

    const payload = {
      status: document.getElementById('edit_status').value,
      gestor: document.getElementById('edit_gestor').value.trim(),
      numero_processo: document.getElementById('edit_numero_processo').value.trim(),
      valor_total_projeto: document.getElementById('edit_valor_total_projeto').value,
      data_vigencia: document.getElementById('edit_data_vigencia').value || null,
      visitas_agendadas: document.getElementById('edit_visitas_agendadas').value || null,
      primeira_parcela_paga: document.getElementById('edit_primeira_parcela_paga').value,
      valor_primeira_parcela: document.getElementById('edit_valor_primeira_parcela').value,
      segunda_parcela_paga: document.getElementById('edit_segunda_parcela_paga').value,
      valor_segunda_parcela: document.getElementById('edit_valor_segunda_parcela').value,
      visita_realizada: document.getElementById('edit_visita_realizada').value,
      quantidade_visitas: document.getElementById('edit_quantidade_visitas').value,
      data_visitas: document.getElementById('edit_data_visitas').value.trim(),
      visita_realizada_por: document.getElementById('edit_visita_realizada_por').value.trim()
    };

    btnSalvar.disabled = true;
    btnSalvar.textContent = 'Salvando no MySQL...';

    try {
      const response = await fetch(`/api/projetos/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });

      const result = await response.json();

      if (!response.ok || !result.ok) {
        throw new Error(result.message || 'Falha ao atualizar');
      }

      window.location.reload();
    } catch (err) {
      alert('Erro ao salvar no banco: ' + err.message);
      btnSalvar.disabled = false;
      btnSalvar.textContent = '💾 Salvar no MySQL';
    }
  });
}
// =========================================================
// AGENDAMENTO, EXCLUSÃO E CONCLUSÃO RÁPIDA DE VISITAS
// =========================================================
function abrirModalAgendamento(projetoId = '') {
  const modal = document.getElementById('agendaModal');
  const select = document.getElementById('agenda_projeto_id');
  const inputData = document.getElementById('agenda_data_visita');

  select.value = projetoId ? String(projetoId) : '';
  inputData.value = '';
  modal.classList.add('open');
}

function fecharModalAgendamento() {
  document.getElementById('agendaModal').classList.remove('open');
}

document.getElementById('agendaForm')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const id = document.getElementById('agenda_projeto_id').value;
  const data_visita = document.getElementById('agenda_data_visita').value;

  if (!id || !data_visita) return;

  try {
    const res = await fetch(`/api/projetos/${id}/visita`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ data_visita })
    });
    const json = await res.json();
    if (!json.ok) throw new Error(json.message);

    window.location.reload();
  } catch (err) {
    alert('Erro ao agendar: ' + err.message);
  }
});

async function excluirVisitaRapida(id, nomeProjeto) {
  if (!confirm(`Deseja excluir a visita agendada do projeto "${nomeProjeto}"?`)) return;

  try {
    const res = await fetch(`/api/projetos/${id}/visita`, {
      method: 'DELETE'
    });
    const json = await res.json();
    if (!json.ok) throw new Error(json.message);

    window.location.reload();
  } catch (err) {
    alert('Erro ao excluir visita: ' + err.message);
  }
}

async function concluirVisitaRapida(id, nomeProjeto) {
  if (!confirm(`Confirmar que a visita agendada ao projeto "${nomeProjeto}" foi realizada?\n\nIsso vai somar +1 visita realizada e registrar a data automaticamente.`)) return;

  try {
    const res = await fetch(`/api/projetos/${id}/visita/concluir`, {
      method: 'PATCH'
    });
    const json = await res.json();
    if (!json.ok) throw new Error(json.message);

    window.location.reload();
  } catch (err) {
    alert('Erro ao concluir visita: ' + err.message);
  }
}