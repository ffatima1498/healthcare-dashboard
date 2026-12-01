import { Link } from 'react-router-dom'

export default function NotFound() {
  return (
    <section>
      <h1>Page not found</h1>
      <p className="muted">That address doesn't match anything here.</p>
      <Link to="/" className="btn">
        Back to dashboard
      </Link>
    </section>
  )
}
