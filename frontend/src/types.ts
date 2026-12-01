export const BLOOD_TYPES = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'] as const
export const STATUSES = ['active', 'inactive', 'critical'] as const
export type Status = (typeof STATUSES)[number]

export interface PatientInput {
  first_name: string
  last_name: string
  date_of_birth: string
  email: string
  phone: string
  address: string
  blood_type: string
  allergies: string[]
  conditions: string[]
  status: Status
  last_visit: string | null
}
export interface Patient extends PatientInput {
  id: number
  age: number
  created_at: string
}
export interface Page<T> {
  items: T[]
  total: number
  page: number
  page_size: number
}
export interface Note {
  id: number
  patient_id: number
  content: string
  created_at: string
}
export interface Summary {
  headline: string
  narrative: string
  conditions: string[]
  allergies: string[]
  note_count: number
  generated_at: string
  method: 'llm' | 'template'
}
export interface Stats {
  total: number
  by_status: Partial<Record<Status, number>>
}
export type SortKey = 'name' | 'last_visit' | 'status' | 'age'
export interface ListParams {
  page: number
  page_size: number
  q: string
  status: string
  blood_type?: string
  age_min?: number
  age_max?: number
  condition?: string
  sort_by: SortKey
  order: 'asc' | 'desc'
}
