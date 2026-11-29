import { render, screen } from '@testing-library/react'
import type { ComponentProps } from 'react'
import { expect, it, vi } from 'vitest'
import { OptionColumns } from './OptionColumns'

vi.mock('../../lib/supabase', async () => (await import('../../test/fakes')).supabaseModule)

// Compare on a computer: a stay a package covers has no price of its own (29 Nov).
type Props = ComponentProps<typeof OptionColumns>
const line = (id: string, over: object, share: number | null) =>
  ({
    option: { id, name: id, amount: 0, rate: 1, currency: 'EUR', is_chosen: false, is_favourite: false, ...over },
    details: {},
    share,
    cheapest: false,
    more: null,
  }) as unknown as Props['lines'][number]

const show = (lines: Props['lines'], item: object) =>
  render(
    <OptionColumns
      lines={lines}
      item={{ id: 'i', name: 'Stay', kind: 'housing', status: 'booked', package_id: null, ...item } as Props['item']}
      place={{ id: 'p', name: 'Bogotá', nights: 2 } as Props['place']}
      currency="EUR"
      roundTrip={false}
      focused={null}
      readOnly
      busy={false}
      onChoose={() => {}}
      onFavourite={() => {}}
      onEdit={() => {}}
      onFocus={() => {}}
    />,
  )

it('in the package: said once instead of 0 €, and no line for a night', () => {
  show([line('Grand Hyatt', { is_chosen: true }, 0)], { package_id: 'pk' })
  expect(screen.getByText('in the package')).toBeInTheDocument()
  expect(screen.queryByText('A night')).toBeNull()
  expect(screen.queryByText(/(^|\s)0\s€/)).toBeNull()
})

it('beside another option with a price, the night stays for that one', () => {
  const lines = [line('Grand Hyatt', { is_chosen: true }, 0), line('Casa Lola', { amount: 200 }, 50)]
  show(lines, { package_id: 'pk' })
  expect(screen.getByText('A night')).toBeInTheDocument()
  expect(screen.getByText(/^100\s€$/)).toBeInTheDocument()
  expect(screen.queryByText(/(^|\s)0\s€/)).toBeNull()
})

it('not in a package: your share and the night, as before', () => {
  show([line('Casa Lola', { is_chosen: true, amount: 200 }, 50)], {})
  expect(screen.getByText(/^50\s€$/)).toBeInTheDocument()
  expect(screen.getByText('A night')).toBeInTheDocument()
  expect(screen.queryByText('in the package')).toBeNull()
})
