/**
 * @NApiVersion 2.1
 * @NScriptType MapReduceScript
 * @NModuleScope SameAccount
 */
define(['N/log', './lib/bills', './lib/matching'], (log, bills, matching) => {
  const getInputData = () => ({ type: 'suiteql', query: bills.ACTIVE_BILLS, params: [] })

  const map = (context) => {
    const bill = bills.toBill(JSON.parse(context.value).values)
    // Bills without a key still go to reduce so old flags get removed.
    context.write({ key: matching.matchKey(bill) ?? `bill ${bill.id}`, value: bill })
  }

  const reduce = (context) => {
    const group = context.values.map((value) => JSON.parse(value))
    group.forEach((bill) => {
      try {
        if (bills.saveReview(bill, matching.reviewBill(bill, group))) {
          context.write({ key: String(bill.id), value: 'updated' })
        }
      } catch (error) {
        log.error({ title: `Could not update bill ${bill.id}`, details: error })
      }
    })
  }

  const summarize = (summary) => {
    if (summary.inputSummary.error) {
      log.error({ title: 'Could not read vendor bills', details: summary.inputSummary.error })
    }
    const stages = [summary.mapSummary, summary.reduceSummary]
    stages.forEach((stage) => {
      stage.errors.iterator().each((key, error) => {
        log.error({ title: `Scan failed for ${key}`, details: error })
        return true
      })
    })
    let updated = 0
    summary.output.iterator().each(() => {
      updated += 1
      return true
    })
    log.audit({ title: 'Duplicate bill scan finished', details: `${updated} bills updated` })
  }

  return { getInputData, map, reduce, summarize }
})
