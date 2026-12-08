import { supabase } from './supabase.js'

const SALON_SLUG = 'salao-2-irmaos'

// Elementos gerais e abas
const greetingEl = document.getElementById('admin-greeting')
const btnLogout = document.getElementById('btn-logout')
const navTabAgenda = document.getElementById('nav-tab-agenda')
const navTabServicos = document.getElementById('nav-tab-servicos')
const navTabHorarios = document.getElementById('nav-tab-horarios')
const sectionAgenda = document.getElementById('section-agenda')
const sectionServicos = document.getElementById('section-servicos')
const sectionHorarios = document.getElementById('section-horarios')

// Elementos da Agenda
const dateInput = document.getElementById('admin-date')
const btnHoje = document.getElementById('btn-hoje')
const statusEl = document.getElementById('admin-status')
const listEl = document.getElementById('admin-list')
const summaryBar = document.getElementById('summary-bar')

// Elementos do Catálogo de Serviços
const serviceForm = document.getElementById('service-form')
const serviceFormTitle = document.getElementById('service-form-title')
const srvNameInput = document.getElementById('srv-name-input')
const srvPriceInput = document.getElementById('srv-price-input')
const srvDurationInput = document.getElementById('srv-duration-input')
const srvDescInput = document.getElementById('srv-desc-input')
const serviceFeedback = document.getElementById('service-feedback')
const btnSaveService = document.getElementById('btn-save-service')
const btnCancelEdit = document.getElementById('btn-cancel-edit')
const servicesAdminStatus = document.getElementById('services-admin-status')
const servicesAdminList = document.getElementById('services-admin-list')

// Elementos dos Horários do Salão
const hoursForm = document.getElementById('hours-form')
const salonOpenInput = document.getElementById('salon-open-input')
const salonCloseInput = document.getElementById('salon-close-input')
const salonIntervalInput = document.getElementById('salon-interval-input')
const hoursFeedback = document.getElementById('hours-feedback')
const btnSaveHours = document.getElementById('btn-save-hours')

let currentSalon = null
let catalogCache = []
let editingServiceId = null

// ========================
// FUNÇÕES AUXILIARES
// ========================
function dataHojeLocal() {
  const hoje = new Date()
  const ano = hoje.getFullYear()
  const mes = String(hoje.getMonth() + 1).padStart(2, '0')
  const dia = String(hoje.getDate()).padStart(2, '0')
  return `${ano}-${mes}-${dia}`
}

function extrairHora(scheduledAt) {
  const [, horaFull] = scheduledAt.replace(' ', 'T').split('T')
  return horaFull.slice(0, 5)
}

function horaParaMinutos(horaStr) {
  const [h, m] = horaStr.split(':').map(Number)
  return h * 60 + m
}

function minutosParaHora(totalMin) {
  const h = String(Math.floor(totalMin / 60)).padStart(2, '0')
  const m = String(totalMin % 60).padStart(2, '0')
  return `${h}:${m}`
}

function formatarLinkWhatsApp(telefone) {
  if (!telefone) return null
  const digitos = telefone.replace(/\D/g, '')
  const numeroCompleto = digitos.startsWith('55') ? digitos : `55${digitos}`
  return `https://wa.me/${numeroCompleto}`
}

// ========================
// NAVEGAÇÃO ENTRE ABAS
// ========================
function alternarAba(aba) {
  navTabAgenda.classList.toggle('ativo', aba === 'agenda')
  navTabServicos.classList.toggle('ativo', aba === 'servicos')
  navTabHorarios.classList.toggle('ativo', aba === 'horarios')

  sectionAgenda.style.display = aba === 'agenda' ? 'block' : 'none'
  sectionServicos.style.display = aba === 'servicos' ? 'block' : 'none'
  sectionHorarios.style.display = aba === 'horarios' ? 'block' : 'none'

  if (aba === 'servicos') {
    carregarCatalogoServicos()
  } else if (aba === 'horarios') {
    preencherFormularioHorarios()
  }
}

navTabAgenda.addEventListener('click', () => alternarAba('agenda'))
navTabServicos.addEventListener('click', () => alternarAba('servicos'))
navTabHorarios.addEventListener('click', () => alternarAba('horarios'))

