/**
 * Axios HTTP Client Configuration
 * Base client with interceptors for authentication, token refresh, and error handling
 */

import axios, { AxiosInstance, AxiosError, InternalAxiosRequestConfig, AxiosResponse } from 'axios'
import type { ApiResponse } from '@/types'
import { getLocale } from '@/i18n'
import {
  ADMIN_UI_REQUEST_HEADER,
  USER_UI_REQUEST_HEADER,
  shouldMarkAdminUIRequest,
  shouldMarkUserUIRequest,
} from './adminUIRequest'
import { refreshAuthTokens } from './tokenRefresh'
import { getAPIBaseURL } from './url'
import {
  normalizeAiWriterAuth,
  normalizeAiWriterAdminUser,
  normalizeAiWriterAudit,
  normalizeAiWriterOverview,
  normalizeAiWriterPlans,
  normalizeAiWriterUser,
  normalizeAiWriterUsers,
} from './aiwriterAdapter'
export { buildApiUrl, buildGatewayUrl } from './url'

// ==================== Axios Instance Configuration ====================

export const apiClient: AxiosInstance = axios.create({
  baseURL: getAPIBaseURL(),
  withCredentials: true,
  timeout: 30000,
  headers: {
    'Content-Type': 'application/json'
  }
})

// ==================== Request Interceptor ====================

// Get user's timezone
const getUserTimezone = (): string => {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone
  } catch {
    return 'UTC'
  }
}

apiClient.interceptors.request.use(
  (config: InternalAxiosRequestConfig) => {
    const originalUrl = String(config.url || '')
    const routeMap: Record<string, string> = {
      '/admin/dashboard/stats': '/admin/overview',
      '/admin/dashboard/realtime': '/admin/overview',
      '/admin/dashboard/snapshot-v2': '/admin/overview',
      '/admin/dashboard/trend': '/admin/usage',
      '/admin/dashboard/users-trend': '/admin/usage',
      '/admin/dashboard/users-ranking': '/admin/usage',
      '/admin/dashboard/models': '/admin/usage',
      '/admin/dashboard/groups': '/admin/usage',
      '/admin/usage/stats': '/admin/usage',
      '/admin/audit-logs': '/admin/audit',
    }
    const exact = routeMap[originalUrl]
    if (exact) config.url = exact
    // Attach token from localStorage
    const token = localStorage.getItem('auth_token')
    if (token && config.headers) {
      config.headers.Authorization = `Bearer ${token}`
    }

    // Attach locale for backend translations
    if (config.headers) {
      config.headers['Accept-Language'] = getLocale()
    }

    // Attach timezone for all GET requests (backend may use it for default date ranges)
    if (config.method === 'get') {
      if (!config.params) {
        config.params = {}
      }
      config.params.timezone = getUserTimezone()
    }

    if (config.headers) {
      const requestURL = String(config.url || '')
      if (shouldMarkAdminUIRequest(requestURL)) {
        config.headers[ADMIN_UI_REQUEST_HEADER] = '1'
      }
      if (shouldMarkUserUIRequest(requestURL)) {
        config.headers[USER_UI_REQUEST_HEADER] = '1'
      }
    }

    return config
  },
  (error) => {
    return Promise.reject(error)
  }
)

// ==================== Response Interceptor ====================

