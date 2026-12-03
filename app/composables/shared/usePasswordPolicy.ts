export interface PasswordPolicy {
  min_length: number
  require_uppercase: boolean
  require_number: boolean
  require_symbol: boolean
  hints: string[]
}

export interface PasswordCheck {
  label: string
  ok: boolean
}

interface SystemStatusResponse {
  success: boolean
  data: { password: PasswordPolicy }
}

export const usePasswordPolicy = () => {
  const { $api } = useNuxtApp()

  // Shared by every page; loaded once per visit.
  const policy = useState<PasswordPolicy>('password-policy', () => ({
    min_length: 8,
    require_uppercase: true,
    require_number: true,
    require_symbol: false,
    hints: [],
  }))
  const loaded = useState('password-policy-loaded', () => false)

  const load = async (force = false) => {
    if (loaded.value && !force) return
    try {
      const response = await $api<SystemStatusResponse>('/system-status', { method: 'GET' })
      if (response?.data?.password) {
        policy.value = response.data.password
        loaded.value = true
      }
    } catch {
      // Keep the defaults; the backend still enforces the real rules.
    }
  }

  const checksFor = (password: string, confirm?: string): PasswordCheck[] => {
    const p = policy.value
    const list: PasswordCheck[] = [
      { label: `At least ${p.min_length} characters`, ok: password.length >= p.min_length },
    ]
    if (p.require_uppercase) {
      list.push({ label: 'An uppercase and a lowercase letter', ok: /[A-Z]/.test(password) && /[a-z]/.test(password) })
    }
    if (p.require_number) {
      list.push({ label: 'A number', ok: /\d/.test(password) })
    }
    if (p.require_symbol) {
      list.push({ label: 'A symbol (e.g. ! @ # $)', ok: /[^A-Za-z0-9]/.test(password) })
    }
    if (confirm !== undefined) {
      list.push({ label: 'Matches the confirmation', ok: !!password && password === confirm })
    }
    return list
  }

  /** One sentence for a form description, e.g. "Use at least 8 characters with an uppercase letter and a number." */
  const summary = computed(() => {
    const p = policy.value
    const parts = [
      p.require_uppercase ? 'uppercase and lowercase letters' : null,
      p.require_number ? 'a number' : null,
      p.require_symbol ? 'a symbol' : null,
    ].filter(Boolean) as string[]

    const tail = parts.length
      ? ` with ${parts.length > 1 ? `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}` : parts[0]}`
      : ''

    return `Use at least ${p.min_length} characters${tail}.`
  })

  return { policy, load, checksFor, summary }
}