// ========================
// INICIALIZAÇÃO E GUARDA
// ========================
async function inicializar() {
  const { data: authData, error: authErr } = await supabase.auth.getUser()
  if (authErr || !authData?.user) {
    window.location.replace('login.html?redirect=admin.html')
    return
  }

  const [salonRes, profileRes] = await Promise.all([
    supabase
      .from('salons')
      .select('id, name, open_min, close_min, slot_interval')
      .eq('slug', SALON_SLUG)
      .single(),
    supabase
      .from('profiles')
      .select('full_name, role, salon_id')
      .eq('id', authData.user.id)
      .single()
  ])

  const salon = salonRes.data
  const profile = profileRes.data

  if (!salon || !profile || profile.role !== 'admin' || profile.salon_id !== salon.id) {
    alert('Acesso restrito aos barbeiros do estabelecimento.')
    window.location.replace('index.html')
    return
  }

  currentSalon = salon
  greetingEl.textContent = `Barbeiro: ${profile.full_name} • ${salon.name}`
  summaryBar.style.display = 'grid'

  const hoje = dataHojeLocal()
  dateInput.value = hoje
  await carregarAgendaDoDia(hoje)
}

// ========================
// MÓDULO 1: AGENDA DO DIA
// ========================
async function carregarAgendaDoDia(dataIso) {
  statusEl.style.display = 'block'
  statusEl.classList.remove('erro')
  statusEl.textContent = 'Carregando agenda...'
  listEl.innerHTML = ''

  const { data, error } = await supabase
    .from('appointments')
    .select('id, scheduled_at, status, notes, profiles(full_name, phone), services(name, price, duration)')
    .eq('salon_id', currentSalon.id)
    .gte('scheduled_at', `${dataIso} 00:00:00`)
    .lte('scheduled_at', `${dataIso} 23:59:59`)
    .order('scheduled_at', { ascending: true })

  if (error) {
    statusEl.textContent = `Erro ao carregar agenda: ${error.message}`
    statusEl.classList.add('erro')
    return
  }

  atualizarResumo(data || [])

  if (!data || data.length === 0) {
    const dataBr = dataIso.split('-').reverse().join('/')
    statusEl.textContent = `Nenhum agendamento marcado para ${dataBr}.`
    return
  }

  statusEl.style.display = 'none'

  listEl.innerHTML = data
    .map((item) => {
      const hora = extrairHora(item.scheduled_at)
      const clienteNome = item.profiles?.full_name || 'Cliente'
      const telefone = item.profiles?.phone
      const whatsUrl = formatarLinkWhatsApp(telefone)
      const preco = Number(item.services?.price || 0).toFixed(2).replace('.', ',')

      return `
        <article class="appointment-item">
          <div class="apt-info">
            <div class="apt-top">
              <span class="time-pill">${hora}</span>
              <h3>${item.services?.name || 'Serviço'}</h3>
              <span class="badge status-${item.status}">${item.status}</span>
            </div>

            <p class="apt-client">
              Cliente: <strong>${clienteNome}</strong>
              ${
                telefone
                  ? `• <a href="${whatsUrl}" target="_blank" rel="noopener" class="whats-link">${telefone}</a>`
                  : '• <span class="sem-tel">Sem telefone</span>'
              }
            </p>

            <p class="apt-price">Duração: ${item.services?.duration} min • Valor: R$ ${preco}</p>
            ${item.notes ? `<p class="apt-notes">Obs: ${item.notes}</p>` : ''}
          </div>

          <div class="admin-actions">
            ${renderizarBotoesAgenda(item)}
          </div>
        </article>
      `
    })
    .join('')
}

function renderizarBotoesAgenda(item) {
  if (item.status === 'pendente') {
    return `
      <button type="button" class="btn-acao btn-confirm" data-id="${item.id}" data-status="confirmado">
        Confirmar
      </button>
      <button type="button" class="btn-cancelar" data-id="${item.id}" data-status="cancelado">
        Cancelar
      </button>
    `
  }

  if (item.status === 'confirmado') {
    return `
      <button type="button" class="btn-acao btn-finish" data-id="${item.id}" data-status="concluido">
        Concluir
      </button>
      <button type="button" class="btn-cancelar" data-id="${item.id}" data-status="cancelado">
        Cancelar
      </button>
    `
  }

  return ''
}

