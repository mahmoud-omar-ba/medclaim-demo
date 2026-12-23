# MedClaim demo

A working demonstration of the product described in this repository, built as three versions of the same
product. It runs from these files alone: no build step, no server, no network. Open any version's
`index.html` in a browser.

What it is: healthcare claims and verification.

| Folder | What it shows |
| --- | --- |
| `v1/` | **The proposed model.** Three static screens: claim intake, the claims list, the assessment. |
| `v2/` | **The full functional requirements.** Rules checks, fraud flags, recovery notes, claim lines with a total, eight claim states, roles. |
| `v3/` | **The working version.** Works against the dataset: submit a claim, verify it, assess it and release the payment. |

Each version has its own `CHANGELOG.md` saying what changed from the version before and why, because the
progression is the point.

## How to open it

1. Open `v1/index.html` in any modern browser. It is static: the screens show the shape only.
2. Open `v2/index.html`. The screens behave and validate, but nothing is saved.
3. Open `v3/index.html`. This one reads the dataset in `data/`, saves what you do, and writes an audit
   trail. The header has a Reset that puts the seeded data back.

The demo clock is fixed, so countdowns and overdue figures read the same on every machine and every day.

## Data

`data/` holds the dataset three ways: `medclaim.json` for the pages, `medclaim-data.js` as the offline copy
so `v3` works from a file, and `medclaim_seed.sql` as a SQLite seed.

```
sqlite3 demo.db < data/medclaim_seed.sql
SELECT * FROM v_worklist LIMIT 10;
```

| Table | Rows |
| --- | --- |
| `sites` | 3 |
| `users` | 8 |
| `referrers` | 6 |
| `patients` | 24 |
| `modalities` | 4 |
| `body_parts` | 6 |
| `orders` | 37 |
| `studies` | 24 |
| `reports` | 19 |
| `lines` | 57 |
| `slots` | 16 |
| `audit` | 112 |
| **Total** | **316** |

## User acceptance tests

`uat/uat.html` is the test pack, one case per row with steps and expected result. `uat/uat-cases.csv` is
the same pack for a spreadsheet. There are 36 cases. The Result column is blank on purpose: a tester
fills it in as Pass, Fail or Blocked.

## About the data

Fictional demo data. No real member, provider or claim. No real person, organisation, identifier or price appears in it. This is a demonstration of how the
product would work, not a live system, and it makes no claim about any real regulator, payer, provider or
client.
