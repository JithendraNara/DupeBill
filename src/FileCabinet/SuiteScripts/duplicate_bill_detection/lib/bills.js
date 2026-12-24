/**
 * @NApiVersion 2.1
 * @NModuleScope SameAccount
 */
define(['N/query', 'N/record'], (query, record) => {
  const FIELD = {
    OPEN: 'custbody_dbd_open_matches',
    CLEARED: 'custbody_dbd_cleared_matches'
  }

  // Column order must match toBill.
  const ACTIVE_BILLS = `
    SELECT t.id, t.entity, t.currency, t.foreigntotal, t.tranid,
      t.${FIELD.OPEN}, t.${FIELD.CLEARED}
    FROM transaction t
    WHERE t.type = 'VendBill' AND t.voided = 'F'`

  const parseIds = (text) => String(text ?? '').split(',').filter(Boolean).map(Number)

  const toBill = (values) => ({
    id: Number(values[0]),
    vendorId: Number(values[1]),
    currencyId: Number(values[2]),
    amount: values[3],
    reference: values[4],
    openIds: parseIds(values[5]),
    clearedIds: parseIds(values[6])
  })

  const run = (sql, params) =>
    query.runSuiteQL({ query: sql, params }).results.map((row) => toBill(row.values))

  const load = (id) => run(`${ACTIVE_BILLS} AND t.id = ?`, [Number(id)])[0]

  // matching.js compares the reference numbers.
  const findEarlierCandidates = (bill) => {
    const amount = Math.abs(Number(bill.amount))
    return run(
      `${ACTIVE_BILLS} AND t.entity = ? AND t.currency = ? AND t.id < ?
        AND ABS(t.foreigntotal) BETWEEN ? AND ?
      ORDER BY t.id DESC`,
      [bill.vendorId, bill.currencyId, bill.id, amount - 0.005, amount + 0.005]
    )
  }

  const saveReview = (bill, review) => {
    const open = review.openIds.join(',')
    const cleared = review.clearedIds.join(',')
    if (open === bill.openIds.join(',') && cleared === bill.clearedIds.join(',')) return false
    record.submitFields({
      type: record.Type.VENDOR_BILL,
      id: bill.id,
      values: { [FIELD.OPEN]: open, [FIELD.CLEARED]: cleared },
      options: { enableSourcing: false, ignoreMandatoryFields: true }
    })
    return true
  }

  return { FIELD, ACTIVE_BILLS, parseIds, toBill, load, findEarlierCandidates, saveReview }
})
