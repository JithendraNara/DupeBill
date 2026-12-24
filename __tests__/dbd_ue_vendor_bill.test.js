jest.mock('N/query')
jest.mock('N/record')
jest.mock('N/log')

const log = require('N/log')
const query = require('N/query')
const record = require('N/record')
const script = require('SuiteScripts/duplicate_bill_detection/dbd_ue_vendor_bill')
const { createAccount } = require('./support/account')

const UserEventType = { CREATE: 'create', EDIT: 'edit', XEDIT: 'xedit', DELETE: 'delete', VIEW: 'view' }
const save = (id, type = UserEventType.CREATE) =>
  script.afterSubmit({ type, UserEventType, newRecord: { id } })

let account
beforeEach(() => {
  jest.clearAllMocks()
  account = createAccount()
})

describe('saving a bill', () => {
  test('flags the later bill when only the reference format differs', () => {
    account.addBill({ id: 9 })
    account.addBill({ id: 10, tranid: 'inv 0042' })
    save(10)
    expect(account.review(10)).toEqual({ open: '9', cleared: null })
    expect(account.review(9)).toEqual({ open: null, cleared: null })
  })

  test.each([
    ['another vendor', { entity: 8 }],
    ['another currency', { currency: 2 }],
    ['one cent more', { foreigntotal: -100.01 }],
    ['another reference', { tranid: 'INV-0043' }],
    ['a voided bill', { voided: 'T' }],
    ['a vendor credit', { type: 'VendCred' }]
  ])('does not match %s', (_, change) => {
    account.addBill({ id: 9, ...change })
    account.addBill({ id: 10 })
    save(10)
    expect(account.review(10).open).toBeNull()
  })

  test('matches an amount that binary floating point cannot store exactly', () => {
    account.addBill({ id: 9, foreigntotal: -(0.1 + 0.2) })
    account.addBill({ id: 10, foreigntotal: -0.3 })
    save(10)
    expect(account.review(10).open).toBe('9')
  })

  test('removes the flag when an inline edit corrects the reference', () => {
    account.addBill({ id: 9 })
    account.addBill({ id: 10, tranid: 'INV-0043', custbody_dbd_open_matches: '9' })
    save(10, UserEventType.XEDIT)
    expect(account.review(10).open).toBeNull()
  })

  test('keeps a cleared match cleared on edit, but not on a copied bill', () => {
    account.addBill({ id: 9 })
    account.addBill({ id: 10, custbody_dbd_cleared_matches: '9' })
    save(10, UserEventType.EDIT)
    expect(account.review(10)).toEqual({ open: null, cleared: '9' })

    account.addBill({ id: 11, custbody_dbd_cleared_matches: '9' })
    save(11, UserEventType.CREATE)
    expect(account.review(11)).toEqual({ open: '9,10', cleared: null })
  })

  test('does not write when nothing changed, and ignores deletes', () => {
    account.addBill({ id: 10 })
    save(10)
    save(10, UserEventType.DELETE)
    expect(record.submitFields).not.toHaveBeenCalled()
    expect(query.runSuiteQL).toHaveBeenCalledTimes(2)
  })

  test('logs a failed check instead of showing the user an error', () => {
    query.runSuiteQL.mockImplementation(() => {
      throw new Error('SSS_REQUEST_LIMIT')
    })
    expect(() => save(10)).not.toThrow()
    expect(log.error).toHaveBeenCalledTimes(1)
  })
})

describe('opening a bill', () => {
  const open = (type, openMatches) => {
    const form = { addPageInitMessage: jest.fn() }
    script.beforeLoad({ type, UserEventType, form, newRecord: { getValue: () => openMatches } })
    return form.addPageInitMessage
  }

  test('warns about open matches in view mode only', () => {
    expect(open('view', '9,10')).toHaveBeenCalledWith(
      expect.objectContaining({ message: expect.stringContaining('9, 10') })
    )
    expect(open('view', '')).not.toHaveBeenCalled()
    expect(open('edit', '9')).not.toHaveBeenCalled()
  })
})
