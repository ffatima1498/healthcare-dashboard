import { ApiError } from '../api'
import type { Status } from '../types'

export const StatusBadge = ({ status }: { status: Status }) => (
  <span className={`badge ${status}`}>{status}</span>
)

export function ErrorMessage({ error, retry }: { error: unknown; retry?: () => void }) {
  const msg = error instanceof ApiError ? error.message : 'Something went wrong.'
  return (
    <div className="error" role="alert">
      <span>{msg}</span>
      {retry && (
        <button className="btn small" onClick={retry}>
          Try again
        </button>
      )}
    </div>
  )
}
