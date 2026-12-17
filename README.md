# RideNest

> Full-stack multi-vendor vehicle booking platform with geospatial discovery, OTP-gated live ride tracking, Gemini AI chat suggestions, 8-step partner onboarding, and 1:1 WebRTC video KYC.

<p align="left">
  <img src="https://img.shields.io/badge/Next.js-16-black?logo=next.js" alt="Next.js 16" />
  <img src="https://img.shields.io/badge/React-19-149eca?logo=react&logoColor=white" alt="React 19" />
  <img src="https://img.shields.io/badge/TypeScript-5-3178c6?logo=typescript&logoColor=white" alt="TypeScript" />
  <img src="https://img.shields.io/badge/MongoDB-2dsphere-47a248?logo=mongodb&logoColor=white" alt="MongoDB" />
  <img src="https://img.shields.io/badge/Socket.IO-Realtime-010101?logo=socket.io" alt="Socket.IO" />
  <img src="https://img.shields.io/badge/Razorpay-Payments-0c2451" alt="Razorpay" />
  <img src="https://img.shields.io/badge/Upstash-Rate_Limit-00e9a3" alt="Upstash Redis" />
  <img src="https://img.shields.io/badge/Gemini_AI-Chat_Replies-4285f4?logo=googlegemini&logoColor=white" alt="Gemini AI" />
</p>

