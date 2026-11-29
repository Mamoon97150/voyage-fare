import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { expect, it, vi } from 'vitest'
import { setTexts } from '../lib/i18n'
import { fr, frServer } from '../lang/fr'
vi.mock('../lib/supabase', async () => (await import('../test/fakes')).supabaseModule)
setTexts('fr', fr, frServer)
it('Oui saves yes', async () => {
  const { OptionForm } = await import('../components/compare/OptionForm')
  const { balanceLines, settleWords } = await import('../lib/moneyPages')
  const save = vi.fn(async (_: unknown) => {})
  render(
    <MemoryRouter>
      <OptionForm
        kind="transport"
        roundTrip={false}
        defaultMode="plane"
        currency="EUR"
        submitLabel="ok"
        onSubmit={save as never}
        onCancel={() => {}}
      />
    </MemoryRouter>,
  )
  fireEvent.change(screen.getByLabelText('Compagnie'), { target: { value: 'Copa' } })
  fireEvent.click(screen.getAllByRole('radio', { name: 'Oui' })[0])
  fireEvent.click(screen.getByRole('button', { name: 'ok' }))
  await vi.waitFor(() => expect(save).toHaveBeenCalled())
  expect((save.mock.calls[0][0] as { details: object }).details).toMatchObject({ bag: true })
  const d = {
    trip: { currency: 'EUR' },
    travellers: [
      { id: 'a', name: 'Ana', pay_group_id: null },
      { id: 'b', name: 'Bea', pay_group_id: null },
    ],
  } as never
  expect(
    balanceLines(d, {
      balances: [
        { traveller_id: 'a', balance: 10, paid: 20, share_of_paid: 10 },
        { traveller_id: 'b', balance: -10 },
      ],
    } as never).map((l) => l.tag),
  ).toEqual(['is owed', 'owes'])
  expect(settleWords(d, 'b', 'a', 'a')).toBe('Bea te doit')
  expect(settleWords(d, 'b', 'a', 'b')).toBe('Tu dois à Ana')
})
