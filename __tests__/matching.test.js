const { matchKey, reviewBill } = require('SuiteScripts/duplicate_bill_detection/lib/matching')

const bill = (values) => ({
  id: 20, vendorId: 7, currencyId: 1, amount: 100, reference: 'INV-0042', clearedIds: [], ...values
})

describe('matchKey', () => {
  test.each([
    ['case, spaces and punctuation', { reference: ' inv/0042 ' }],
    ['the sign of the amount', { amount: '-100.00' }]
  ])('ignores %s', (_, change) => {
    expect(matchKey(bill(change))).toBe(matchKey(bill()))
  })

  test('ignores zeros in front of a numeric reference', () => {
    expect(matchKey(bill({ reference: '00917' }))).toBe(matchKey(bill({ reference: '917' })))
  })

  test.each([
    ['vendor', { vendorId: 8 }],
    ['currency', { currencyId: 2 }],
    ['amount, by one cent', { amount: 100.01 }],
    ['reference', { reference: 'INV-0420' }],
    ['non-Latin reference', { reference: 'é0042' }]
  ])('differs by %s', (_, change) => {
    expect(matchKey(bill(change))).not.toBe(matchKey(bill()))
  })

  test.each([null, '', ' - '])('is null for the empty reference %j', (reference) => {
    expect(matchKey(bill({ reference }))).toBeNull()
  })
})

describe('reviewBill', () => {
  test('matches earlier bills only, in numeric order', () => {
    const others = [bill({ id: 10 }), bill({ id: 9 }), bill({ id: 20 }), bill({ id: 21 })]
    expect(reviewBill(bill(), others)).toEqual({ openIds: [9, 10], clearedIds: [] })
  })

  test('keeps a cleared match cleared and opens a new one', () => {
    const others = [bill({ id: 9 }), bill({ id: 10 })]
    expect(reviewBill(bill({ clearedIds: [9] }), others)).toEqual({ openIds: [10], clearedIds: [9] })
  })

  test('forgets a cleared match that no longer matches', () => {
    const others = [bill({ id: 9, reference: 'OTHER' })]
    expect(reviewBill(bill({ clearedIds: [9] }), others)).toEqual({ openIds: [], clearedIds: [] })
  })
})
