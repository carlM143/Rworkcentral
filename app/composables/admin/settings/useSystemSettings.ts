/**
 * System Settings.
 *
 * Saved in the database (system_settings):
 *   GET /admin/settings/system
 *   PUT /admin/settings/system
 */

export interface SystemSettings {
  general: {
    system_name: string
    timezone: string
    date_format: 'MMM D, YYYY' | 'MM/DD/YYYY' | 'DD/MM/YYYY' | 'YYYY-MM-DD'
    time_format: '12h' | '24h'
    week_starts_on: 'sunday' | 'monday'
    currency: 'PHP'
  }
  security: {
    session_timeout_minutes: number
    password_min_length: number
    require_uppercase: boolean
    require_number: boolean
    require_symbol: boolean
    password_expiry_days: number // 0 = never
    max_login_attempts: number
    lockout_minutes: number
    two_factor_for_admins: boolean
  }
  audit: {
    enabled: boolean
    log_logins: boolean
    log_data_changes: boolean
    log_exports: boolean
    retention_days: number
  }
  maintenance: {
    enabled: boolean
    message: string
  }
}

export const defaultSystemSettings = (): SystemSettings => ({
  general: {
    system_name: 'RWorkCentral HRIS',
    timezone: 'Asia/Manila',
    date_format: 'MMM D, YYYY',
    time_format: '12h',
    week_starts_on: 'monday',
    currency: 'PHP',
  },
  security: {
    session_timeout_minutes: 60,
    password_min_length: 8,
    require_uppercase: true,
    require_number: true,
    require_symbol: false,
    password_expiry_days: 0,
    max_login_attempts: 5,
    lockout_minutes: 15,
    two_factor_for_admins: false,
  },
  audit: {
    enabled: true,
    log_logins: true,
    log_data_changes: true,
    log_exports: true,
    retention_days: 365,
  },
  maintenance: {
    enabled: false,
    message: 'RWorkCentral is under scheduled maintenance. Please try again later.',
  },
})

interface ApiResponse<T> {
  success: boolean
  message: string
  data: T
}

export interface SystemStatus {
  system_name: string
  maintenance: { enabled: boolean, message: string }
  session_timeout_minutes: number
  password: {
    min_length: number
    require_uppercase: boolean
    require_number: boolean
    require_symbol: boolean
    hints: string[]
  }
}

export const useSystemSettings = () => {
  const { $api } = useNuxtApp()

  return {
    // GET /admin/settings/system
    load: () => $api<ApiResponse<SystemSettings>>('/admin/settings/system'),
    // PUT /admin/settings/system
    save: (payload: SystemSettings) =>
      $api<ApiResponse<SystemSettings>>('/admin/settings/system', { method: 'PUT', body: payload }),
    // GET /system-status (public: sign-in pages, password forms)
    status: () => $api<ApiResponse<SystemStatus>>('/system-status'),
  }
}
