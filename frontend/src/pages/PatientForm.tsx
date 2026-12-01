import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect } from 'react'
import { useForm } from 'react-hook-form'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { z } from 'zod'
import { api, ApiError } from '../api'
import { ErrorMessage } from '../components/Bits'
import { BLOOD_TYPES, STATUSES, type PatientInput } from '../types'

const schema = z.object({
  first_name: z.string().trim().min(1, 'Enter a first name').max(80),
  last_name: z.string().trim().min(1, 'Enter a last name').max(80),
  date_of_birth: z
    .string()
    .min(1, 'Enter a date of birth')
    .refine((v) => new Date(v) <= new Date(), "Date of birth can't be in the future"),
  email: z.string().email('Enter a valid email address'),
  phone: z.string().regex(/^[0-9+()\-\s.]{7,20}$/, 'Enter a valid phone number'),
  address: z.string().trim().min(1, 'Enter an address').max(255),
  blood_type: z.string().refine((v) => (BLOOD_TYPES as readonly string[]).includes(v), 'Choose a blood type'),
  status: z.enum(STATUSES),
  last_visit: z.string().optional(),
  allergies: z.string(),
  conditions: z.string(),
})
type FormValues = z.infer<typeof schema>

const split = (s: string) => s.split(',').map((x) => x.trim()).filter(Boolean)
const empty: FormValues = {
  first_name: '', last_name: '', date_of_birth: '', email: '', phone: '', address: '',
  blood_type: '', status: 'active', last_visit: '', allergies: '', conditions: '',
}

export default function PatientForm() {
  const { id } = useParams()
  const editing = Boolean(id)
  const navigate = useNavigate()
  const qc = useQueryClient()

  const existing = useQuery({ queryKey: ['patient', id], queryFn: () => api.getPatient(id!), enabled: editing })
  const {
    register, handleSubmit, reset, setError,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({ resolver: zodResolver(schema), defaultValues: empty })

  useEffect(() => {
    const p = existing.data
    if (p) reset({ ...p, last_visit: p.last_visit ?? '', allergies: p.allergies.join(', '), conditions: p.conditions.join(', ') })
  }, [existing.data, reset])

  const save = useMutation({
    mutationFn: (v: FormValues) => {
      const body: PatientInput = {
        ...v,
        last_visit: v.last_visit || null,
        allergies: split(v.allergies),
        conditions: split(v.conditions),
      }
      return editing ? api.updatePatient(id!, body) : api.createPatient(body)
    },
    onSuccess: (p) => {
      qc.invalidateQueries({ queryKey: ['patients'] })
      qc.invalidateQueries({ queryKey: ['stats'] })
      qc.invalidateQueries({ queryKey: ['patient', String(p.id)] })
      qc.invalidateQueries({ queryKey: ['summary', String(p.id)] })
      navigate(`/patients/${p.id}`)
    },
    onError: (e) => {
      if (e instanceof ApiError) {
        for (const [field, message] of Object.entries(e.fieldErrors)) {
          if (field in empty) setError(field as keyof FormValues, { message })
        }
      }
    },
  })

  if (editing && existing.error) return <ErrorMessage error={existing.error} retry={() => existing.refetch()} />

  const field = (name: keyof FormValues, label: string, input: React.ReactNode) => (
    <label>
      {label}
      {input}
      {errors[name] && <span className="field-error" role="alert">{errors[name]?.message}</span>}
    </label>
  )

  return (
    <section>
      <h1>{editing ? 'Edit patient' : 'New patient'}</h1>
      <form className="form" onSubmit={handleSubmit((v) => save.mutate(v))} noValidate>
        <fieldset>
          <legend>Personal information</legend>
          {field('first_name', 'First name', <input {...register('first_name')} />)}
          {field('last_name', 'Last name', <input {...register('last_name')} />)}
          {field('date_of_birth', 'Date of birth', <input type="date" {...register('date_of_birth')} />)}
          {field('email', 'Email', <input type="email" {...register('email')} />)}
          {field('phone', 'Phone', <input type="tel" {...register('phone')} />)}
          {field('address', 'Address', <input {...register('address')} />)}
        </fieldset>
        <fieldset>
          <legend>Medical information</legend>
          {field('blood_type', 'Blood type', (
            <select {...register('blood_type')}>
              <option value="">Choose…</option>
              {BLOOD_TYPES.map((b) => <option key={b}>{b}</option>)}
            </select>
          ))}
          {field('status', 'Status', (
            <select {...register('status')}>{STATUSES.map((s) => <option key={s}>{s}</option>)}</select>
          ))}
          {field('last_visit', 'Last visit', <input type="date" {...register('last_visit')} />)}
          {field('conditions', 'Conditions (comma separated)', <input {...register('conditions')} />)}
          {field('allergies', 'Allergies (comma separated)', <input {...register('allergies')} />)}
        </fieldset>
        {save.error && <ErrorMessage error={save.error} />}
        <div className="actions">
          <button className="btn" disabled={isSubmitting || save.isPending}>
            {save.isPending ? 'Saving…' : 'Save patient'}
          </button>
          <Link to={editing ? `/patients/${id}` : '/patients'} className="btn ghost">Cancel</Link>
        </div>
      </form>
    </section>
  )
}
