# CBTSK environment and first-launch checklist

This checklist is for the clean first installation. There are no existing production applicant accounts or records to migrate.

## Before implementation is considered deployable

- [ ] Confirm the official deployment scope: Kumba Campus only or CBTS-wide administration.
- [ ] Confirm institution-owned domain and approved public contact details.
- [ ] Confirm the initial registrar and system administrator identities through the institution.
- [ ] Approve programme catalogue, departments, admission cycle, document matrix, referee requirements and exam sequence.
- [ ] Approve fee schedule, currency, payment/refund rules and provider onboarding.
- [ ] Approve matricule format and assignment point.
- [ ] Approve privacy notice, retention periods, medical/document handling and access policy.
- [ ] Confirm whether the institution wants email verification and which sender/domain is authorized.

## Non-production infrastructure

- [ ] Create a dedicated Neon development database and restricted credentials.
- [ ] Create a Cloudflare test Worker project and verify OpenNext compatibility.
- [ ] Create a private R2 test bucket; do not expose a public bucket URL for applicant documents.
- [ ] Configure CI secrets only after the test environment exists.
- [ ] Verify schema migration, backup and restore from a clean database.
- [ ] Configure test email provider and sandbox payment credentials.
- [ ] Confirm logs redact personal data, tokens, payment credentials and document URLs.

## Production launch gates

- [ ] Separate production Neon database, R2 bucket and credentials from development.
- [ ] Test staff role bootstrap and recovery without public self-registration of staff roles.
- [ ] Run cross-applicant, cross-student and cross-role authorization tests.
- [ ] Test document quarantine, scanner failure and staff review.
- [ ] Test payment callback signature, duplicate delivery, delayed delivery, failure, refund and reconciliation.
- [ ] Test email delivery, retries and bounce visibility.
- [ ] Test data export, retention and deletion-review process against institutional obligations.
- [ ] Train registrar, finance and academic staff; document support and incident contacts.
- [ ] Obtain institutional sign-off before opening applicant registration.

## Secret handling

Never commit database URLs, auth secrets, R2 keys, email API keys, payment keys, webhook secrets or staff bootstrap credentials. Use environment-specific secret stores. Rotate any credential that is accidentally exposed.
