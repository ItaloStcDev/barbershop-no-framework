import { supabase } from './supabase.js'

const SALON_SLUG = 'salao-2-irmaos'

const statusEl = document.getElementById('appointments-status')
const listEl = document.getElementById('appointments-list')
const greetingEl = document.getElementById('user-greeting')
const btnLogout = document.getElementById('btn-logout')

let currentUser = null
let currentSalon = null

function formatarDataHora(scheduledAt) {
  const [dataIso, horaFull] = scheduledAt.replace(' ', 'T').split('T')
  const dataBr = dataIso.split('-').reverse().join('/')
  const hora = horaFull.slice(0, 5)
  return { dataBr, hora }
}

async function inicializar() {
  // 1. Verifica sessão ativa
  const { data: authData } = await supabase.auth.getUser()
  if (!authData?.user) {
    window.location.href = 'login.html?redirect=meus-agendamentos.html'
    return
  }
  currentUser = authData.user

  // 2. Busca o perfil do cliente e o salão em paralelo
  const [profileRes, salonRes] = await Promise.all([
    supabase.from('profiles').select('full_name').eq('id', currentUser.id).single(),
    supabase.from('salons').select('id, name').eq('slug', SALON_SLUG).single()
  ])

  if (profileRes.data) {
    greetingEl.textContent = `Olá, ${profileRes.data.full_name}. Confira seus horários no ${salonRes.data?.name || 'salão'}.`
  }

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

// Cancelamento sem deletar registro (preserva histórico)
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