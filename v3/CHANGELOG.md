# MedClaim v3 - changelog

**Version 3: the working version.** The same screens, against the seeded dataset, with saving.

## What changed from v2, and why

- **A real dataset.** 24 members, 37 claims, 24 verification records, 19 assessments, 66 claim lines,
  16 review slots and a seeded audit trail. Claim values are the sum of the shipped lines, so the total
  on every screen is the total of the data.
- **One place for the words.** Claim, scheme, member reference, claim lines and assessment come from the
  project configuration, not the code.
- **Persistence.** A claim raised in the intake screen appears in the list, survives a reload, and carries
  its audit entries. Reset returns the seed.
- **The lines are the claim.** The claim-lines table on the claim and on the assessment comes from the same
  rows, and the total is computed from them rather than stored separately.
- **The checks.** `node build/check.mjs` drives a browser through the flows end to end, and adds a sixteenth
  check where the project ships claim lines: the lines render with a total.

## What a reviewer should look at first

1. Open a claim at Checks complete, read the verification panel and the claim lines, then the assessment.
2. Issue an assessment and confirm the claim becomes Approved for payment.
3. Check that the claim total on the list equals the sum of that claim's lines.
4. Try to issue with an empty assessment text, and with the attestation unticked.

## Known limits

- No rules engine is bundled. The verification panel is a stand-in for the checks a real platform runs.
- Tariffs are demo values, not a published schedule.
- The role switch is a demo convenience: it changes who the screen thinks you are, not what you may do.
