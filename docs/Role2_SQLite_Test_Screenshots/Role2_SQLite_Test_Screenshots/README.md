# Role 2 — SQLite database test evidence

Original terminal screenshots from November 19, 2026.

- `01_database_initialization.png`
- `02_seed_users_and_clients.png`
- `03_client_lookup.png`
- `04_user_lookup.png`
- `05_authorization_code_storage_and_reuse.png`
- `06_authorization_code_rejection.png`
- `07_access_token_tests.png`
- `08_consent_tests.png`
- `09_device_code_tests_final.png`

These show local database helper tests, not end-to-end OAuth integration or a comprehensive security audit. The final device-code screenshot is the successful retest after correcting SQL parameter order. Earlier failed attempts are omitted. Hash tests show stored values differ from plaintext; the implementation uses SHA-256.
