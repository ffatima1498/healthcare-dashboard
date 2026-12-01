import type { ListParams, Note, Page, Patient, PatientInput, Stats, Summary } from './types'

const BASE = import.meta.env.VITE_API_URL ?? '/api'

export class ApiError extends Error {
  status: number
  fieldErrors: Record<string, string>
  constructor(message: string, status: number, fieldErrors: Record<string, string> = {}) {
    super(message)
    this.status = status
    this.fieldErrors = fieldErrors
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response
  try {
    res = await fetch(BASE + path, {
      ...init,
      headers: { 'Content-Type': 'application/json', ...init?.headers },
    })
  } catch {
    throw new ApiError("Can't reach the server. Check your connection and try again.", 0)
  }
  if (!res.ok) {
    const body = await res.json().catch(() => null)
    const detail = body?.detail
    if (res.status === 422 && Array.isArray(detail)) {
      const fieldErrors: Record<string, string> = {}
      for (const d of detail) {
        const field = String(d.loc?.[d.loc.length - 1] ?? 'form')
        fieldErrors[field] = String(d.msg).replace(/^Value error, /, '')
      }
      throw new ApiError('Some fields need attention.', 422, fieldErrors)
    }
    throw new ApiError(
      typeof detail === 'string' ? detail : `Request failed (${res.status}).`,
      res.status,
    )
  }
  return res.status === 204 ? (undefined as T) : res.json()
}

const json = (method: string, body: unknown): RequestInit => ({
  method,
  body: JSON.stringify(body),
})

export const api = {
  listPatients: (p: ListParams) => {
    const qs = new URLSearchParams({
      page: String(p.page),
      page_size: String(p.page_size),
      sort_by: p.sort_by,
      order: p.order,
    })
    if (p.q) qs.set('q', p.q)
    if (p.status) qs.set('status', p.status)
    if (p.blood_type) qs.set('blood_type', p.blood_type)
    if (p.age_min !== undefined) qs.set('age_min', String(p.age_min))
    if (p.age_max !== undefined) qs.set('age_max', String(p.age_max))
    if (p.condition) qs.set('condition', p.condition)
    return request<Page<Patient>>(`/patients?${qs}`)
  },
  stats: () => request<Stats>('/patients/stats'),
  getPatient: (id: string) => request<Patient>(`/patients/${id}`),
  createPatient: (b: PatientInput) => request<Patient>('/patients', json('POST', b)),
  updatePatient: (id: string, b: PatientInput) =>
    request<Patient>(`/patients/${id}`, json('PUT', b)),
  deletePatient: (id: string) => request<void>(`/patients/${id}`, { method: 'DELETE' }),
  listNotes: (id: string) => request<Note[]>(`/patients/${id}/notes`),
  addNote: (id: string, b: { content: string; created_at?: string }) =>
    request<Note>(`/patients/${id}/notes`, json('POST', b)),
  deleteNote: (id: string, noteId: number) =>
    request<void>(`/patients/${id}/notes/${noteId}`, { method: 'DELETE' }),
  summary: (id: string) => request<Summary>(`/patients/${id}/summary`),
}
