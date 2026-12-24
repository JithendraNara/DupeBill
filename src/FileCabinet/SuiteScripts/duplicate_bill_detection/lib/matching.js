/**
 * @NApiVersion 2.1
 * @NModuleScope SameAccount
 */
define([], () => {
  const normalizeReference = (reference) =>
    String(reference ?? '')
      .toUpperCase()
      .replace(/[^\p{L}\p{N}]/gu, '')
      .replace(/^0+(?=.)/, '')

  // Without a reference number, recurring bills such as rent would all match.
  const matchKey = (bill) => {
    const reference = normalizeReference(bill.reference)
    if (!reference) return null
    const amount = Math.abs(Number(bill.amount)).toFixed(2)
    return [bill.vendorId, bill.currencyId, amount, reference].join('|')
  }

  // Only the later bill of a pair is flagged.
  const reviewBill = (bill, candidates) => {
    const key = matchKey(bill)
    const matchIds = candidates
      .filter((other) => key && other.id < bill.id && matchKey(other) === key)
      .map((other) => other.id)
      .sort((a, b) => a - b)
    return {
      openIds: matchIds.filter((id) => !bill.clearedIds.includes(id)),
      clearedIds: matchIds.filter((id) => bill.clearedIds.includes(id))
    }
  }

  return { normalizeReference, matchKey, reviewBill }
})
