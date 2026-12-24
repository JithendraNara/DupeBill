jest.mock('N/query')
jest.mock('N/record')
jest.mock('N/log')
jest.mock('N/redirect')
jest.mock('N/runtime')
jest.mock('N/url')
jest.mock('N/ui/serverWidget')

const record = require('N/record')
const redirect = require('N/redirect')
const runtime = require('N/runtime')
const serverWidget = require('N/ui/serverWidget')
const url = require('N/url')
const script = require('SuiteScripts/duplicate_bill_detection/dbd_sl_review')
const { createAccount } = require('./support/account')

let account
beforeEach(() => {
  jest.clearAllMocks()
  account = createAccount()
  runtime.getCurrentScript.mockReturnValue({ id: 'review', deploymentId: 'review_1' })
  url.resolveRecord.mockImplementation(({ recordId }) => `/bill/${recordId}`)
})

const openPage = (parameters = {}) => {
  const rows = []
  const notes = {}
  const sublist = {
    addField: () => ({ updateDisplayType: () => {} }),
    setSublistValue: ({ id, line, value }) => {
      if (value === '' || value == null) throw new Error('SSS_MISSING_REQD_ARGUMENT')
      rows[line] = { ...rows[line], [id]: value }
    }
  }
  serverWidget.createForm.mockReturnValue({
    addField: () => notes,
    addSublist: () => sublist,
    addSubmitButton: () => {}
  })
  script.onRequest({ request: { method: 'GET', parameters }, response: { writePage: () => {} } })
  return { notes: notes.defaultValue, rows }
}

const clear = (rows, ids) =>
  script.onRequest({
    request: {
      method: 'POST',
      getLineCount: () => rows.length,
      getSublistValue: ({ name, line }) => {
        if (name !== 'custpage_clear') return rows[line][name]
        return ids.includes(Number(rows[line].custpage_id)) ? 'T' : 'F'
      }
    }
  })

test('lists only flagged bills', () => {
  account.addBill({ id: 9 })
  account.addBill({ id: 10, custbody_dbd_open_matches: '9' })
  account.addBill({ id: 11, custbody_dbd_open_matches: '9', voided: 'T' })
  const { rows } = openPage()
  expect(rows).toHaveLength(1)
  expect(rows[0]).toMatchObject({
    custpage_id: '10',
    custpage_vendor: 'Acme Supplies',
    custpage_amount: '100.00 USD',
    custpage_original: '/bill/9',
    custpage_matches: '9'
  })
})

test('leaves the reference empty when the flagged bill has none', () => {
  account.addBill({ id: 10, tranid: null, custbody_dbd_open_matches: '9' })
  const { rows } = openPage()
  expect(rows).toHaveLength(1)
  expect(rows[0]).not.toHaveProperty('custpage_reference')
})

test('clears the ticked bill and keeps the others flagged', () => {
  account.addBill({ id: 10, custbody_dbd_open_matches: '9' })
  account.addBill({ id: 11, custbody_dbd_open_matches: '9,10' })
  clear(openPage().rows, [11])
  expect(account.review(10)).toEqual({ open: '9', cleared: null })
  expect(account.review(11)).toEqual({ open: null, cleared: '9,10' })
  expect(redirect.toSuitelet).toHaveBeenCalledWith(
    expect.objectContaining({ parameters: { cleared: 1, failed: 0 } })
  )
})

test('keeps a match open when it was found after the page loaded', () => {
  account.addBill({ id: 11, custbody_dbd_open_matches: '9' })
  const { rows } = openPage()
  account.update(11, { custbody_dbd_open_matches: '9,10' })
  clear(rows, [11])
  expect(account.review(11)).toEqual({ open: '10', cleared: '9' })
})

test('reports a bill that could not be cleared and still clears the next one', () => {
  account.addBill({ id: 10, custbody_dbd_open_matches: '9' })
  account.addBill({ id: 11, custbody_dbd_open_matches: '9' })
  const { rows } = openPage()
  const submit = record.submitFields.getMockImplementation()
  record.submitFields.mockImplementation((options) => {
    if (options.id === 10) throw new Error('RCRD_HAS_BEEN_CHANGED')
    submit(options)
  })
  clear(rows, [10, 11])
  expect(account.review(11).open).toBeNull()
  expect(redirect.toSuitelet).toHaveBeenCalledWith(
    expect.objectContaining({ parameters: { cleared: 1, failed: 1 } })
  )
})

test('does not put request parameters into the page as HTML', () => {
  const { notes } = openPage({ cleared: '<script>alert(1)</script>', failed: '<b>' })
  expect(notes).not.toMatch(/<script|<b>/)
})
