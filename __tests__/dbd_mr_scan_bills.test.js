jest.mock('N/query')
jest.mock('N/record')
jest.mock('N/log')

const log = require('N/log')
const record = require('N/record')
const script = require('SuiteScripts/duplicate_bill_detection/dbd_mr_scan_bills')
const { createAccount } = require('./support/account')

const iterate = (pairs) => ({
  iterator: () => ({ each: (visit) => pairs.every(([key, value]) => visit(key, value)) })
})

const scan = (account) => {
  const input = script.getInputData()
  const groups = new Map()
  account.select(input.query, input.params).forEach((row, index) => {
    script.map({
      key: String(index),
      value: JSON.stringify({ values: Object.values(row) }),
      write: ({ key, value }) => groups.set(key, [...(groups.get(key) ?? []), JSON.stringify(value)])
    })
  })
  const output = []
  groups.forEach((values, key) =>
    script.reduce({ key, values, write: (result) => output.push([result.key, result.value]) })
  )
  script.summarize({
    inputSummary: {},
    mapSummary: { errors: iterate([]) },
    reduceSummary: { errors: iterate([]) },
    output: iterate(output)
  })
  return output.map(([id]) => Number(id))
}

let account
beforeEach(() => {
  jest.clearAllMocks()
  account = createAccount()
})

test('flags every later copy and leaves other bills alone', () => {
  account.addBill({ id: 9 })
  account.addBill({ id: 10, tranid: 'INV 0042' })
  account.addBill({ id: 100, tranid: 'inv0042' })
  account.addBill({ id: 101, entity: 8 })
  expect(scan(account)).toEqual([10, 100])
  expect(account.review(9).open).toBeNull()
  expect(account.review(10).open).toBe('9')
  expect(account.review(100).open).toBe('9,10')
  expect(account.review(101).open).toBeNull()
})

test('a second scan changes nothing', () => {
  account.addBill({ id: 9 })
  account.addBill({ id: 10 })
  scan(account)
  expect(scan(account)).toEqual([])
})

test('removes the flag when the original was deleted or the reference is now blank', () => {
  account.addBill({ id: 9 })
  account.addBill({ id: 10 })
  account.addBill({ id: 12, tranid: null, custbody_dbd_open_matches: '9' })
  scan(account)
  account.deleteBill(9)
  scan(account)
  expect(account.review(10).open).toBeNull()
  expect(account.review(12).open).toBeNull()
})

test('a bill that cannot be saved does not stop the rest of its group', () => {
  account.addBill({ id: 9 })
  account.addBill({ id: 10 })
  account.addBill({ id: 11 })
  const submit = record.submitFields.getMockImplementation()
  record.submitFields.mockImplementation((options) => {
    if (options.id === 10) throw new Error('RCRD_HAS_BEEN_CHANGED')
    submit(options)
  })
  expect(scan(account)).toEqual([11])
  expect(log.error).toHaveBeenCalledTimes(1)
})
