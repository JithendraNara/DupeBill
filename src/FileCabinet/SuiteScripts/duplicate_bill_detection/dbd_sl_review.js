/**
 * @NApiVersion 2.1
 * @NScriptType Suitelet
 * @NModuleScope SameAccount
 */
define(
  ['N/log', 'N/query', 'N/record', 'N/redirect', 'N/runtime', 'N/ui/serverWidget', 'N/url', './lib/bills'],
  (log, query, record, redirect, runtime, serverWidget, url, bills) => {
    const LIST = 'custpage_bills'
    const MAX_ROWS = 100

    const FLAGGED_BILLS = `
      SELECT t.id AS id, t.tranid AS reference, t.trandate AS billdate,
        BUILTIN.DF(t.entity) AS vendor, BUILTIN.DF(t.currency) AS currency,
        ABS(t.foreigntotal) AS amount, t.${bills.FIELD.OPEN} AS openids
      FROM transaction t
      WHERE t.type = 'VendBill' AND t.voided = 'F' AND t.${bills.FIELD.OPEN} IS NOT NULL
      ORDER BY t.id`

    const billUrl = (id) =>
      url.resolveRecord({ recordType: record.Type.VENDOR_BILL, recordId: id, isEditMode: false })

    const addColumns = (list) => {
      const { CHECKBOX, TEXT, URL } = serverWidget.FieldType
      const add = (id, type, label) => list.addField({ id: `custpage_${id}`, type, label })
      add('clear', CHECKBOX, 'Not a duplicate')
      add('bill', URL, 'Flagged bill').linkText = 'Open'
      add('original', URL, 'Earlier bill').linkText = 'Open'
      add('vendor', TEXT, 'Vendor')
      add('reference', TEXT, 'Reference')
      add('date', TEXT, 'Date')
      add('amount', TEXT, 'Amount')
      add('matches', TEXT, 'Matching bill IDs')
      const hidden = { displayType: serverWidget.FieldDisplayType.HIDDEN }
      add('id', TEXT, 'ID').updateDisplayType(hidden)
      add('seen', TEXT, 'Seen matches').updateDisplayType(hidden)
    }

    const fillRow = (list, line, row) => {
      const openIds = bills.parseIds(row.openids)
      const values = {
        bill: billUrl(row.id),
        original: billUrl(openIds[0]),
        vendor: row.vendor,
        reference: row.reference,
        date: row.billdate,
        amount: `${Number(row.amount).toFixed(2)} ${row.currency}`,
        matches: openIds.join(', '),
        id: row.id,
        seen: row.openids
      }
      Object.entries(values).forEach(([id, value]) => {
        // setSublistValue throws on empty values.
        if (value) list.setSublistValue({ id: `custpage_${id}`, line, value: String(value) })
      })
    }

    const showList = (context) => {
      const rows = query.runSuiteQL({ query: FLAGGED_BILLS }).asMappedResults()
      const shown = rows.slice(0, MAX_ROWS)
      const { cleared, failed } = context.request.parameters

      const form = serverWidget.createForm({ title: 'Review possible duplicate bills' })
      const notes = [
        cleared && `Bills cleared: ${Number(cleared)}.`,
        Number(failed) > 0 && `Bills not cleared because of an error: ${Number(failed)}. See the script log.`,
        rows.length ? `Showing ${shown.length} of ${rows.length} flagged bills.` : 'No bills need review.'
      ].filter(Boolean)
      form.addField({
        id: 'custpage_notes',
        type: serverWidget.FieldType.INLINEHTML,
        label: 'Notes'
      }).defaultValue = `<p>${notes.join(' ')}</p>`

      const list = form.addSublist({
        id: LIST,
        type: serverWidget.SublistType.LIST,
        label: 'Flagged bills'
      })
      addColumns(list)
      shown.forEach((row, line) => fillRow(list, line, row))
      if (shown.length) form.addSubmitButton({ label: 'Clear selected' })
      context.response.writePage(form)
    }

    // Matches found after the page loaded stay open.
    const clearBill = (id, seenIds) => {
      const bill = bills.load(id)
      if (!bill) return
      const nowCleared = bill.openIds.filter((openId) => seenIds.includes(openId))
      bills.saveReview(bill, {
        openIds: bill.openIds.filter((openId) => !seenIds.includes(openId)),
        clearedIds: [...bill.clearedIds, ...nowCleared].sort((a, b) => a - b)
      })
    }

    const clearSelected = (context) => {
      const { request } = context
      const read = (name, line) =>
        request.getSublistValue({ group: LIST, name: `custpage_${name}`, line })
      let cleared = 0
      let failed = 0
      for (let line = 0; line < request.getLineCount({ group: LIST }); line += 1) {
        if (read('clear', line) !== 'T') continue
        const id = read('id', line)
        try {
          clearBill(id, bills.parseIds(read('seen', line)))
          cleared += 1
        } catch (error) {
          failed += 1
          log.error({ title: `Could not clear bill ${id}`, details: error })
        }
      }
      const script = runtime.getCurrentScript()
      redirect.toSuitelet({
        scriptId: script.id,
        deploymentId: script.deploymentId,
        parameters: { cleared, failed }
      })
    }

    const onRequest = (context) =>
      context.request.method === 'POST' ? clearSelected(context) : showList(context)

    return { onRequest }
  }
)