function atualizarResumo(lista) {
  const validos = lista.filter((a) => a.status !== 'cancelado')
  const ativos = lista.filter((a) => a.status === 'pendente' || a.status === 'confirmado')
  const receita = validos.reduce((soma, a) => soma + Number(a.services?.price || 0), 0)

  document.getElementById('stat-total').textContent = validos.length
  document.getElementById('stat-ativos').textContent = ativos.length
  document.getElementById('stat-receita').textContent = `R$ ${receita.toFixed(2).replace('.', ',')}`
}

listEl.addEventListener('click', async (e) => {
  const btn = e.target.closest('button[data-status]')
  if (!btn) return

  const novoStatus = btn.dataset.status
  if (novoStatus === 'cancelado' && !confirm('Cancelar este atendimento do cliente?')) {
    return
  }

  btn.disabled = true
  const textoOriginal = btn.textContent
  btn.textContent = '...'

  const { error } = await supabase
    .from('appointments')
    .update({ status: novoStatus })
    .eq('id', btn.dataset.id)

  if (error) {
    alert(`Erro ao atualizar status: ${error.message}`)
    btn.disabled = false
    btn.textContent = textoOriginal
    return
  }

  await carregarAgendaDoDia(dateInput.value)
})

dateInput.addEventListener('change', (e) => {
  if (e.target.value) carregarAgendaDoDia(e.target.value)
})

btnHoje.addEventListener('click', () => {
  const hoje = dataHojeLocal()
  dateInput.value = hoje
  carregarAgendaDoDia(hoje)
})

// ===============================
// MÓDULO 2: CATÁLOGO DE SERVIÇOS
// ===============================
async function carregarCatalogoServicos() {
  servicesAdminStatus.style.display = 'block'
  servicesAdminStatus.classList.remove('erro')
  servicesAdminStatus.textContent = 'Carregando catálogo...'
  servicesAdminList.innerHTML = ''

  const { data, error } = await supabase
    .from('services')
    .select('id, name, description, price, duration, active')
    .eq('salon_id', currentSalon.id)
    .order('active', { ascending: false })
    .order('id', { ascending: true })

  if (error) {
    servicesAdminStatus.textContent = `Erro ao carregar serviços: ${error.message}`
    servicesAdminStatus.classList.add('erro')
    return
  }

  catalogCache = data || []

  if (catalogCache.length === 0) {
    servicesAdminStatus.textContent = 'Nenhum serviço cadastrado ainda.'
    return
  }

  servicesAdminStatus.style.display = 'none'

  servicesAdminList.innerHTML = catalogCache
    .map((srv) => {
      const preco = Number(srv.price).toFixed(2).replace('.', ',')
      const statusBadge = srv.active
        ? '<span class="badge status-confirmado">Ativo</span>'
        : '<span class="badge status-cancelado">Inativo</span>'

      return `
        <article class="appointment-item ${srv.active ? '' : 'service-inactive'}">
          <div class="apt-info">
            <div class="apt-top">
              <h3>${srv.name}</h3>
              ${statusBadge}
            </div>
            <p class="apt-price">Duração: <strong>${srv.duration} min</strong> • Valor: <strong>R$ ${preco}</strong></p>
            ${srv.description ? `<p class="apt-notes">${srv.description}</p>` : ''}
          </div>

          <div class="admin-actions">
            <button type="button" class="btn-edit" data-action="edit" data-id="${srv.id}">
              Editar
            </button>
            <button
              type="button"
              class="${srv.active ? 'btn-cancelar' : 'btn-acao btn-confirm'}"
              data-action="toggle"
              data-id="${srv.id}"
            >
              ${srv.active ? 'Desativar' : 'Reativar'}
            </button>
          </div>
        </article>
      `
    })
    .join('')
}

function resetarFormularioServico() {
  editingServiceId = null
  serviceForm.reset()
  serviceFeedback.textContent = ''
  serviceFormTitle.textContent = 'Cadastrar Novo Serviço'
  btnSaveService.textContent = 'Adicionar Serviço'
  btnCancelEdit.style.display = 'none'
}

btnCancelEdit.addEventListener('click', resetarFormularioServico)

