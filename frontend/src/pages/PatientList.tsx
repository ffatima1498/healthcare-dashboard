import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { useVirtualizer } from '@tanstack/react-virtual'
import { memo, useEffect, useRef, useState, type CSSProperties } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { api } from '../api'
import { ErrorMessage, StatusBadge } from '../components/Bits'
import { fmtDate } from '../format'
import type { Patient, SortKey } from '../types'
import { STATUSES } from '../types'
import { useDebounce } from '../useDebounce'

const COLUMNS: { key: SortKey; label: string }[] = [
  { key: 'name', label: 'Name' },
  { key: 'age', label: 'Age' },
  { key: 'last_visit', label: 'Last visit' },
  { key: 'status', label: 'Status' },
]
const PAGE_SIZES = [10, 25, 50, 100]
const ROW_HEIGHT = 48

// Memoized so typing in the search box or sorting doesn't re-render rows whose data is unchanged.
const PatientRow = memo(function PatientRow({ p, style }: { p: Patient; style: CSSProperties }) {
  return (
    <div role="row" className="vrow" style={style}>
      <div role="cell">
        <Link to={`/patients/${p.id}`}>
          {p.last_name}, {p.first_name}
        </Link>
      </div>
      <div role="cell">{p.age}</div>
      <div role="cell">{fmtDate(p.last_visit)}</div>
      <div role="cell">
        <StatusBadge status={p.status} />
      </div>
    </div>
  )
})

export default function PatientList() {
  const [params] = useSearchParams()
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState(params.get('status') ?? '')
  const [sort, setSort] = useState<{ sort_by: SortKey; order: 'asc' | 'desc' }>({
    sort_by: 'name',
    order: 'asc',
  })
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(25)
  const q = useDebounce(search.trim(), 300)

  const query = useQuery({
    queryKey: ['patients', { q, status, page, page_size: pageSize, ...sort }],
    queryFn: () => api.listPatients({ q, status, page, page_size: pageSize, ...sort }),
    placeholderData: keepPreviousData, // keeps the old rows on screen while typing
  })

  const items = query.data?.items ?? []
  const scrollRef = useRef<HTMLDivElement>(null)
  // Only the rows in (or near) the viewport are mounted, so a 100-row page costs about the same as 10.
  const virtualizer = useVirtualizer({
    count: items.length,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => ROW_HEIGHT,
    overscan: 5,
  })
  useEffect(() => {
    scrollRef.current?.scrollTo({ top: 0 })
  }, [page, pageSize, q, status, sort])

  const totalPages = query.data ? Math.max(1, Math.ceil(query.data.total / query.data.page_size)) : 1
  const resetPage = () => setPage(1)
  const toggleSort = (key: SortKey) => {
    resetPage()
    setSort((s) => ({ sort_by: key, order: s.sort_by === key && s.order === 'asc' ? 'desc' : 'asc' }))
  }

  return (
    <section>
      <h1>Patients</h1>
      <div className="toolbar">
        <input
          type="search"
          placeholder="Search by name or email"
          aria-label="Search patients"
          value={search}
          onChange={(e) => {
            setSearch(e.target.value)
            resetPage()
          }}
        />
        <select
          aria-label="Filter by status"
          value={status}
          onChange={(e) => {
            setStatus(e.target.value)
            resetPage()
          }}
        >
          <option value="">All statuses</option>
          {STATUSES.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
        <select
          aria-label="Rows per page"
          value={pageSize}
          onChange={(e) => {
            setPageSize(Number(e.target.value))
            resetPage()
          }}
        >
          {PAGE_SIZES.map((n) => (
            <option key={n} value={n}>
              {n} per page
            </option>
          ))}
        </select>
      </div>

      {query.error && <ErrorMessage error={query.error} retry={() => query.refetch()} />}

      <div className="table-wrap" aria-busy={query.isFetching}>
        <div role="table" aria-label="Patients" aria-rowcount={items.length + 1} className="vtable">
          <div role="row" className="vrow vhead">
            {COLUMNS.map((c) => (
              <div
                key={c.key}
                role="columnheader"
                aria-sort={
                  sort.sort_by === c.key ? (sort.order === 'asc' ? 'ascending' : 'descending') : 'none'
                }
              >
                <button className="sort" onClick={() => toggleSort(c.key)}>
                  {c.label} {sort.sort_by === c.key ? (sort.order === 'asc' ? '▲' : '▼') : ''}
                </button>
              </div>
            ))}
          </div>
          <div role="rowgroup" className="vbody" ref={scrollRef}>
            <div style={{ height: virtualizer.getTotalSize(), position: 'relative' }}>
              {virtualizer.getVirtualItems().map((v) => (
                <PatientRow
                  key={items[v.index].id}
                  p={items[v.index]}
                  style={{ position: 'absolute', top: 0, width: '100%', height: v.size, transform: `translateY(${v.start}px)` }}
                />
              ))}
            </div>
          </div>
        </div>
        {query.data?.items.length === 0 && (
          <p className="muted pad">No patients match. Clear the search or filter to see everyone.</p>
        )}
        {query.isPending && <p className="muted pad">Loading…</p>}
      </div>

      <div className="pager">
        <button className="btn small" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
          Previous
        </button>
        <span>
          Page {page} of {totalPages} ({query.data?.total ?? 0} patients)
        </span>
        <button className="btn small" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)}>
          Next
        </button>
      </div>
    </section>
  )
}
