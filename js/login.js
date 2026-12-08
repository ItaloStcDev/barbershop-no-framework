import { supabase } from './supabase.js'

const redirectParam = new URLSearchParams(window.location.search).get('redirect') || 'meus-agendamentos.html'

const btnGoogle = document.getElementById('btn-google')
const tabLogin = document.getElementById('tab-login')
const tabRegister = document.getElementById('tab-register')
const registerFields = document.getElementById('register-fields')
const nameInput = document.getElementById('name-input')
const phoneInput = document.getElementById('phone-input')
const emailInput = document.getElementById('email-input')
const passwordInput = document.getElementById('password-input')
const authForm = document.getElementById('auth-form')
const btnAuth = document.getElementById('btn-auth')
const feedbackEl = document.getElementById('auth-feedback')

let modoCadastro = false

// 1. Login automático via Google OAuth
btnGoogle.addEventListener('click', async () => {
  feedbackEl.textContent = ''
  btnGoogle.disabled = true

  // Guarda para onde o cliente deve ir depois de validar no Google
  localStorage.setItem('salao_oauth_redirect', redirectParam)

  const callbackUrl = new URL('cadastro-google.html', window.location.href).href

  const { error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo: callbackUrl
    }
  })

  if (error) {
    localStorage.removeItem('salao_oauth_redirect')
    feedbackEl.textContent = `Erro ao conectar com Google: ${error.message}`
    btnGoogle.disabled = false
  }
})

// 2. Alternância entre Entrar e Criar Conta por E-mail
function alternarModo(cadastro) {
  modoCadastro = cadastro
  feedbackEl.textContent = ''
  registerFields.style.display = cadastro ? 'block' : 'none'
  nameInput.required = cadastro
  tabLogin.classList.toggle('ativo', !cadastro)
  tabRegister.classList.toggle('ativo', cadastro)
  btnAuth.textContent = cadastro ? 'Cadastrar e Entrar' : 'Entrar'
}

tabLogin.addEventListener('click', () => alternarModo(false))
tabRegister.addEventListener('click', () => alternarModo(true))

authForm.addEventListener('submit', async (e) => {
  e.preventDefault()
  feedbackEl.textContent = ''
  btnAuth.disabled = true
  btnAuth.textContent = 'Aguarde...'

  const email = emailInput.value.trim()
  const password = passwordInput.value

  if (modoCadastro) {
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: {
          full_name: nameInput.value.trim(),
          phone: phoneInput.value.trim() || null
        }
      }
    })

    if (error) {
      feedbackEl.textContent = `Erro ao cadastrar: ${error.message}`
      btnAuth.disabled = false
      btnAuth.textContent = 'Cadastrar e Entrar'
      return
    }

    if (!data.session) {
      feedbackEl.style.color = '#15803d'
      feedbackEl.textContent = 'Conta criada! Verifique seu e-mail para confirmar.'
      btnAuth.disabled = false
      btnAuth.textContent = 'Cadastrar e Entrar'
      return
    }
  } else {
    const { error } = await supabase.auth.signInWithPassword({ email, password })

    if (error) {
      feedbackEl.textContent = 'E-mail ou senha inválidos.'
      btnAuth.disabled = false
      btnAuth.textContent = 'Entrar'
      return
    }
  }

  window.location.href = redirectParam
})