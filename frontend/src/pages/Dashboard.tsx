import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { api } from '../api'
import { ErrorMessage } from '../components/Bits'
import { STATUSES } from '../types'

export default function Dashboard() {
  const { data, error, refetch, isPending } = useQuery({ queryKey: ['stats'], queryFn: api.stats })
  if (error) return <ErrorMessage error={error} retry={refetch} />
  if (isPending) return <p className="muted">Loading…</p>

  return (
    <section>
      <h1>Dashboard</h1>
      <p className="muted">
        {data.total} patients on record. <Link to="/patients">View all patients</Link>
      </p>
      <div className="chart" aria-label="Patients by status">
        {STATUSES.map((s) => {
          const n = data.by_status[s] ?? 0
          const percent = data.total ? Math.round((n / data.total) * 100) : 0
          return (
            <Link key={s} to={`/patients?status=${s}`} className="bar-row">
              <span className="bar-label">{s}</span>
              <span className="bar-track">
                <span className={`bar ${s}`} style={{ width: `${data.total ? (n / data.total) * 100 : 0}%` }} />
              </span>
              <span className="bar-n" aria-label={`${n} patients, ${percent} percent`}>{n}</span>
            </Link>
          )
        })}
      </div>
    </section>
  )
}
