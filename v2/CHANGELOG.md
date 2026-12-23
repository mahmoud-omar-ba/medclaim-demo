# MedClaim v2 - changelog

**Version 2: the functional requirements.** Every screen, every state, every rule. Nothing is saved.

## What changed from v1, and why

- **Member search and registration.** A claim names a member who is usually already known to the payer.
- **The eight claim states.** v1 showed three. A claim is received, verified, adjudicated, and can be
  rejected or returned to the provider. Each state has an owner and an action.
- **The claim checks.** Eligibility, tariff pricing, duplicate check, provider licence, coding consistency,
  and the rules engine run with every flag reviewed. Without them a claim that needs clinical review is held.
- **Claim lines on every screen that matters.** The claim list shows the value, the claim shows the lines,
  and the assessment shows the total. A total that does not equal its lines is a defect, not a rounding.
- **Fraud flags.** A flagged claim cannot be approved silently: the reviewer records who was told and how.
- **Recovery notes instead of edits.** An issued assessment is read-only; what follows is a note, which is
  what a recovery is argued from.
- **Roles.** A provider submits claims and reads assessments. An analyst verifies. A reviewer adjudicates
  and issues. An administrator does neither.

## What is still missing

Nothing is saved. Every screen resets on reload and the numbers are sample values. Version 3 runs the
same screens against the dataset, saves changes, and writes the audit trail.
