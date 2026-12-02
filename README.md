# Sun Organics — Spice Management System (SMS)

*Healthy Traditions, Wholesome Living — Herbs, Spices, Cereals & Packaging (Tel: 0113 440 576)*

End-to-End Inventory, Batch Traceability, Blend Production & Storefront Platform in **Kenyan Shillings (`KSh` / `KES`)**.

## Architecture
- **Frontend (`client/`)**: React 18, TypeScript, Tailwind CSS, Lucide Icons, `qrcode.react` (SVG QR & barcode batch labels).
- **Backend (`server/`)**: Node.js + Express REST API with JWT authentication and Role-Based Access Control (RBAC).
- **Database**: Relational SQLite (`node:sqlite` built into Node 24) with foreign keys, WAL mode, transactional FEFO deductions, and an immutable audit ledger.

## Key Features
1. **Animated Welcome & Transparent Storefront**: Animated swiping spice showcase, full-bleed spice jar background, and a Jumia-style **Shop Spices** storefront with 15 real product photographs, pack unit selectors (`100g Jar`, `500g Pouch`, `1 kg`, `25kg Sack`), and an instant Order Cart drawer.
2. **Individual Client Accounts & Self-Registration**: Clients register their own account or sign in with personal credentials to shop and view only their own orders and printable `KSh` invoices.
3. **Admin-Only Operations & Compliance**: Only **Admin** can access **Batches & Stock** (FEFO rotation, QR/barcode labels, traceability genealogy), **Suppliers & POs**, **QA & HACCP**, **KSh Reports** (margins, shrinkage, demand forecasting), **Customer Chats**, and **Users & Audit**.
4. **Blending & Production**: Standardized proprietary blend BOMs, live FEFO raw batch deduction, and grinding/roasting yield shrinkage tracking.
5. **Bilingual Sun Organics AI Chatbot & Admin Chat Moderation**: Right-side ChatGPT-style floating assistant supporting **English & Kiswahili**, live stock/price cards with Add-to-Cart, online recipes, order guidance, human support hand-off (`0113 440 576`), and full Admin moderation (**Customer Chats**).
6. **Autosaved Logins**: One-click Saved Logins switcher (`localStorage` + browser credential support) on the Sign In screen.

## Seeded Login Accounts
| Role | Name | Email | Password |
| --- | --- | --- | --- |
| **Admin** | Amina Wanjiku | `admin@spicecraft.co.ke` | `Admin@2026` |
| **Warehouse Manager** | Brian Ochieng | `warehouse@spicecraft.co.ke` | `Warehouse@2026` |
| **Client** (Kilimani Gourmet Grocers) | Faith Muthoni | `faith@kilimanigourmet.co.ke` | `Client@2026` |
| **Client** (Rift Valley Food Distributors) | Peter Kipchoge | `peter@riftfoods.co.ke` | `Client@2026` |
| **Client** (Swahili Coast Kitchens) | Fatuma Omar | `fatuma@swahilikitchens.co.ke` | `Client@2026` |
| **Client** (Personal) | Mary Wambui | `mary.wambui@gmail.com` | `Client@2026` |

## Commands
```bash
# Double-click on Windows to launch standalone server & browser:
START_SPICE_SYSTEM.bat

# Or via npm:
npm run build      # Build production frontend (client/dist)
npm start          # Serve UI + API on http://localhost:4000
npm test           # Run automated integration tests (12 tests)
node server/src/db/seed.js --force   # Reset & reseed database
```
