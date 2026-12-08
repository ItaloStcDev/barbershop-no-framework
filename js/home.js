import { supabase } from './supabase.js'

const SALON_SLUG = 'salao-2-irmaos'

const gridEl = document.getElementById('services-grid')
const statusEl = document.getElementById('status-msg')

function formatarDuracao(minutos) {
  const h = Math.floor(minutos / 60)
  const m = minutos % 60
  if (h > 0 && m > 0) return `${h} horas ${m} minutos`
  if (h > 0 && h < 2) return `${h} hora`
  if (h >= 2) return `${h} horas`
  return `${m} minutos`
}

function formatarPreco(valor) {
  return Number(valor).toFixed(2).replace('.', ',')
}

async function iniciarVitrine() {
  // 1. Busca o salão pelo slug
    const { data: salon, error: salonError } = await supabase
    .from('salons')
    .select('id, name')
    .eq('slug', SALON_SLUG)
    .single()

    if (salonError || !salon) {
    console.error('Detalhe do erro:', salonError)
    statusEl.textContent = salonError
      ? `Erro ao buscar salão: ${salonError.message}`
      : 'Estabelecimento não encontrado.'
    statusEl.classList.add('erro')
    return
  }

  verificarAcessoAdmin(salon.id)

  // 2. Busca apenas os serviços daquele salon_id
  const { data: services, error: servError } = await supabase
    .from('services')
    .select('id, name, description, price, duration')
    .eq('salon_id', salon.id)
    .eq('active', true)
    .order('id', { ascending: true })

    if (servError) {
    statusEl.textContent = `Erro ao carregar serviços: ${servError.message}`
    statusEl.classList.add('erro')
    return
  }

    statusEl.style.display = 'none'

    gridEl.innerHTML = services
    .map(
      (item) => `
      <article class="card">
        <div>
          <h3>${item.name}</h3>
          <p class="desc">${item.description || ''}</p>
          <div class="meta">
            <span class="duration">${formatarDuracao(item.duration)}</span>
            <strong class="price">R$ ${formatarPreco(item.price)}</strong>
          </div>
        </div>
        <a href="agendar.html?serviceId=${item.id}" class="btn-agendar">
          Agendar
        </a>
      </article>
    `
    )
    .join('')
}

async function verificarAcessoAdmin(salonId) {
  const { data: { session } } = await supabase.auth.getSession()
  if (!session) return

  const { data: profile } = await supabase
    .from('profiles')
    .select('role, salon_id')
    .eq('id', session.user.id)
    .single()

  if (profile?.role === 'admin' && profile?.salon_id === salonId) {
    const adminLink = document.getElementById('nav-admin')
    if (adminLink) adminLink.style.display = 'inline-block'
  }
}

iniciarVitrine()