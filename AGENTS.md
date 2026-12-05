---
description: Persistent project context, architecture, business rules, and commands for SLIME FACTORY.
---

# SLIME FACTORY — Project Context & Engineering Guide

## 1. Product & Business Overview
- **Concept:** Telegram-based e-commerce store and interactive configurator for custom sensory dessert products (Slime Pizza, Donut, Ice Cream, Cupcake, Cake) in Ukraine.
- **Specification:** Full technical requirements live in `idea.md`.
- **Language & Currency:** Ukrainian (`uk`) primary UI (`src/i18n/uk.ts`, structured for future locales via `src/i18n/index.ts`), prices in **UAH (₴)**.
- **Target Audience & Safety Constraints (Section 17 of `idea.md`):**
  - Products are designed for children aged **4–8**, but **purchasers must be adults (18+)** — explicit adult confirmation is enforced during checkout.
  - Never claim products are edible, non-toxic, hypoallergenic, or completely safe. Display admin-configurable `safetyWarning` notices.

## 2. Chosen Technology Stack & Hosting
- **Runtime / Language:** Node.js >= 20, TypeScript (`ESM` / `NodeNext`).
- **Telegram Bot:** `grammY` (`polling` locally, `webhook` in production).
- **Backend HTTP Server:** `Fastify` (REST API, Monobank & Telegram webhooks, `/health`, and serves built React Admin SPA from `admin/dist`).
- **Database:** **MongoDB Atlas** via `Mongoose` (user-selected over PostgreSQL).
- **Payments:** **Monobank Acquiring** (primary, with ECDSA-SHA256 `X-Sign` verification + clean provider adapter; `PAYMENT_PROVIDER=mock` available for local/sandbox testing).
- **Web Admin Panel:** `React + Vite` (`admin/`), built into `admin/dist` and served by Fastify at `/`.
- **Hosting:** **Render** single Web Service defined in `render.yaml`.

## 3. Repository Structure
- `src/index.ts` — App entrypoint: connects MongoDB, runs `seedIfEmpty()`, boots Fastify + grammY (polling or webhook).
- `src/config/env.ts` — Zod-validated environment configuration (`loadConfig()`).
- `src/i18n/` — `uk.ts` & `index.ts` Ukrainian copy and status labels.
- `src/db/connection.ts` & `src/db/seed.ts` — MongoDB connection and idempotent initial catalog seed (4 budgets, 5 products, 6 steps, 27 options).
- `src/db/models/` — Mongoose schemas:
  - `Customer.ts`, `BudgetTier.ts`, `Product.ts`, `CustomizationStep.ts`, `CustomizationOption.ts`
  - `DraftConfiguration.ts`, `Order.ts`, `Payment.ts`, `Counter.ts` (atomic sequential `orderNumber` starting at `1001`).
- `src/services/`:
  - `pricingService.ts` — Authoritative server-side recalculation (`recalculateDraftPrice`, `computeProjectedTotal`).
  - `configuratorService.ts` — Budget filtering, step progression, single/multi/text selections, skip, `finishEarlyWithDefaults`, budget-exceed confirmation, draft persistence.
  - `orderService.ts` — Idempotent `createOrderFromDraft`, `updateOrderStatus` (triggers customer notification), `getAnalyticsSummary`.
  - `paymentService.ts` — Monobank invoice creation, ECDSA `X-Sign` verification with cached/refreshable pubkey, idempotent `processPaymentWebhook`, and `mock` provider.
  - `notificationService.ts` — `TelegramNotificationService` sending admin new-order specs and customer payment/status updates.
- `src/bot/` — `index.ts` (handlers + per-user `inFlightUsers` lock against double taps), `renderers.ts`, `helpers.ts` (phone normalization, customer upsert).
- `src/api/` — `server.ts`, `auth.ts` (HMAC-SHA256 admin token + timing-safe checks), `routes/admin.ts`, `routes/webhooks.ts`.
- `admin/` — React + Vite Ukrainian Admin Panel (`src/App.tsx`, `src/api.ts`, `src/styles.css`).
- `tests/` — Vitest + `mongodb-memory-server` test suite (`configurator.test.ts`, `paymentsAndAdmin.test.ts`, `setup.ts`).
- `render.yaml`, `.env.example`, `README.md` — Deployment blueprint and operations docs.

## 4. Critical Architectural Invariants
1. **Server-Side Pricing:** Always recalculate prices on the server from DB documents (`Product.basePrice` + active `CustomizationOption.additionalPrice` / `CustomizationStep.additionalPriceForText`). Never trust client-cached totals.
2. **Budget Control:** Options pushing `projectedPrice > budgetLimit` must trigger `needsBudgetOverride` and require explicit customer confirmation (`budgetConfirmedOverride`) before applying.
3. **Payment & Production Gate:** Orders start with `paymentStatus: 'pending'` and `orderStatus: 'awaiting_payment'`. Only a verified webhook with `status === 'success'` and matching `amount` (in kopiykas) transitions an order to `paid` + `awaiting_production` and notifies admins. Failed/expired orders must never enter production, and `updateOrderStatus` rejects moving unpaid orders into production/shipping.
4. **Idempotency:** Checkout uses `idempotencyKey` (`draft:<draftId>`) with a unique index on `Order`; Monobank webhook uses atomic `findOneAndUpdate({ _id, status: { $ne: 'paid' } })` on `Payment` so duplicate webhooks never double-notify.
5. **Raw Body for Webhooks:** `src/api/routes/webhooks.ts` captures `req.rawBody` in Fastify's JSON parser so Monobank `X-Sign` ECDSA verification checks exact raw bytes.
6. **Dynamic Catalog:** Budgets, products, steps, options, prices, safety warnings, and active flags are all database-driven and editable from the Web Admin Panel without code changes.

## 5. Development & Verification Commands
- `npm run dev` — Start Fastify + Telegram Bot in watch/polling mode.
- `npm run dev:admin` — Run Vite dev server (`localhost:5173`, proxies `/api` to `localhost:3000`).
- `npm run typecheck` — TypeScript check (`tsc --noEmit`).
- `npm run build` — Build server (`dist/`) and admin UI (`admin/dist/`).
- `npm test` — Run Vitest integration tests (uses in-memory MongoDB).
- `npm run seed` — Run standalone database seed if empty.

## 6. MVP Status & Future Phase 2
- **Completed MVP:** Telegram Bot configurator, Ukrainian localization, MongoDB Atlas models + seed, Monobank acquiring + mock mode, Web Admin Panel, Render blueprint, automated tests.
- **Planned Phase 2 (not yet built):** Telegram Mini App visual preview configurator, Nova Poshta/Ukrposhta API tracking, promo codes, loyalty, TikTok campaign/LIVE workflows, English (`en`) locale.
