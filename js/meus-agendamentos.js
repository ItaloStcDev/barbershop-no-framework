import { supabase } from './supabase.js'

const SALON_SLUG = 'salao-2-irmaos'

const statusEl = document.getElementById('appointments-status')
const listEl = document.getElementById('appointments-list')
const greetingEl = document.getElementById('user-greeting')
const btnLogout = document.getElementById('btn-logout')

// Elementos de edição de perfil
const btnToggleProfile = document.getElementById('btn-toggle-profile')
const profileEditCard = document.getElementById('profile-edit-card')
const profileForm = document.getElementById('profile-form')
const profileNameInput = document.getElementById('profile-name')
const profilePhoneInput = document.getElementById('profile-phone')
const profileEmailInput = document.getElementById('profile-email')
const profileFeedback = document.getElementById('profile-feedback')
const btnSaveProfile = document.getElementById('btn-save-profile')
const btnCancelProfile = document.getElementById('btn-cancel-profile')

let currentUser = null
let currentSalon = null
let currentProfile = { full_name: '', phone: '' }

function formatarDataHora(scheduledAt) {
  const [dataIso, horaFull] = scheduledAt.replace(' ', 'T').split('T')
  const dataBr = dataIso.split('-').reverse().join('/')
  const hora = horaFull.slice(0, 5)
  return { dataBr, hora }
}

function aplicarMascaraTelefone(valor) {
  const digitos = valor.replace(/\D/g, '').slice(0, 11)
  if (digitos.length <= 2) return digitos
  if (digitos.length <= 7) return `(${digitos.slice(0, 2)}) ${digitos.slice(2)}`
  return `(${digitos.slice(0, 2)}) ${digitos.slice(2, 7)}-${digitos.slice(7)}`
}

function validarTelefone(valor) {
  const digitos = valor.replace(/\D/g, '')
  return digitos.length === 10 || digitos.length === 11
}

function atualizarSaudacao() {
  const nome = currentProfile.full_name || 'Cliente'
  const telInfo = currentProfile.phone ? ` • WhatsApp: ${currentProfile.phone}` : ''
  greetingEl.textContent = `Olá, ${nome}${telInfo}`
}

profilePhoneInput.addEventListener('input', (e) => {
  e.target.value = aplicarMascaraTelefone(e.target.value)
})

// Abre/fecha o painel preenchendo com os dados atuais salvos
btnToggleProfile.addEventListener('click', () => {
  const estaAberto = profileEditCard.style.display === 'block'
  if (estaAberto) {
    profileEditCard.style.display = 'none'
    return
  }

  profileFeedback.textContent = ''
  profileNameInput.value = currentProfile.full_name || ''
  profilePhoneInput.value = currentProfile.phone || ''
  profileEmailInput.value = currentUser.email || ''
  profileEditCard.style.display = 'block'
  profileNameInput.focus()
})

btnCancelProfile.addEventListener('click', () => {
  profileEditCard.style.display = 'none'
  profileFeedback.textContent = ''
})

profileForm.addEventListener('submit', async (e) => {
  e.preventDefault()
  profileFeedback.textContent = ''

  const novoNome = profileNameInput.value.trim()
  const novoTelefone = aplicarMascaraTelefone(profilePhoneInput.value)

  if (novoNome.length < 2) {
    profileFeedback.className = 'erro'
    profileFeedback.textContent = 'Informe seu nome completo.'
    return
  }

  if (!validarTelefone(novoTelefone)) {
    profileFeedback.className = 'erro'
    profileFeedback.textContent = 'Digite um WhatsApp válido com DDD (ex: (75) 99999-9999).'
    return
  }

  btnSaveProfile.disabled = true
  btnSaveProfile.textContent = 'Salvando...'

  const { error } = await supabase
    .from('profiles')
    .upsert({
      id: currentUser.id,
      full_name: novoNome,
      phone: novoTelefone
    })

  btnSaveProfile.disabled = false
  btnSaveProfile.textContent = 'Salvar Alterações'

  if (error) {
    profileFeedback.className = 'erro'
    profileFeedback.textContent = `Erro ao atualizar dados: ${error.message}`
    return
  }

  currentProfile.full_name = novoNome
  currentProfile.phone = novoTelefone
  atualizarSaudacao()

  profileFeedback.className = 'sucesso'
  profileFeedback.textContent = 'Dados atualizados com sucesso!'

  setTimeout(() => {
    profileEditCard.style.display = 'none'
    profileFeedback.textContent = ''
  }, 1200)
})