apiClient.interceptors.response.use(
  (response: AxiosResponse) => {
    const originalUrl = String(response.config?.url || '')
    if (originalUrl.includes('/auth/login') || originalUrl.includes('/auth/register') || originalUrl.includes('/auth/refresh')) {
      response.data = normalizeAiWriterAuth(response.data)
      return response
    }
    if (originalUrl.endsWith('/auth/me')) {
      response.data = normalizeAiWriterUser(response.data)
      return response
    }
    if (originalUrl.includes('/admin/dashboard/') || originalUrl.endsWith('/admin/overview')) {
      response.data = normalizeAiWriterOverview(response.data)
    } else if (originalUrl === '/admin/users' && String(response.config?.method || '').toLowerCase() === 'get') {
      response.data = normalizeAiWriterUsers(response.data)
    } else if (originalUrl === '/admin/users' && String(response.config?.method || '').toLowerCase() === 'post') {
      response.data = normalizeAiWriterAdminUser(response.data)
    } else if ((originalUrl === '/admin/plans' || originalUrl.startsWith('/admin/subscriptions')) && String(response.config?.method || '').toLowerCase() === 'get') {
      response.data = normalizeAiWriterPlans(response.data)
    } else if (originalUrl === '/admin/audit-logs' || originalUrl === '/admin/audit') {
      response.data = normalizeAiWriterAudit(response.data)
    } else if (originalUrl === '/admin/usage' || originalUrl.includes('/admin/usage/')) {
      const rows = Array.isArray(response.data) ? response.data : (response.data?.items || [])
      response.data = { items: rows, total: rows.length, page: 1, page_size: rows.length, total_requests: rows.length, total_input_tokens: 0, total_output_tokens: 0, total_tokens: 0, total_cost: 0 }
    }
    // Unwrap standard API response format { code, message, data }
    const apiResponse = response.data as ApiResponse<unknown>
    if (apiResponse && typeof apiResponse === 'object' && 'code' in apiResponse) {
      if (apiResponse.code === 0) {
        // Success - return the data portion
        response.data = apiResponse.data
      } else {
        // API error
        const resp = apiResponse as unknown as Record<string, unknown>
        return Promise.reject({
          status: response.status,
          code: apiResponse.code,
          message: apiResponse.message || 'Unknown error',
          reason: resp.reason,
          metadata: resp.metadata,
        })
      }
    }
    return response
  },
  async (error: AxiosError<ApiResponse<unknown>>) => {
    // Request cancellation: keep the original axios cancellation error so callers can ignore it.
    // Otherwise we'd misclassify it as a generic "network error".
    if (error.code === 'ERR_CANCELED' || axios.isCancel(error)) {
      return Promise.reject(error)
    }

    const originalRequest = error.config as InternalAxiosRequestConfig & { _retry?: boolean }

    // Handle common errors
    if (error.response) {
      const { status, data } = error.response
      const url = String(error.config?.url || '')

      // Read-only settings panels in the copied console have a larger surface
      // than the AiWriter control plane. Keep them renderable with defaults;
      // writes still surface FEATURE_UNAVAILABLE below.
      if (status === 404 && error.config?.method === 'get' && url.startsWith('/admin/settings')) {
        return Promise.resolve({ ...error.response, data: {
          site_name: 'AiWriter', site_subtitle: 'AI 长篇网文写作管理台',
          custom_menu_items: [], ops_monitoring_enabled: false,
          ops_realtime_monitoring_enabled: false, ops_query_mode_default: 'auto',
          registration_enabled: true, payment_enabled: true,
        } })
      }
      if (status === 404 && error.config?.method === 'get' && url === '/admin/payment/config') {
        return Promise.resolve({ ...error.response, data: { enabled: true, data: { enabled: true } } })
      }

      // Validate `data` shape to avoid HTML error pages breaking our error handling.
      const apiData = (typeof data === 'object' && data !== null ? data : {}) as Record<string, any>

      // Ops monitoring disabled: treat as feature-flagged 404, and proactively redirect away
      // from ops pages to avoid broken UI states.
      if (status === 404 && apiData.message === 'Ops monitoring is disabled') {
        try {
          localStorage.setItem('ops_monitoring_enabled_cached', 'false')
        } catch {
          // ignore localStorage failures
        }
        try {
          window.dispatchEvent(new CustomEvent('ops-monitoring-disabled'))
        } catch {
          // ignore event failures
        }

        if (window.location.pathname.startsWith('/admin/ops')) {
          window.location.href = '/admin/settings'
        }

        return Promise.reject({
          status,
          code: 'OPS_DISABLED',
          message: apiData.message || error.message,
          url
        })
      }

      if (status === 423 && apiData.code === 'ADMIN_COMPLIANCE_ACK_REQUIRED') {
        try {
          window.dispatchEvent(new CustomEvent('admin-compliance-required', {
            detail: apiData.metadata || {}
          }))
        } catch {
          // ignore event failures
        }

        return Promise.reject({
          status,
          code: apiData.code,
          message: apiData.message || error.message,
          metadata: apiData.metadata,
        })
      }

      // The AiWriter upstream-model admin API is implemented in this build;
      // preserve its structured NOT_FOUND/validation errors for the page.
      if (status === 404 && url.startsWith('/admin/accounts')) {
        return Promise.reject({
          status,
          code: apiData.code || 'NOT_FOUND',
          message: apiData.message || 'Resource not found',
          metadata: apiData.metadata,
          url,
        })
      }

      // AiWriter does not expose every Sub2API-specific administration module.
      // Keep copied routes navigable with a stable feature signal instead of leaking
      // raw 404 responses into each legacy view.
      if (status === 404 && url.includes('/admin/')) {
        return Promise.reject({
          status,
          code: 'FEATURE_UNAVAILABLE',
          message: 'This administration module is not enabled in the current AiWriter build.',
          url,
        })
      }

      // 401: Try to refresh the token if we have a refresh token
      // This handles TOKEN_EXPIRED, INVALID_TOKEN, TOKEN_REVOKED, etc.
      if (status === 401 && !originalRequest._retry) {
        const refreshToken = localStorage.getItem('refresh_token')
        const isAuthEndpoint =
          url.includes('/auth/login') || url.includes('/auth/register') || url.includes('/auth/refresh')

        // If we have a refresh token and this is not an auth endpoint, try to refresh
        if (refreshToken && !isAuthEndpoint) {
          const refreshSessionUser = localStorage.getItem('auth_user')
          originalRequest._retry = true

          try {
            const headers = originalRequest.headers as Record<string, unknown> | undefined
            const authHeader = headers?.Authorization ?? headers?.authorization
            const failedAccessToken =
              typeof authHeader === 'string' && authHeader.startsWith('Bearer ')
                ? authHeader.slice('Bearer '.length)
                : null
            const tokens = await refreshAuthTokens({ failedAccessToken })

            // Retry the original request with the refreshed token
            if (originalRequest.headers) {
              originalRequest.headers.Authorization = `Bearer ${tokens.access_token}`
            }
            return apiClient(originalRequest)
          } catch (refreshError) {
            // A stale request must never destroy a session that was logged out or replaced while
            // its refresh was in flight (for example, when another tab signs in as another user).
            const sessionChanged =
              localStorage.getItem('refresh_token') !== refreshToken ||
              localStorage.getItem('auth_user') !== refreshSessionUser
            if (sessionChanged) {
              return Promise.reject({
                status: 401,
                code: 'AUTH_SESSION_CHANGED',
                message: 'Authentication session changed while refreshing.'
              })
            }

            if (axios.isAxiosError(refreshError)) {
              const refreshStatus = refreshError.response?.status ?? 0
              if (refreshStatus === 0 || refreshStatus === 429 || refreshStatus >= 500) {
                return Promise.reject({
                  status: refreshStatus,
                  code: 'TOKEN_REFRESH_UNAVAILABLE',
                  message: refreshError.response?.data?.message || refreshError.message
                })
              }
            }

            // Clear tokens and redirect to login
            localStorage.removeItem('auth_token')
            localStorage.removeItem('refresh_token')
            localStorage.removeItem('auth_user')
            localStorage.removeItem('token_expires_at')
            sessionStorage.setItem('auth_expired', '1')

            if (!window.location.pathname.includes('/login')) {
              window.location.href = '/login'
            }

            return Promise.reject({
              status: 401,
              code: 'TOKEN_REFRESH_FAILED',
              message: 'Session expired. Please log in again.'
            })
          }
        }

        // No refresh token or is auth endpoint - clear auth and redirect
        const hasToken = !!localStorage.getItem('auth_token')
        const headers = error.config?.headers as Record<string, unknown> | undefined
        const authHeader = headers?.Authorization ?? headers?.authorization
        const sentAuth =
          typeof authHeader === 'string'
            ? authHeader.trim() !== ''
            : Array.isArray(authHeader)
              ? authHeader.length > 0
              : !!authHeader

        localStorage.removeItem('auth_token')
        localStorage.removeItem('refresh_token')
        localStorage.removeItem('auth_user')
        localStorage.removeItem('token_expires_at')
        if ((hasToken || sentAuth) && !isAuthEndpoint) {
          sessionStorage.setItem('auth_expired', '1')
        }
        // Only redirect if not already on login page
        if (!window.location.pathname.includes('/login')) {
          window.location.href = '/login'
        }
      }

      // Return structured error
      return Promise.reject({
        status,
        code: apiData.code,
        reason: apiData.reason,
        error: apiData.error,
        message: apiData.message || apiData.detail || error.message,
        metadata: apiData.metadata,
      })
    }

    // Network error
    return Promise.reject({
      status: 0,
      code: error.code || 'ERR_NETWORK',
      message: 'Network error. Please check your connection.'
    })
  }
)

export default apiClient
