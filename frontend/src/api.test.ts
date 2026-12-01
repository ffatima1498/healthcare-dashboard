import { afterEach, describe, expect, it, vi } from 'vitest'
import { api, ApiError } from './api'

const respond = (status: number, body?: unknown) =>
  vi.stubGlobal(
    'fetch',
    vi.fn().mockResolvedValue({
      ok: status < 400,
      status,
      json: async () => body,
    }),
  )

afterEach(() => vi.unstubAllGlobals())

describe('api client', () => {
  it('maps FastAPI 422 details onto form fields', async () => {
    respond(422, {
      detail: [
        { loc: ['body', 'email'], msg: 'value is not a valid email address' },
        { loc: ['body', 'date_of_birth'], msg: 'Value error, date of birth cannot be in the future' },
      ],
    })
    const err = await api.getPatient('1').catch((e) => e)
    expect(err).toBeInstanceOf(ApiError)
    expect(err.status).toBe(422)
    expect(err.fieldErrors).toEqual({
      email: 'value is not a valid email address',
      date_of_birth: 'date of birth cannot be in the future',
    })
  })

  it('surfaces string error details such as 404', async () => {
    respond(404, { detail: 'Patient 9 not found' })
    await expect(api.getPatient('9')).rejects.toMatchObject({ status: 404, message: 'Patient 9 not found' })
  })

  it('turns network failures into a friendly error', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')))
    await expect(api.stats()).rejects.toMatchObject({ status: 0, message: expect.stringContaining("Can't reach") })
  })

  it('returns undefined for 204 responses', async () => {
    respond(204)
    await expect(api.deletePatient('1')).resolves.toBeUndefined()
  })

  it('sends list filters as query parameters', async () => {
    respond(200, { items: [], total: 0, page: 1, page_size: 10 })
    await api.listPatients({
      page: 2,
      page_size: 25,
      q: 'ann',
      status: 'critical',
      blood_type: 'O+',
      age_min: 30,
      age_max: 60,
      condition: 'asthma',
      sort_by: 'age',
      order: 'desc',
    })
    const url = (fetch as unknown as ReturnType<typeof vi.fn>).mock.calls[0][0] as string
    expect(url).toContain('page=2')
    expect(url).toContain('page_size=25')
    expect(url).toContain('q=ann')
    expect(url).toContain('status=critical')
    expect(url).toContain('blood_type=O%2B')
    expect(url).toContain('age_min=30')
    expect(url).toContain('age_max=60')
    expect(url).toContain('condition=asthma')
    expect(url).toContain('sort_by=age')
  })
})
