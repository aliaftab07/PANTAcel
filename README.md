# PANTAcel — Agentic AI Small Business Management Platform

PANTAcel automates billing, inventory tracking, customer communication, sales analytics, order cancellations/refunds, and daily business operations through five coordinated AI agents connected to a shared SQLite database (`instance/panta_cel.db`).

## Architecture
- **Frontend**: React 19, TypeScript, Tailwind CSS v4, Chart.js, jsPDF
- **Backend**: Node.js + Express (`server.ts`) with SQLite (`better-sqlite3`)
- **AI Orchestration**: `@google/genai` (`gemini-4-hydrogen`) with structured Function Calling and a Rule-Based Demo Mode fallback when `GEMINI_API_KEY` is unset
- **Security**: `scrypt` password hashing, HMAC-signed Bearer tokens, role-based access control (`admin` vs `customer`), and strict customer data isolation

## Team (Visvesvaraya Technological University)
- **Founder**: Ali Aftab
- **Co-Founders**: Nikhil Hiremani, Tanish Joy, Preeti Mudaji

## Environment Variables
- `GEMINI_API_KEY`: Google Gemini API key for live AI agent orchestration (optional; Demo Mode runs automatically without it)
- `SESSION_SECRET`: Random 32+ character secret for signing session tokens in production
- `APP_URL`: Deployed public URL of the application
- `NODE_ENV`: Set to `production` when deployed live
- `ADMIN_PASSCODE`: Optional emergency administrator passcode override

## Local Installation & Execution
1. Install dependencies:
   ```bash
   npm install
   ```
2. Run development server on port 3000:
   ```bash
   npm run dev
   ```
3. Production build & start:
   ```bash
   npm run build
   npm start
   ```

## Demo Walkthrough (₹2,500 Scenario)
1. Open the **Administrator Portal** and sign in with an authorized administrator account.
2. Open the **Customer Storefront**, register or sign in as a customer, and click **Load ₹2,500 Demo Cart** (or add Anodized LED Architect Lamp ₹1,500 + 8-in-1 Aluminum USB-C Hub ₹1,000).
3. Place the order from the Cart — Admin receives an instant notification.
4. From the **Admin Dashboard**, click **Confirm & Generate Invoice** on the pending order to atomically deduct inventory, trigger low-stock alerts, and generate a QR-verified GST invoice.
5. Download the PDF invoice, test **PANTAcel AI** commands, cancel orders with a reason from the Customer Dashboard, process admin-only refunds, and export CSV/PDF performance reports.

## Troubleshooting
- **Database reset**: Stop the server and delete `instance/panta_cel.db` to re-seed clean sample retail data on next boot.
- **Port conflict**: Ensure port `3000` is available before running `npm run dev`.
