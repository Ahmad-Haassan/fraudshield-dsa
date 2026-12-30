# FraudShield — Banking Fraud Detection & Prevention System

**Live Demo (Vercel):** https://fraudshield-dsa.vercel.app  
**GitHub Repository:** https://github.com/Ahmad-Haassan/fraudshield-dsa

Full-stack local application using **React + TypeScript + Vite + Tailwind CSS + Express + Socket.IO** and a compiled **C++17 DSA engine** (`dsa/fraudshield_dsa`).

## Architecture
- **Frontend**: `src/` — Light olive banking theme, React Router, Recharts, `jspdf` PDF export, in-memory Bearer token session, Socket.IO live feed.
- **Backend**: `server.ts`, `server/store.ts`, `server/domain.ts`, `server/security.ts`, `server/dsaBridge.ts`.
  - Strictly separated **Real Mode** (`data/real-store.json`) and **Demo Mode** (`data/demo-store.json`).
  - Role-based access control enforced server-side: `CUSTOMER`, `ANALYST`, `SUPERVISOR`, `ADMIN`, `AUDITOR`, `SERVICE` (**Teller removed**).
  - Password hashing with `scrypt` + `timingSafeEqual`; HMAC-SHA256 OTP hashing with cooldown, 3 attempts, and 120s expiry.
  - Immutable SHA-256 hash-chained audit logs verifiable via `GET /api/audit-logs/verify`.
- **C++17 DSA Engine**: `dsa/fraudshield_dsa.cpp` — **Doubly Linked List Database** (with `prev`/`next` node pointers & Merge Sort), **Singly Linked List**, **Linked FIFO Queue**, **Linked LIFO Stack**, **Binary Max-Heap** (risk-score priority queue), **Binary Search Tree (BST)**, **Chained Hash Table**, and **Directed Graph (Adjacency List + BFS + reciprocal cycle detection)** invoked safely via `execFile` (with a 1:1 TypeScript mirror fallback in `server/linkedListDb.ts` if not yet compiled).
- **MySQL Reference Schema**: `database/schema.sql` — MySQL 8+ DDL with `mode ENUM('REAL','DEMO')`, stored procedure `sp_atomic_settle_transfer`, and audit hash-chain trigger `trg_audit_chain_before_insert`.

## Local Setup

1. Install dependencies:
   ```bash
   npm install
   ```
2. Compile the C++17 DSA engine:
   ```bash
   g++ -std=c++17 -O2 -Wall -Wextra dsa/fraudshield_dsa.cpp -o dsa/fraudshield_dsa
   ```
3. Optional environment variables (copy `.env.example` to `.env`):
   - `ADMIN_PASSCODE` — skip first-run inline setup form.
   - `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` — enable real email OTP delivery in Real Mode (if omitted, Real Mode reports `SMTP_NOT_CONFIGURED`).
   - `MYSQL_HOST`, `MYSQL_USER`, `MYSQL_PASSWORD`, `MYSQL_DATABASE` — reference config if connecting to a local MySQL 8+ server loaded with `database/schema.sql`.
4. Start the development server (Express + Socket.IO + Vite on port 3000):
   ```bash
   npm run dev
   ```
5. Build for production:
   ```bash
   npm run build
   npm start
   ```

## First-Run Accounts
Open `http://localhost:3000`. If `ADMIN_PASSCODE` is not set, the login screen shows an **Initial Admin Setup** form once to set the password for seeded accounts:
- `admin` (`ADMIN`)
- `analyst` (`ANALYST`)
- `supervisor` (`SUPERVISOR`)
- `auditor` (`AUDITOR`)
- `imran.cust` / `mehreen.cust` (`CUSTOMER`)

Authorized staff (`ADMIN`, `ANALYST`, `SUPERVISOR`) see the **Demo Mode** button after signing in to access the isolated live simulation page.
