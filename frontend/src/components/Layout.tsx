import { useEffect, useState, type ReactNode } from 'react'
import { Link, NavLink } from 'react-router-dom'

export default function Layout({ children }: { children: ReactNode }) {
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    const saved = localStorage.getItem('theme')
    if (saved === 'light' || saved === 'dark') return saved
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
  })

  useEffect(() => {
    document.documentElement.dataset.theme = theme
    localStorage.setItem('theme', theme)
  }, [theme])

  return (
    <div className="shell">
      <header className="topbar">
        <Link to="/" className="brand">
          Patient dashboard
        </Link>
        <nav className="primary-nav" aria-label="Primary">
          <button
            type="button"
            className="theme-toggle"
            aria-label={`Switch to ${theme === 'light' ? 'dark' : 'light'} theme`}
            title={`Switch to ${theme === 'light' ? 'dark' : 'light'} theme`}
            onClick={() => setTheme((current) => (current === 'light' ? 'dark' : 'light'))}
          >
            <span aria-hidden="true">{theme === 'light' ? '☾' : '☀'}</span>
            <span>{theme === 'light' ? 'Dark' : 'Light'}</span>
          </button>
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
