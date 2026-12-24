# Duplicate vendor bill detection

Flags NetSuite vendor bills that look like they were entered twice, so accounting can check them before both get paid.

A bill is flagged when an earlier one has the same vendor, currency, amount and reference number. Reference numbers are compared without case, spaces, punctuation or leading zeros, so `INV-0042` matches `inv 0042`.

Flagged bills still save. Bills with no reference number are skipped, because vendor and amount alone would flag every month's rent.

## Scripts

| File | Type | |
| --- | --- | --- |
| `dbd_ue_vendor_bill.js` | User Event | Checks a bill on save and shows a warning when it is viewed |
| `dbd_mr_scan_bills.js` | Map/Reduce | Checks existing bills and removes outdated flags |
| `dbd_sl_review.js` | Suitelet | Lists flagged bills and lets a reviewer clear them |

Matching rules are in `lib/matching.js`, and queries and updates are in `lib/bills.js`. Matches are stored as internal IDs in two body fields, one for open matches and one for cleared ones. A cleared match stays cleared on the next scan.

## Development

Requires Node.js 24.

```sh
npm ci
npm test
npm run lint
```

Tests use Oracle's SuiteCloud stubs with SQLite standing in for SuiteQL, so check queries and permissions in a sandbox.

## Deployment

Requires the [SuiteCloud CLI](https://github.com/oracle/netsuite-suitecloud-sdk) and an account with Accounts Payable and Multiple Currencies enabled.

```sh
suitecloud account:setup
suitecloud project:validate
suitecloud project:deploy
```

The User Event and Suitelet deploy in Testing status. Before releasing them, add the accounting roles to the Suitelet deployment. Then run the Map/Reduce once for existing bills and schedule it.

## Limitations

- Two copies saved at the same moment can miss each other until the next scan.
- Editing the earlier bill does not recheck the later one until the next scan.
- The review page shows 100 bills at a time.
