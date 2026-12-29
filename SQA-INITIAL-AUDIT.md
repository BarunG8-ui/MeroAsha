# MeroAsha – Initial SQA Audit

**Audit date:** 29 November 2026  
**Source:** `SIP(20261129-123057).zip`  
**Audit type:** Static code and repository-structure review. This is not a full runtime, database, browser, or security penetration test.

## 1. Executive summary

The project has a substantial backend foundation: 25 Mongoose model files, 24 controller files, and 26 route files. The Express app mounts routes for authentication, users, patients, departments, doctors, appointments, queue, consultations, medical records, laboratory, pharmacy, blood bank, ambulance/emergency, pregnancy care, and notifications.

However, the repository does not currently contain a usable automated SQA test suite. The root `npm test` script is a placeholder that exits with an error. Backend package scripts provide only `dev` and `start`; frontend scripts provide `build` and `lint`, but these could not yet be executed because dependencies are not installed in this audit environment. An offline dependency installation was attempted and stopped because a required package tarball was not cached.

**Conclusion:** Treat the project as an in-progress prototype. Do not describe all modules as complete or production-ready until their workflows pass functional and integration tests.

## 2. Checks performed

| Check | Result | Notes |
|---|---|---|
| Backend JavaScript syntax | PASS | `node --check` passed for all backend `src/**/*.js` files. |
| Relative `require()` targets | PASS | Static scan found no missing relative imports in backend source. |
| Backend module structure | PARTIAL | Models/controllers/routes exist, but file presence does not prove working workflows. |
| Frontend route structure | PARTIAL | Routes exist for patient, doctor, and admin areas; many staff workflows are not represented as dedicated screens. |
| Automated tests | FAIL / MISSING | No actual test/spec files found; root `npm test` is a placeholder failure. |
| Runtime/API tests | BLOCKED | Dependencies were not available offline; no configured test database or running server was supplied. |
| Browser/E2E tests | NOT RUN | Requires installed dependencies and a running frontend/backend/database. |

## 3. Confirmed findings

### Critical / High priority

1. **A real environment file is included in the uploaded ZIP.** The archive contains `SIP/backend/.env`. Treat any credentials or secrets in that file as exposed: rotate the MongoDB credential and JWT secret (and any other keys present), remove the file from version control, and distribute only `.env.example` with placeholder values. The audit copy intentionally did not extract the `.env` file.
2. **CORS allows every origin.** `backend/src/app.js` configures `origin: "*"`. Replace this with an explicit allowlist of the deployed frontend origins before deployment.
3. **Frontend API endpoints are hard-coded to localhost.** Several files use `http://localhost:5001` directly, including the API service, auth/notification contexts, and multiple pages. Use one environment-based API base URL so deployed clients do not call their own localhost.

### Medium priority

4. **No automated test framework or test suite is present.** Add unit, API integration, and end-to-end tests; define reliable `test` scripts and CI checks.
5. **Admin modules are incomplete in the frontend.** The department screen has implementation, but doctor management, reports, and audit logs currently render “Module setup in progress”.
6. **API documentation is empty.** `docs/api/api-documentation.md` is a zero-byte file. Document endpoints, role permissions, request/response examples, validation, and error codes.
7. **A test route group is mounted in the main application.** Review `backend/src/routes/test.routes.js`; ensure test-only endpoints are disabled or removed from production builds.

## 4. Phase completion assessment (provisional)

This assessment is based on source files and route wiring only. It is not a pass/fail certification of each module.

| Phase | Area | Initial status |
|---:|---|---|
| 0 | Requirements and planning | Requirements document exists |
| 1 | Core architecture | Backend/frontend structure exists; runtime verification pending |
| 2 | Authentication and security | Auth code exists; security review and tests pending |
| 3 | User management | Backend and admin user page exist; tests pending |
| 4 | Patient management | Backend and patient screens exist; tests pending |
| 5 | Doctors and departments | Backend exists; admin doctor screen incomplete; department UI exists |
| 6 | Appointments and queue | Backend and patient screens exist; end-to-end tests pending |
| 7 | Consultation | Backend and doctor screens exist; workflow tests pending |
| 8 | Medical records | Backend and screens exist; access-control tests pending |
| 9 | Laboratory | Backend models/controllers/routes exist; full lab workflow needs runtime verification |
| 10 | Pharmacy | Backend models/controllers/routes exist; frontend workflow needs verification/completion |
| 11 | Blood bank | Backend models/controllers/routes exist; frontend workflow needs verification/completion |
| 12 | Ambulance and emergency | Backend models/controllers/routes exist; frontend workflow needs verification/completion |
| 13 | Pregnancy care | Backend models/controllers/routes exist; frontend workflow needs verification/completion |
| 14 | Real-time notifications | Socket.IO and notification code exist; live event tests pending |
| 15 | Admin dashboard | Incomplete; doctor management, reports, and audit log pages are placeholders |
| 16 | Security and audit | Incomplete; audit implementation and security hardening need verification |
| 17 | Testing | Not complete; no test suite found |
| 18 | Deployment | Not verified |
| 19 | Hospital pilot | Not verified |
| 20 | Production | Not ready / not verified |

## 5. Recommended SQA execution plan

1. **Stabilize the test environment:** install dependencies, create a dedicated test database, provide a sanitized `.env.example`, and define deterministic seed data.
2. **Backend API tests:** test happy paths, invalid payloads, missing/expired JWTs, role restrictions, not-found records, duplicate records, and database failures for every route group.
3. **Workflow integration tests:** patient registration → login → profile → appointment → queue → consultation → prescription/lab request → report/medical record.
4. **Module tests:** laboratory, pharmacy/stock, blood bank, emergency/ambulance, pregnancy care, notifications, and admin operations.
5. **Frontend tests:** page rendering, forms, validation, loading/error/empty states, role-protected routes, and API error handling.
6. **Security tests:** authorization/IDOR checks, password handling, JWT expiry, CORS, rate limits, input validation, sensitive data exposure, and audit trail coverage.
7. **Regression and release gates:** all critical tests pass, no unresolved critical/high defects, production configuration verified, backup/restore tested, and deployment smoke tests passed.

## 6. Important limitation

No production or live database was accessed. No real patient information was used. A source-code audit cannot prove that an API works, that a database operation is correct, or that a clinical workflow is safe. Those require a controlled test environment and representative test accounts/data.