[Architecture](#architecture) · [Screenshots](#screenshots) · [Booking Lifecycle](#booking-lifecycle) · [Engineering & Security](#engineering--security-highlights) · [Getting Started](#getting-started) · [Companion Socket Service](https://github.com/Pratik-Tiruwa/ridenest-socketServer)

![RideNest landing hero](docs/screenshots/01-hero.png)

---

## Roles & Capabilities

| Role | Key Capabilities |
| --- | --- |
| **Customer** | Geospatial vehicle search (`10 km` radius), OSRM route & dynamic fare estimation, Cash / Razorpay checkout, live driver tracking, Pickup/Drop OTP, and real-time chat with Gemini AI suggestions. |
| **Partner** | 8-step onboarding state machine (`Vehicle → Docs → Bank → Review → Video KYC → Pricing → Final Review → Live`), request accept/reject, OTP-gated ride transitions, and 7-day Recharts earnings analytics. |
| **Admin** | Partner & vehicle verification queues, Cloudinary document inspection, 1:1 ZegoCloud Video KYC approval room, and 7-day platform commission (`10%`) analytics. |

---

## Screenshots

### Customer Discovery & Checkout

| Geospatial Search & Route Fare | Checkout & Payment Lifecycle |
| :---: | :---: |
| ![Geospatial vehicle search and route map](docs/screenshots/02-geospatial-search.png) | ![Booking checkout and payment selection](docs/screenshots/03-checkout-payment.png) |
| *MongoDB `2dsphere` 10 km query, Leaflet + OSRM route polyline, and dynamic fare (`baseFare + distanceInKm × pricePerKM`).* | *State-driven booking confirmation supporting Cash and Razorpay Checkout (UPI, Card, Netbanking).* |

### Real-Time Ride Lifecycle & AI Chat

| Customer Live Tracking | Partner Active Ride & OTP |
| :---: | :---: |
| ![Customer live ride map and ETA](docs/screenshots/04-customer-live-ride.png) | ![Partner active ride and OTP verification](docs/screenshots/05-partner-active-ride.png) |
| *Socket.IO live driver marker updates, route progress, dynamic ETA, and Drop OTP.* | *Pickup and Drop 4-digit OTP verification synced in real time.* |

> **In-Ride Chat with Gemini AI Suggestions**
>
> ![In-ride Socket.IO chat with Gemini AI suggestions](docs/screenshots/09-ride-chat.png)
> *Persisted MongoDB booking chat over Socket.IO with context-aware Gemini quick-reply suggestions.*

### Partner Onboarding, Admin Operations & Video KYC

| Partner Onboarding & Earnings | Admin Control Center |
| :---: | :---: |
| ![Partner 8-step onboarding and earnings chart](docs/screenshots/07-Partner-Dashboard.png) | ![Admin KPI metrics, review queues, and earnings](docs/screenshots/06-Admin-Dashboard.png) |
| *8-step onboarding state machine with 7-day Recharts earnings analytics.* | *Partner KPI metrics, verification queues, and 7-day platform commission summary.* |

| Admin Document Verification | 1:1 ZegoCloud Video KYC |
| :---: | :---: |
| ![Admin Cloudinary document review](docs/screenshots/08-Admin-Review-Docs.png) | ![ZegoCloud live video KYC verification room](docs/screenshots/10-1-1-video-call.PNG) |
| *Cloudinary-hosted Aadhaar, Registration Certificate, and Driving License inspection with Approve/Reject actions.* | *Live WebRTC video KYC verification room with Admin approval controls.* |

---

## Architecture

RideNest separates transactional API workflows from persistent WebSocket state across two services:

- **Next.js Application (This Repo):** App Router UI, NextAuth v5 authentication, MongoDB persistence, payment verification, uploads, and internal event triggers.
- **Socket Service ([ridenest-socketServer](https://github.com/Pratik-Tiruwa/ridenest-socketServer)):** Express + Socket.IO server handling booking rooms, live driver coordinates, chat broadcasts, and authenticated internal HTTP event dispatch.

```mermaid
flowchart TD
    Customer[Customer Browser]
    Partner[Partner Browser]
    Admin[Admin Browser]

    subgraph Main["RideNest Next.js Application"]
        UI[App Router UI]
        API[Route Handlers]
        Auth[NextAuth v5]
        Business[Booking & Onboarding Logic]
    end

    DB[(MongoDB + 2dsphere)]
    Razorpay[Razorpay]
    Cloudinary[Cloudinary]
    Email[Nodemailer SMTP]
    Gemini[Gemini API]
    Zego[ZegoCloud]

    subgraph Realtime["RideNest Socket Service"]
        Socket[Socket.IO Server]
        HTTP[Internal HTTP Event API]
    end

    Customer --> UI
    Partner --> UI
    Admin --> UI
    UI --> API
    API --> Auth
    API --> Business
    Business <--> DB
    API --> Razorpay
    API --> Cloudinary
    API --> Email
    API --> Gemini
    API --> Zego
    UI <-->|Socket.IO + Short-Lived JWT| Socket
    API -->|Internal Secret| HTTP
    HTTP --> Socket
    Socket <--> DB
```

---

## Booking Lifecycle

Bookings follow server-validated state transitions (`src/models/booking.model.ts`) with OTP gates at pickup and drop-off:

```mermaid
stateDiagram-v2
    [*] --> requested: Customer creates booking
    requested --> awaiting_payment: Partner accepts
    requested --> rejected: Partner rejects
    requested --> cancelled: Customer cancels
    awaiting_payment --> confirmed: Cash confirm or Razorpay HMAC verify
    awaiting_payment --> expired: Payment deadline elapsed
    awaiting_payment --> cancelled: Customer cancels
    confirmed --> started: Driver verifies 4-digit Pickup OTP
    started --> completed: Driver verifies 4-digit Drop OTP
    completed --> [*]
```

---

## Engineering & Security Highlights

- **4-Tier Sliding-Window Rate Limiting:** Upstash Redis rate limiters (`auth`: 5/15m, `otp`: 5/5m, `strict`: 10/1m, `general`: 30/1m) in `src/lib/rateLimit.ts`, with graceful fail-open fallback when Redis env vars are omitted locally.
- **Magic-Byte Upload Validation:** Server-side binary signature verification (`JPEG`, `PNG`, `WEBP`, `AVIF`, `PDF`) in `src/lib/uploadValidation.ts` instead of trusting client file extensions or MIME headers.
- **Scoped Real-Time Auth:** Clients request short-lived signed tokens via `/api/socket/token` (`SOCKET_JWT_SECRET`); backend-to-socket notifications authenticate with `SOCKET_INTERNAL_SECRET`.
- **Ownership & Payment Guards:** Route handlers enforce role/ownership checks (`requireAuth`, `requireOwnership`), booking-state preconditions, and server-side Razorpay HMAC-SHA256 signature verification before computing the 10% platform commission.
- **Resilient Geo & Routing Fallbacks:** Nearby search uses MongoDB `2dsphere` `[lon, lat]` indexes; geocoding falls back across Photon, Nominatim, and BigDataCloud, and routing falls back from OSRM to Haversine distance.

---

## Tech Stack

| Layer | Technologies |
| --- | --- |
| **Core** | Next.js 16 (App Router), React 19, TypeScript 5, Tailwind CSS 4, Motion |
| **Auth & State** | NextAuth.js v5 (Credentials + Google OAuth, bcrypt), Redux Toolkit |
| **Database** | MongoDB, Mongoose (`2dsphere` geospatial indexing) |
| **Realtime & Rate Limit** | Socket.IO (`ridenest-socketServer`), Upstash Redis (`@upstash/ratelimit`) |
| **Maps & Routing** | Leaflet, React Leaflet, OpenStreetMap, Photon, Nominatim, OSRM |
| **Integrations** | Razorpay, Cloudinary, Nodemailer, Google Gemini API, ZegoCloud UIKit, Recharts |

---

## Getting Started

### Prerequisites

- Node.js `>= 20.9` and `npm`
- MongoDB (local or Atlas)
- Service keys for Cloudinary, Razorpay, Google OAuth, Gemini API, ZegoCloud, SMTP email, and optional Upstash Redis

### Setup & Run

```bash
# 1. Clone both repositories side by side
git clone https://github.com/Pratik-Tiruwa/RideNest.git
git clone https://github.com/Pratik-Tiruwa/ridenest-socketServer.git

# 2. Install dependencies
cd RideNest && npm install
cd ../ridenest-socketServer && npm install
```

Create `.env.local` in `RideNest/` and `.env` in `ridenest-socketServer/` (see reference below), then start both servers:

```bash
# Terminal 1 — Socket.IO service (port 6000)
cd ridenest-socketServer && npm run dev

# Terminal 2 — Next.js app (port 3008)
cd RideNest && npm run dev
```

App runs on **http://localhost:3008** · Socket service runs on **http://localhost:6000**.

<details>
<summary><strong>Environment Variables Reference (`.env.local` & `ridenest-socketServer/.env`)</strong></summary>

#### Main Application (`RideNest/.env.local`)

| Variable | Purpose |
| --- | --- |
| `MONGODB_URL` | MongoDB connection string |
| `AUTH_SECRET` | NextAuth session/JWT secret |
| `AUTH_GOOGLE_ID`, `AUTH_GOOGLE_SECRET` | Google OAuth credentials |
| `EMAIL`, `PASS` | Nodemailer SMTP sender & app password |
| `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` | Cloudinary media storage |
| `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `NEXT_PUBLIC_RAZORPAY_KEY_ID` | Razorpay Checkout & HMAC verification |
| `GEMINI_API_URL` | Gemini `generateContent` endpoint URL with API key |
| `NEXT_PUBLIC_ZEGO_APP_ID`, `ZEGO_SERVER_SECRET` | ZegoCloud 1:1 Video KYC credentials |
| `NEXT_PUBLIC_SOCKET_SERVER_URL`, `SOCKET_SERVER_URL` | Socket.IO service URLs (browser & server) |
| `SOCKET_JWT_SECRET`, `SOCKET_INTERNAL_SECRET` | Shared secrets matching `ridenest-socketServer` |
| `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` | Optional Upstash Redis rate limiting |

```env
MONGODB_URL=mongodb+srv://<username>:<password>@<cluster>/<database>
AUTH_SECRET=<long-random-secret>
AUTH_GOOGLE_ID=<google-client-id>
AUTH_GOOGLE_SECRET=<google-client-secret>
EMAIL=<sender-email>
PASS=<email-app-password>
CLOUDINARY_CLOUD_NAME=<cloud-name>
CLOUDINARY_API_KEY=<cloudinary-api-key>
CLOUDINARY_API_SECRET=<cloudinary-api-secret>
RAZORPAY_KEY_ID=<razorpay-key-id>
RAZORPAY_KEY_SECRET=<razorpay-key-secret>
NEXT_PUBLIC_RAZORPAY_KEY_ID=<razorpay-key-id>
GEMINI_API_URL=<gemini-generate-content-endpoint-with-api-key>
NEXT_PUBLIC_ZEGO_APP_ID=<zego-app-id>
ZEGO_SERVER_SECRET=<zego-server-secret>
NEXT_PUBLIC_SOCKET_SERVER_URL=http://localhost:6000
SOCKET_SERVER_URL=http://localhost:6000
SOCKET_JWT_SECRET=<shared-socket-jwt-secret>
SOCKET_INTERNAL_SECRET=<shared-internal-service-secret>
UPSTASH_REDIS_REST_URL=<upstash-redis-url>
UPSTASH_REDIS_REST_TOKEN=<upstash-redis-token>
```

#### Socket Service (`ridenest-socketServer/.env`)

```env
PORT=6000
MONGODB_URL=mongodb+srv://<username>:<password>@<cluster>/<database>
NEXT_BASE_URL=http://localhost:3008
SOCKET_JWT_SECRET=<same-value-as-main-app>
SOCKET_INTERNAL_SECRET=<same-value-as-main-app>
UPSTASH_REDIS_REST_URL=<upstash-redis-url>
UPSTASH_REDIS_REST_TOKEN=<upstash-redis-token>
```

</details>

<details>
<summary><strong>Repository Structure, Scripts, API & Data Models</strong></summary>

#### Repository Structure

```text
RideNest/
├── docs/screenshots/        # README showcase screenshots
├── public/                  # Static runtime assets
├── src/
│   ├── app/
│   │   ├── admin/           # Admin dashboard & partner/vehicle review pages
│   │   ├── api/             # REST route handlers
│   │   ├── partner/         # Partner dashboard, onboarding & active ride pages
│   │   ├── user/            # Customer search, booking, checkout & ride pages
│   │   └── video-kyc/       # ZegoCloud 1:1 Video KYC room
│   ├── components/          # UI & feature components
│   ├── hooks/               # Custom React hooks
│   ├── lib/                 # DB, auth guards, rate limiters, upload validation
│   ├── models/              # Mongoose schemas (User, Vehicle, Booking, PartnerDocs, PartnerBank, ChatMessage)
│   ├── redux/               # Redux Toolkit store & slices
│   ├── auth.ts              # NextAuth v5 configuration
│   └── proxy.ts             # Request proxy / route handling
├── next.config.ts
└── package.json
```

#### Scripts

| App | Command | Purpose |
| --- | --- | --- |
| `RideNest` | `npm run dev` / `build` / `start` / `lint` | Run dev server (`3008`), build, start prod, or lint |
| `ridenest-socketServer` | `npm run dev` | Start Socket.IO service with Nodemon (`6000`) |

#### API Prefixes

| Prefix | Scope |
| --- | --- |
| `/api/auth` | Registration, email OTP verification, NextAuth handlers |
| `/api/vehicles` | Nearby approved vehicle discovery (`2dsphere` 10 km query) |
| `/api/booking`, `/api/user` | Create, confirm, cancel, and fetch customer bookings |
| `/api/partner` | Onboarding steps, incoming requests, ride OTPs, earnings, KYC request |
| `/api/admin` | Dashboard metrics, partner/vehicle reviews, video KYC queue |
| `/api/payment` | Razorpay order creation & HMAC signature verification |
| `/api/chat` | Persisted ride messages & Gemini AI quick-reply suggestions |
| `/api/socket`, `/api/video-kyc` | Short-lived Socket.IO JWT & ZegoCloud Video KYC tokens |

#### Core Mongoose Models (`src/models/`)

- `User` · `Vehicle` · `Booking` · `PartnerDocs` · `PartnerBank` · `ChatMessage`

</details>

---

## Trade-Offs & Roadmap

- **Payment Reconciliation:** Verify route validates HMAC-SHA256 signatures and `awaiting_payment` state, but does not yet persist `razorpay_order_id` or handle async Razorpay webhooks — planned next alongside atomic state updates.
- **Socket Horizontal Scaling:** Socket service currently tracks one `socketId` per user; scaling across multiple instances requires a Redis Socket.IO adapter and multi-device session tracking.
- **Automated Testing:** Adding unit/integration coverage (auth, booking transitions, payment verification, socket room authorization) is the next engineering milestone.

---

**Author:** [Pratik Tiruwa](https://github.com/Pratik-Tiruwa) · [RideNest](https://github.com/Pratik-Tiruwa/RideNest) · [ridenest-socketServer](https://github.com/Pratik-Tiruwa/ridenest-socketServer)
