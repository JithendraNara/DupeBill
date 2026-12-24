// Runs SuiteQL against an in-memory SQLite table.
const { DatabaseSync } = require('node:sqlite')
const query = require('N/query')
const record = require('N/record')

const NAMES = { 7: 'Acme Supplies', 8: 'Birch Ltd', 1: 'USD', 2: 'EUR' }

const createAccount = () => {
  const db = new DatabaseSync(':memory:')
  db.function('BUILTIN_DF', (id) => NAMES[id])
  db.exec(`CREATE TABLE "transaction" (
    id INTEGER PRIMARY KEY, type TEXT, voided TEXT, entity INTEGER, currency INTEGER,
    foreigntotal REAL, tranid TEXT, trandate TEXT,
    custbody_dbd_open_matches TEXT, custbody_dbd_cleared_matches TEXT)`)

  const select = (sql, params = []) =>
    db
      .prepare(sql.replace('FROM transaction', 'FROM "transaction"').replaceAll('BUILTIN.DF', 'BUILTIN_DF'))
      .all(...params)

  query.runSuiteQL.mockImplementation(({ query: sql, params }) => {
    const rows = select(sql, params)
    return {
      results: rows.map((row) => ({ values: Object.values(row) })),
      asMappedResults: () => rows
    }
  })

  const update = (id, values) => {
    for (const [column, value] of Object.entries(values)) {
      db.prepare(`UPDATE "transaction" SET ${column} = ? WHERE id = ?`).run(value === '' ? null : value, id)
    }
  }
  record.submitFields.mockImplementation(({ id, values }) => update(id, values))

  return {
    select,
    update,
    addBill: (bill) => {
      const row = {
        type: 'VendBill', voided: 'F', entity: 7, currency: 1, foreigntotal: -100,
        tranid: 'INV-0042', trandate: '2026-12-01', ...bill
      }
      const columns = Object.keys(row)
      db.prepare(
        `INSERT INTO "transaction" (${columns}) VALUES (${columns.map(() => '?')})`
      ).run(...Object.values(row))
    },
    deleteBill: (id) => db.prepare('DELETE FROM "transaction" WHERE id = ?').run(id),
    review: (id) => {
      const [row] = select(
        `SELECT custbody_dbd_open_matches AS open, custbody_dbd_cleared_matches AS cleared
         FROM transaction WHERE id = ?`,
        [id]
      )
      return { ...row }
    }
  }
}

module.exports = { createAccount }
