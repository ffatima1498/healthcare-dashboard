import type { ReactNode } from 'react'
import { Link, NavLink } from 'react-router-dom'

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <div className="shell">
      <header className="topbar">
        <Link to="/" className="brand">
          Patient dashboard
        </Link>
        <nav aria-label="Primary">
          <NavLink to="/patients/new" className="btn small">
            Add patient
          </NavLink>
        </nav>
      </header>
      <aside className="sidebar">
        <nav aria-label="Sections">
          <NavLink to="/" end>
            Dashboard
          </NavLink>
          <NavLink to="/patients" end>
            Patients
          </NavLink>
          <NavLink to="/patients/new">New patient</NavLink>
        </nav>
      </aside>
      <main className="content">{children}</main>
    </div>
  )
}
