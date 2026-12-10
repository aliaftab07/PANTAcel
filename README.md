# PANTAcel — Agentic AI Small Business Management Platform

PANTAcel automates billing, inventory tracking, customer communication, sales analytics, and daily business operations through five coordinated AI agents connected to a shared SQLite database (`instance/panta_cel.db`).

## Architecture
- **Frontend**: React 19, TypeScript, Tailwind CSS v4, Chart.js, jsPDF
- **Backend**: Node.js + Express (`server.ts`) with SQLite (`better-sqlite3`)
- **AI Orchestration**: `@google/genai` (`gemini-4-hydrogen`) with structured Function Calling + clearly labeled Rule-Based Demo Mode fallback when `GEMINI_API_KEY` is unset
- **Security**: `scrypt` password hashing, HMAC-signed Bearer tokens, role-based access control (`admin` vs `customer`), and strict customer data isolation

## Local Installation & Execution
1. Install dependencies:
   ```bash
   npm install
   ```
2. Optional environment configuration (`.env`):
   - `GEMINI_API_KEY` for live Gemini function-calling orchestration (optional; Demo Mode works without it).
   - `ADMIN_PASSCODE` optional administrator passcode override.
3. Run development server on port 3000:
   ```bash
   npm run dev
   ```
4. Production build & start:
   ```bash
   npm run build
   npm start
   ```

## Hackathon Demo Walkthrough (₹2,500 Scenario)
1. Open the **Administrator Portal** and complete the one-time first-run Admin setup.
2. Open the **Customer Storefront**, register a customer account, and click **Load ₹2,500 Demo Cart** (or add Anodized LED Architect Lamp ₹1,500 + 8-in-1 Aluminum USB-C Hub ₹1,000).
3. Place the order from the Cart — Admin receives an instant notification.
4. Sign into the **Admin Dashboard**, click **Confirm & Bill** on the pending order to atomically deduct inventory, trigger low-stock alerts, and generate a QR-verified GST invoice.
5. Download the PDF invoice, test **PANTAcel AI** commands, and export CSV/PDF performance reports.

## Troubleshooting
- **Database reset**: Stop the server and delete `instance/panta_cel.db` to re-seed clean sample retail data on next boot.
- **Port conflict**: Ensure port `3000` is available before running `npm run dev`.
