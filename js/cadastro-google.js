import { supabase } from './supabase.js'

const REDIRECT_KEY = 'salao_oauth_redirect'

const loadingBox = document.getElementById('google-loading-box')
const loadingStatusText = document.getElementById('loading-status-text')
const formBox = document.getElementById('google-form-box')

const preForm = document.getElementById('google-pre-form')
const nameInput = document.getElementById('user-name-input')
const phoneInput = document.getElementById('user-phone-input')
const feedbackEl = document.getElementById('google-feedback')
const btnProceed = document.getElementById('btn-proceed-google')

let currentUser = null

function obterDestinoFinal() {
  const destino = localStorage.getItem(REDIRECT_KEY) || 'meus-agendamentos.html'
  localStorage.removeItem(REDIRECT_KEY)
  return destino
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

phoneInput.addEventListener('input', (e) => {
  e.target.value = aplicarMascaraTelefone(e.target.value)
})

async function avaliarPerfilUsuario(user) {
  currentUser = user

  const { data: profile, error } = await supabase
    .from('profiles')
    .select('full_name, phone')
    .eq('id', user.id)
    .maybeSingle()

  if (error) {
    loadingStatusText.textContent = `Erro ao verificar perfil: ${error.message}`
    loadingStatusText.classList.add('erro')
    return
  }

  // Usuário já existe e já tem WhatsApp cadastrado -> entra direto
  if (profile?.phone && profile.phone.trim() !== '') {
    window.location.replace(obterDestinoFinal())
    return
  }

  // Primeiro acesso -> pré-preenche o nome vindo do Google e pede o WhatsApp
  const nomeGoogle =
    (profile?.full_name && profile.full_name !== 'Cliente' ? profile.full_name : '') ||
    user.user_metadata?.full_name ||
    user.user_metadata?.name ||
    ''

  nameInput.value = nomeGoogle
  loadingBox.style.display = 'none'
  formBox.style.display = 'block'
  phoneInput.focus()
}

async function inicializar() {
  // 1. Tenta obter a sessão imediatamente (cobre retorno PKCE e sessões já ativas)
  const { data: { session } } = await supabase.auth.getSession()
  if (session?.user) {
    await avaliarPerfilUsuario(session.user)
    return
  }

  // 2. Se o token do Google ainda estiver na URL (#access_token ou ?code=), aguarda o evento SIGNED_IN
  const temRetornoOAuth =
    window.location.hash.includes('access_token') ||
    window.location.search.includes('code=')

  if (!temRetornoOAuth) {
    window.location.replace('login.html')
    return
  }

  const { data: { subscription } } = supabase.auth.onAuthStateChange(async (event, newSession) => {
    if (event === 'SIGNED_IN' && newSession?.user) {
      subscription.unsubscribe()
      await avaliarPerfilUsuario(newSession.user)
    }
  })
}

// Salva Nome + WhatsApp do novo usuário no Supabase
preForm.addEventListener('submit', async (e) => {
  e.preventDefault()
  feedbackEl.textContent = ''

  const nome = nameInput.value.trim()
  const telefone = aplicarMascaraTelefone(phoneInput.value)

  if (nome.length < 2) {
    feedbackEl.textContent = 'Informe seu nome de usuário.'
    return
  }

  if (!validarTelefone(telefone)) {
    feedbackEl.textContent = 'Digite um WhatsApp válido com DDD (ex: (75) 99999-9999).'
    return
  }

  btnProceed.disabled = true
  btnProceed.textContent = 'Salvando...'

  const { error } = await supabase
    .from('profiles')
    .upsert({
      id: currentUser.id,
      full_name: nome,
      phone: telefone
    })

  if (error) {
    feedbackEl.textContent = `Erro ao salvar cadastro: ${error.message}`
    btnProceed.disabled = false
    btnProceed.textContent = 'Salvar e Continuar'
    return
  }

  window.location.replace(obterDestinoFinal())
})

inicializar()