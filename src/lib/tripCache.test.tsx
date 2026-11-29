import { act, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { forgetTrips, keep, recall } from './tripCache'
import { useTrip } from './useTrip'

const loadTrip = vi.hoisted(() => vi.fn())
vi.mock('./demo', () => ({ useDemo: () => null, loadTrip }))

function Page({ id }: { id: string }) {
  const { detail, loadError } = useTrip(id)
  return (
    <p>
      {loadError
        ? `error ${loadError}`
        : detail === undefined
          ? 'opening'
          : detail === null
            ? 'gone'
            : detail.trip.name}
    </p>
  )
}
const trip = (name: string) => ({ trip: { name } })
beforeEach(() => {
  forgetTrips()
  loadTrip.mockReset()
})

describe('a trip opened a moment ago', () => {
  it('shows at once on the next page, then as it is now', async () => {
    loadTrip.mockResolvedValueOnce(trip('Japan'))
    const first = render(<Page id="t" />)
    expect(screen.getByText('opening')).toBeInTheDocument()
    expect(await screen.findByText('Japan')).toBeInTheDocument()
    first.unmount()
    let answer: (v: unknown) => void = () => {}
    loadTrip.mockReturnValueOnce(new Promise((r) => (answer = r)))
    render(<Page id="t" />)
    expect(screen.getByText('Japan')).toBeInTheDocument()
    await act(async () => answer(trip('Japan in spring')))
    expect(screen.getByText('Japan in spring')).toBeInTheDocument()
  })
  it('another trip never shows the previous one’s', async () => {
    loadTrip.mockImplementation((_: unknown, id: string) =>
      id === 'a' ? Promise.resolve(trip('A')) : new Promise(() => {}),
    )
    const { rerender } = render(<Page id="a" />)
    await screen.findByText('A')
    rerender(<Page id="b" />)
    expect(screen.getByText('opening')).toBeInTheDocument()
  })
  it('deleted or not shared any more: gone, and not kept', async () => {
    keep('trip::t', trip('Old'))
    loadTrip.mockResolvedValue(null)
    render(<Page id="t" />)
    expect(await screen.findByText('gone')).toBeInTheDocument()
    expect(recall('trip::t')).toBeUndefined()
  })
  it('no signal: what was on screen stays; never seen: it says so', async () => {
    loadTrip.mockRejectedValue(new Error('failed to fetch'))
    keep('trip::t', trip('Kept'))
    const first = render(<Page id="t" />)
    await act(async () => {})
    expect(screen.getByText('Kept')).toBeInTheDocument()
    first.unmount()
    render(<Page id="x" />)
    expect(await screen.findByText(/^error/)).toBeInTheDocument()
  })
  it('only the last few are kept, and the account leaving forgets them all', () => {
    for (let i = 0; i < 9; i++) keep(`k${i}`, i)
    expect([recall('k0'), recall('k8')]).toEqual([undefined, 8])
    forgetTrips()
    expect(recall('k8')).toBeUndefined()
  })
})
