import { supabase } from './supabase.js'

const SALON_SLUG = 'salao-2-irmaos'
// Cole aqui o User UID do usuário de teste criado em Authentication > Users
const TEST_PROFILE_ID = 'COLE-AQUI-O-UUID-DO-USUARIO-DE-TESTE'

const serviceId = new URLSearchParams(window.location.search).get('serviceId')

const loadingEl = document.getElementById('loading-msg')
const boxEl = document.getElementById('booking-box')
const dateInput = document.getElementById('date-input')
const slotsGrid = document.getElementById('slots-grid')
const slotsStatus = document.getElementById('slots-status')
const notesInput = document.getElementById('notes-input')
const feedbackEl = document.getElementById('form-feedback')
const btnSubmit = document.getElementById('btn-submit')
const formEl = document.getElementById('booking-form')

let currentSalon = null
let currentService = null
let selectedTime = ''

function horaParaMinutos(horaStr) {
  const [h, m] = horaStr.split(':').map(Number)
  return h * 60 + m
}

function minutosParaHora(totalMin) {
  const h = String(Math.floor(totalMin / 60)).padStart(2, '0')
  const m = String(totalMin % 60).padStart(2, '0')
  return `${h}:${m}`
}

function dataHojeLocal() {
  const hoje = new Date()
  const ano = hoje.getFullYear()
  const mes = String(hoje.getMonth() + 1).padStart(2, '0')
  const dia = String(hoje.getDate()).padStart(2, '0')
  return `${ano}-${mes}-${dia}`
}

async function inicializar() {
    if (!serviceId) {
        loadingEl.textContent = 'Nenhum serviço selecionado.'
    }

  // 1. Busca configurações do salão (horário de abertura, fechamento, intervalo)
  const { data: salon, error: salonErr } = await supabase
    .from('salons')
    .select('id, name, open_min, close_min, slot_interval')
    .eq('slug', SALON_SLUG)
    .single()

  if (salonErr || !salon) {
    loadingEl.textContent = 'Erro ao carregar estabelecimento.'
    return
  }
  currentSalon = salon

  // 2. Busca o serviço específico deste salão
  const { data: service, error: srvErr } = await supabase
    .from('services')
    .select('id, name, description, price, duration')
    .eq('id', serviceId)
    .eq('salon_id', salon.id)
    .single()

  if (srvErr || !service) {
    loadingEl.textContent = 'Serviço não encontrado neste salão.'
    return
  }
  currentService = service

  // Preenche o resumo na tela
  document.getElementById('srv-name').textContent = service.name
  document.getElementById('srv-desc').textContent = service.description || ''
  document.getElementById('srv-duration').textContent = `${service.duration} min`
  document.getElementById('srv-price').textContent = `R$ ${Number(service.price).toFixed(2).replace('.', ',')}`

  loadingEl.style.display = 'none'
  boxEl.style.display = 'block'

  // Define data inicial como hoje e carrega horários
  const hoje = dataHojeLocal()
  dateInput.min = hoje
  dateInput.value = hoje
  await carregarHorariosLivres(hoje)

    const { data: authData } = await supabase.auth.getUser()
    if (!authData?.user) {
        const retorno = encodeURIComponent(`agendar.html?serviceId=${serviceId}`)
        window.location.href = `login.html?redirect=${retorno}`
        return
    }
} //formE

async function carregarHorariosLivres(dataIso) {
  selectedTime = ''
  btnSubmit.disabled = true
  slotsGrid.innerHTML = ''
  slotsStatus.textContent = 'Buscando horários...'

  // Busca apenas agendamentos deste salon_id no dia selecionado
    const { data: ocupados, error } = await supabase
    .from('appointments')
    .select('scheduled_at, services(duration)')
    .eq('salon_id', currentSalon.id)
    .gte('scheduled_at', `${dataIso} 00:00:00`)
    .lte('scheduled_at', `${dataIso} 23:59:59`)
    .neq('status', 'cancelado')

    if (error) {
    slotsStatus.textContent = `Erro ao consultar agenda: ${error.message}`
    return
    }

    const intervalosOcupados = ocupados.map((item) => {
        const [, horaCompleta] = item.scheduled_at.split('T')
        const inicio = horaParaMinutos(horaCompleta.slice(0, 5))
        const duracao = item.services?.duration || 30
        return { inicio, fim: inicio + duracao }
    })

    const livres = []
    const duracaoNovo = currentService.duration

    for (
        let min = currentSalon.open_min;
        min + duracaoNovo <= currentSalon.close_min;
        min += currentSalon.slot_interval
    ){
        const novoInicio = min
        const novoFim = min + duracaoNovo

        const conflito = intervalosOcupados.some(
            (oc) => novoInicio < oc.fim && novoFim > oc.inicio
        )

    if (!conflito) {
        livres.push(minutosParaHora(novoInicio))
    }
}

  if (livres.length === 0) {
    slotsStatus.textContent = 'Nenhum horário disponível com tempo suficiente nesta data.'
    return
  }

  slotsStatus.textContent = ''
  slotsGrid.innerHTML = livres
    .map((hora) => `<button type="button" class="slot-btn" data-hora="${hora}">${hora}</button>`)
    .join('')
}

// Seleção de horário via delegação de evento
slotsGrid.addEventListener('click', (e) => {
    const btn = e.target.closest('.slot-btn')
    if (!btn) return

  document.querySelectorAll('.slot-btn').forEach((b) => b.classList.remove('ativo'))
  btn.classList.add('ativo')
  selectedTime = btn.dataset.hora
  btnSubmit.disabled = false
})

// Recarrega horários ao mudar a data
dateInput.addEventListener('change', (e) => {
  if (e.target.value) carregarHorariosLivres(e.target.value)
})

// Grava o agendamento vinculado ao salon_id
formEl.addEventListener('submit', async (e) => {
  e.preventDefault()
  if (!selectedTime || !dateInput.value) return

  btnSubmit.disabled = true
  btnSubmit.textContent = 'Salvando...'
  feedbackEl.textContent = ''

  // 1. Garante que a sessão do cliente continua ativa antes de gravar
  const { data: authData, error: authError } = await supabase.auth.getUser()
  if (authError || !authData?.user) {
    const retorno = encodeURIComponent(`agendar.html?serviceId=${serviceId}`)
    window.location.href = `login.html?redirect=${retorno}`
    return
  }

  // 2. Insere o agendamento vinculado ao salão e ao profile_id autenticado
  const { error } = await supabase.from('appointments').insert({
    salon_id: currentSalon.id,
    profile_id: authData.user.id,
    service_id: currentService.id,
    scheduled_at: `${dateInput.value} ${selectedTime}:00`,
    notes: notesInput.value.trim() || null
  })

  if (error) {
    feedbackEl.textContent = `Erro ao agendar: ${error.message}`
    btnSubmit.disabled = false
    btnSubmit.textContent = 'Confirmar Agendamento'
    return
  }

  // 3. Redireciona para o histórico do cliente
  const dataBr = dateInput.value.split('-').reverse().join('/')
  alert(`Horário confirmado no ${currentSalon.name} para ${dataBr} às ${selectedTime}!`)
  window.location.href = 'meus-agendamentos.html'
})

inicializar()