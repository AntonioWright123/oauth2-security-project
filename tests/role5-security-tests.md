# Role 5 Security Testing

**Tester:** Sam Smith  
**Date:** December 7, 2026  
**Branch:** `role5-security-demo` (merged from `integration-test`)

## Test Environment

The Node.js authorization server ran locally on port 4000 and the Python HTTP frontend on 127.0.0.1:5500. All tests used group-controlled applications, synthetic records and test accounts. Browser screenshots and terminal output document the observed results.

## Test Results

All 23 numbered checks returned the expected results in the tested local build. This is not a claim that the entire OAuth system is secure or that all project requirements are complete.

| # | Test | Expected and observed response | Status | Evidence |
|---|---|---|---|---|
| 1 | Invalid client ID | `400 Invalid client_id` | Pass | [Screenshot](../docs/screenshots/role5-security-tests-1.png) |
| 2 | Invalid redirect URI | `400 Invalid redirect_uri` | Pass | [Screenshot](../docs/screenshots/role5-security-tests-1.png) |
| 3 | Missing access token | `401 invalid_token` | Pass | [Screenshot](../docs/screenshots/role5-security-tests-1.png) |
| 4 | Invalid access token | `401 invalid_token` | Pass | [Screenshot](../docs/screenshots/role5-security-tests-1.png) |
| 5 | Invalid scope | `302 redirect with invalid_scope` | Pass | [Screenshot](../docs/screenshots/role5-security-tests-2.png) |
| 6 | Invalid authorization code | `400 invalid_grant` | Pass | [Screenshot](../docs/screenshots/role5-security-tests-2.png) |
| 7 | Missing required token request fields | `400 invalid_request` | Pass | [Screenshot](../docs/screenshots/role5-security-tests-2.png) |
| 8 | Unsupported grant type | `400 unsupported_grant_type` | Pass | [Screenshot](../docs/screenshots/role5-security-tests-2.png) |
| 9 | Denied consent | `Callback displayed access_denied` | Pass | [Screenshot](../docs/screenshots/role5-consent-denied.png) |
| 10 | Reused authorization code | `400 invalid_grant` | Pass | [Screenshot](../docs/screenshots/role5-security-tests-3.png) |
| 11 | Expired authorization code | `400 invalid_grant` | Pass | [Screenshot](../docs/screenshots/role5-security-tests-3.png) |
| 12 | Mismatched redirect URI | `400 invalid_grant` | Pass | [Screenshot](../docs/screenshots/role5-security-tests-3.png) |
| 13 | Expired access token | `401 invalid_token` | Pass | [Screenshot](../docs/screenshots/role5-security-tests-3.png) |
| 14 | Device authorization request | `200` | Pass | [Screenshot](../docs/screenshots/role5-device-security-tests.png) |
| 15 | Pending device authorization | `400 authorization_pending` | Pass | [Screenshot](../docs/screenshots/role5-device-security-tests.png) |
| 16 | Valid user code verification | `200` | Pass | [Screenshot](../docs/screenshots/role5-device-security-tests.png) |
| 17 | Device denial | `200 denied` | Pass | [Screenshot](../docs/screenshots/role5-device-security-tests.png) |
| 18 | Polling denied device | `400 access_denied` | Pass | [Screenshot](../docs/screenshots/role5-device-security-tests.png) |
| 19 | Reuse of denied device code | `400 invalid_grant` | Pass | [Screenshot](../docs/screenshots/role5-device-security-tests.png) |
| 20 | Invalid device user code | `404 invalid_user_code` | Pass | [Screenshot](../docs/screenshots/role5-device-security-tests.png) |
| 21 | Mismatched client ID | `400 invalid_grant` | Pass | [Screenshot](../docs/screenshots/role5-client-mismatch.png) |
| 22 | Device approval and temporary polling | `200 approved (both responses)` | Pass | [Screenshot](../docs/screenshots/role5-device-final-tests.png) |
| 23 | Expired device code | `400 expired_token` | Pass | [Screenshot](../docs/screenshots/role5-device-final-tests.png) |

## Additional observations

- The normal Activito OAuth login reached the [Test User dashboard](../docs/screenshots/role5-activito-dashboard.png). Some frontend asset requests returned 404; the login still succeeded.
- A fresh synthetic authorization code was successfully exchanged for a token (HTTP 200) before its reuse was rejected in test 10.
- Tests 10–13 and 21 used synthetic local database records. Test 23 simulated expiration in a separate local device-router process by advancing its clock.

## Consent security demonstration

A separate registered `security-demo-client` requests the `profile` scope using its own callback. The authorization server now renders the registered client name rather than a hardcoded Activito name. The test user can see the application identity and requested permission before choosing Allow or Deny.

The [consent screen](../docs/screenshots/role5-security-consent.png) displayed Security Demo Client. The [results page](../docs/screenshots/role5-security-approved.png) displayed Consent Approved after receiving an authorization code. The demonstration does not redeem the code or collect profile data. It illustrates the importance of verifying the identity and permissions of an application before granting access. Registration alone does not establish trust.

## Limitations and remaining integration

- Device checks used the temporary `/device/poll-test` endpoint, not the final device grant at `/token`. Approval of a temporary request does not demonstrate authenticated device approval or access-token issuance.
- Full device flow integration and retesting are still needed after Roles 1 and 4 connect authenticated verification and token polling.
- The consent demonstration is an explicitly labeled educational demonstration, not a deceptive application. Demo-client token redemption and protected profile access were not demonstrated. Successful token exchange was verified separately with synthetic records.
- These tests are a focused set of functional security checks, not a comprehensive audit. Final integration testing is still required.
