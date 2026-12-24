/**
 * @NApiVersion 2.1
 * @NScriptType UserEventScript
 * @NModuleScope SameAccount
 */
define(['N/log', 'N/ui/message', './lib/bills', './lib/matching'], (log, message, bills, matching) => {
  const beforeLoad = (context) => {
    if (context.type !== context.UserEventType.VIEW) return
    const openIds = bills.parseIds(context.newRecord.getValue({ fieldId: bills.FIELD.OPEN }))
    if (!openIds.length) return
    context.form.addPageInitMessage({
      type: message.Type.WARNING,
      title: 'Possible duplicate bill',
      message: `Same vendor, currency, amount and reference number as bill ID ${openIds.join(', ')}.`
    })
  }

  const afterSubmit = (context) => {
    const { CREATE, EDIT, XEDIT } = context.UserEventType
    if (![CREATE, EDIT, XEDIT].includes(context.type)) return
    // The bill is already saved. If this fails, the scan picks it up.
    try {
      // On inline edit, newRecord only has the changed fields.
      const bill = bills.load(context.newRecord.id)
      if (!bill) return
      // Make Copy can carry over the original's cleared matches.
      const reviewed = context.type === CREATE ? { ...bill, clearedIds: [] } : bill
      bills.saveReview(bill, matching.reviewBill(reviewed, bills.findEarlierCandidates(bill)))
    } catch (error) {
      log.error({ title: `Duplicate check failed for bill ${context.newRecord.id}`, details: error })
    }
  }

  return { beforeLoad, afterSubmit }
})