serviceForm.addEventListener('submit', async (e) => {
  e.preventDefault()
  serviceFeedback.textContent = ''
  btnSaveService.disabled = true
  btnSaveService.textContent = 'Salvando...'

  const payload = {
    name: srvNameInput.value.trim(),
    price: Number(srvPriceInput.value),
    duration: parseInt(srvDurationInput.value, 10),
    description: srvDescInput.value.trim() || null
  }

  let error = null

  if (editingServiceId) {
    const res = await supabase
      .from('services')
      .update(payload)
      .eq('id', editingServiceId)
      .eq('salon_id', currentSalon.id)
    error = res.error
  } else {
    const res = await supabase
      .from('services')
      .insert({ ...payload, salon_id: currentSalon.id })
    error = res.error
  }

  btnSaveService.disabled = false

  if (error) {
    serviceFeedback.textContent = `Erro ao salvar serviço: ${error.message}`
    btnSaveService.textContent = editingServiceId ? 'Salvar Alterações' : 'Adicionar Serviço'
    return
  }

  resetarFormularioServico()
  await carregarCatalogoServicos()
})

servicesAdminList.addEventListener('click', async (e) => {
  const btn = e.target.closest('button[data-action]')
  if (!btn) return

  const id = Number(btn.dataset.id)
  const item = catalogCache.find((s) => s.id === id)
  if (!item) return

  if (btn.dataset.action === 'edit') {
    editingServiceId = item.id
    srvNameInput.value = item.name
    srvPriceInput.value = Number(item.price).toFixed(2)
    srvDurationInput.value = item.duration
    srvDescInput.value = item.description || ''

    serviceFormTitle.textContent = `Editando: ${item.name}`
    btnSaveService.textContent = 'Salvar Alterações'
    btnCancelEdit.style.display = 'inline-block'
    serviceForm.scrollIntoView({ behavior: 'smooth' })
    return
  }

  if (btn.dataset.action === 'toggle') {
    const novoEstado = !item.active
    btn.disabled = true
    btn.textContent = '...'

    const { error } = await supabase
      .from('services')
      .update({ active: novoEstado })
      .eq('id', item.id)
      .eq('salon_id', currentSalon.id)

    if (error) {
      alert(`Erro ao alterar status do serviço: ${error.message}`)
      btn.disabled = false
      return
    }

    if (editingServiceId === item.id) {
      resetarFormularioServico()
    }

    await carregarCatalogoServicos()
  }
})

// ==================================
// MÓDULO 3: HORÁRIOS DO SALÃO
// ==================================
function preencherFormularioHorarios() {
  hoursFeedback.className = 'erro'
  hoursFeedback.textContent = ''
  salonOpenInput.value = minutosParaHora(currentSalon.open_min)
  salonCloseInput.value = minutosParaHora(currentSalon.close_min)
  salonIntervalInput.value = String(currentSalon.slot_interval)
}

hoursForm.addEventListener('submit', async (e) => {
  e.preventDefault()
  hoursFeedback.textContent = ''

  const openMin = horaParaMinutos(salonOpenInput.value)
  const closeMin = horaParaMinutos(salonCloseInput.value)
  const slotInterval = parseInt(salonIntervalInput.value, 10)

  if (closeMin <= openMin) {
    hoursFeedback.className = 'erro'
    hoursFeedback.textContent = 'O horário de fechamento deve ser posterior ao de abertura.'
    return
  }

  btnSaveHours.disabled = true
  btnSaveHours.textContent = 'Salvando...'

  const { error } = await supabase
    .from('salons')
    .update({
      open_min: openMin,
      close_min: closeMin,
      slot_interval: slotInterval
    })
    .eq('id', currentSalon.id)

  btnSaveHours.disabled = false
  btnSaveHours.textContent = 'Salvar Horários'

  if (error) {
    hoursFeedback.className = 'erro'
    hoursFeedback.textContent = `Erro ao salvar horários: ${error.message}`
    return
  }

  currentSalon.open_min = openMin
  currentSalon.close_min = closeMin
  currentSalon.slot_interval = slotInterval

  hoursFeedback.className = 'sucesso'
  hoursFeedback.textContent = 'Horários de funcionamento atualizados com sucesso!'
})

// ========================
// LOGOUT E EXECUÇÃO
// ========================
btnLogout.addEventListener('click', async () => {
  await supabase.auth.signOut()
  window.location.href = 'index.html'
})

inicializar()