async function inicializar() {
  const { data: authData } = await supabase.auth.getUser()
  if (!authData?.user) {
    window.location.href = 'login.html?redirect=meus-agendamentos.html'
    return
  }
  currentUser = authData.user

  const [profileRes, salonRes] = await Promise.all([
    supabase.from('profiles').select('full_name, phone').eq('id', currentUser.id).maybeSingle(),
    supabase.from('salons').select('id, name').eq('slug', SALON_SLUG).single()
  ])

  if (profileRes.data) {
    currentProfile = {
      full_name: profileRes.data.full_name || '',
      phone: profileRes.data.phone || ''
    }
  }
  atualizarSaudacao()

  if (salonRes.error || !salonRes.data) {
    statusEl.textContent = 'Estabelecimento não encontrado.'
    statusEl.classList.add('erro')
    return
  }
  currentSalon = salonRes.data

  await carregarAgendamentos()
}

async function carregarAgendamentos() {
  statusEl.style.display = 'block'
  statusEl.textContent = 'Carregando seus horários...'
  listEl.innerHTML = ''

  const { data, error } = await supabase
    .from('appointments')
    .select('id, scheduled_at, status, notes, services(name, price, duration)')
    .eq('salon_id', currentSalon.id)
    .eq('profile_id', currentUser.id)
    .order('scheduled_at', { ascending: false })

  if (error) {
    statusEl.textContent = `Erro ao buscar agendamentos: ${error.message}`
    statusEl.classList.add('erro')
    return
  }

  if (!data || data.length === 0) {
    statusEl.textContent = 'Você ainda não possui agendamentos neste estabelecimento.'
    return
  }

  statusEl.style.display = 'none'

  listEl.innerHTML = data
    .map((item) => {
      const { dataBr, hora } = formatarDataHora(item.scheduled_at)
      const preco = Number(item.services?.price || 0).toFixed(2).replace('.', ',')
      const podeCancelar = item.status === 'pendente' || item.status === 'confirmado'

      return `
        <article class="appointment-item">
          <div class="apt-info">
            <div class="apt-top">
              <h3>${item.services?.name || 'Serviço'}</h3>
              <span class="badge status-${item.status}">${item.status}</span>
            </div>
            <p class="apt-datetime">Dia <strong>${dataBr}</strong> às <strong>${hora}</strong> (${item.services?.duration} min)</p>
            <p class="apt-price">Valor: R$ ${preco}</p>
            ${item.notes ? `<p class="apt-notes">Obs: ${item.notes}</p>` : ''}
          </div>

          ${
            podeCancelar
              ? `<button type="button" class="btn-cancelar" data-id="${item.id}">Cancelar</button>`
              : ''
          }
        </article>
      `
    })
    .join('')
}

listEl.addEventListener('click', async (e) => {
  const btn = e.target.closest('.btn-cancelar')
  if (!btn) return

  const confirmar = confirm('Deseja realmente cancelar este horário?')
  if (!confirmar) return

  btn.disabled = true
  btn.textContent = 'Cancelando...'

  const { error } = await supabase
    .from('appointments')
    .update({ status: 'cancelado' })
    .eq('id', btn.dataset.id)

  if (error) {
    alert(`Erro ao cancelar: ${error.message}`)
    btn.disabled = false
    btn.textContent = 'Cancelar'
    return
  }

  await carregarAgendamentos()
})

btnLogout.addEventListener('click', async () => {
  await supabase.auth.signOut()
  window.location.href = 'index.html'
})

inicializar()