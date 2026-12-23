# MedClaim v1 - changelog

**Version 1: the proposed model.** Static screens, no data, no saving.

## What this version contains

- Three screens: claim intake, claims and verification, assessment and payment.
- One record per member, one claim per episode of care, one assessment per claim.
- Claim lines with a total, so the claim is a priced list rather than a single number.
- The assessment keeps three things apart: the checks, what they found, and the payment decision.
- Issuing the assessment is what releases the payment to the provider.

## Why this shape

Claims are paid on the strength of a list of services. If the claim is one number, the reviewer cannot
see which line is wrong and the provider cannot see which line was reduced. Version 1 makes the line the
unit: each line is priced, each line can be reduced, and the total is the sum of what survived.

## What it leaves out

- Member search and claim registration.
- The eight states a claim passes through, and who may move it.
- Validation, empty states and error handling.
- Fraud flags, recovery notes, and the audit trail.

Version 2 specifies all of it. Version 3 makes it work against a seeded dataset.
