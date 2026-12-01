import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { api } from '../api'
import { ErrorMessage, StatusBadge } from '../components/Bits'
import { fmtDate, fmtDateTime } from '../format'

export default function PatientDetail() {
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const qc = useQueryClient()
  const [content, setContent] = useState('')
  const [when, setWhen] = useState('')

  const patient = useQuery({ queryKey: ['patient', id], queryFn: () => api.getPatient(id) })
  const notes = useQuery({ queryKey: ['notes', id], queryFn: () => api.listNotes(id) })
  const summary = useQuery({ queryKey: ['summary', id], queryFn: () => api.summary(id) })

  const refreshNotes = () => {
    qc.invalidateQueries({ queryKey: ['notes', id] })
    qc.invalidateQueries({ queryKey: ['summary', id] })
  }
  const addNote = useMutation({
    mutationFn: () =>
      api.addNote(id, { content, ...(when ? { created_at: new Date(when).toISOString() } : {}) }),
    onSuccess: () => {
      setContent('')
      setWhen('')
      refreshNotes()
    },
  })
  const deleteNote = useMutation({ mutationFn: (n: number) => api.deleteNote(id, n), onSuccess: refreshNotes })
  const deletePatient = useMutation({
    mutationFn: () => api.deletePatient(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['patients'] })
      qc.invalidateQueries({ queryKey: ['stats'] })
      navigate('/patients')
    },
  })

  if (patient.isPending) return <p className="muted">Loading…</p>
  if (patient.error) {
    return (
      <>
        <ErrorMessage error={patient.error} retry={() => patient.refetch()} />
        <Link to="/patients">Back to patients</Link>
      </>
    )
  }
  const p = patient.data

  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (content.trim()) addNote.mutate()
  }

  return (
    <section>
      <Link to="/patients" className="muted">
        ← Patients
      </Link>
      <div className="head-row">
        <h1>
          {p.first_name} {p.last_name} <StatusBadge status={p.status} />
        </h1>
        <div className="actions">
          <Link to={`/patients/${id}/edit`} className="btn small">
            Edit
          </Link>
          <button
            className="btn small danger"
            disabled={deletePatient.isPending}
            onClick={() => window.confirm(`Delete ${p.first_name} ${p.last_name}? This also removes their notes.`) && deletePatient.mutate()}
          >
            Delete
          </button>
        </div>
      </div>
      {deletePatient.error && <ErrorMessage error={deletePatient.error} />}

      <dl className="facts">
        <div><dt>Age</dt><dd>{p.age} ({fmtDate(p.date_of_birth)})</dd></div>
        <div><dt>Blood type</dt><dd>{p.blood_type}</dd></div>
        <div><dt>Last visit</dt><dd>{fmtDate(p.last_visit)}</dd></div>
        <div><dt>Email</dt><dd>{p.email}</dd></div>
        <div><dt>Phone</dt><dd>{p.phone}</dd></div>
        <div><dt>Address</dt><dd>{p.address}</dd></div>
        <div><dt>Conditions</dt><dd>{p.conditions.join(', ') || 'None recorded'}</dd></div>
        <div><dt>Allergies</dt><dd>{p.allergies.join(', ') || 'None recorded'}</dd></div>
      </dl>

      <h2>Summary</h2>
      {summary.isPending && <p className="muted">Generating summary…</p>}
      {summary.error && <ErrorMessage error={summary.error} retry={() => summary.refetch()} />}
      {summary.data && (
        <div className="summary">
          <strong>{summary.data.headline}</strong>
          <p>{summary.data.narrative}</p>
          <p className="muted small-text">
            {summary.data.method === 'llm'
              ? 'Written by AI from this chart only. Check it against the notes.'
              : 'Built from a template using the profile and notes.'}
          </p>
        </div>
      )}

      <h2>Notes</h2>
      <form onSubmit={submit} className="note-form">
        <label>
          Note
          <textarea
            value={content}
            onChange={(e) => setContent(e.target.value)}
            rows={3}
            maxLength={5000}
            placeholder="Write a clinical note"
          />
        </label>
        <label>
          Date and time (defaults to now)
          <input type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} />
        </label>
        <button className="btn" disabled={!content.trim() || addNote.isPending}>
          {addNote.isPending ? 'Saving…' : 'Add note'}
        </button>
      </form>
      {addNote.error && <ErrorMessage error={addNote.error} />}
      {deleteNote.error && <ErrorMessage error={deleteNote.error} />}

      {notes.error && <ErrorMessage error={notes.error} retry={() => notes.refetch()} />}
      {notes.data?.length === 0 && <p className="muted">No notes yet. Add the first one above.</p>}
      <ul className="notes">
        {notes.data?.map((n) => (
          <li key={n.id}>
            <div className="note-meta">
              <time dateTime={n.created_at}>{fmtDateTime(n.created_at)}</time>
              <button className="link danger" onClick={() => deleteNote.mutate(n.id)} disabled={deleteNote.isPending}>
                Delete note
              </button>
            </div>
            <p>{n.content}</p>
          </li>
        ))}
      </ul>
    </section>
  )
}
