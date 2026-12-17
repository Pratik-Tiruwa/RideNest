# RideNest

RideNest is a multi-vendor vehicle booking platform built with Next.js, TypeScript, MongoDB, and a separate Socket.IO service. It connects customers looking for a ride with approved vehicle partners, while giving administrators tools to review partner applications, verify vehicles, and monitor platform activity.

The application covers the main ride lifecycle: vehicle discovery, fare calculation, booking requests, partner acceptance, payment, live ride updates, and trip completion. It also includes partner onboarding, document review, video KYC, and basic earnings analytics.

> **Project status:** Active development. This repository contains the main Next.js application. Real-time socket functionality runs in a separate repository: [ridenest-socketServer](https://github.com/Pratik-Tiruwa/ridenest-socketServer).

---

## Contents

- [Product overview](#product-overview)
- [Core workflows](#core-workflows)
- [Architecture](#architecture)
- [Screenshots](#screenshots)
- [Technology stack](#technology-stack)
- [Repository structure](#repository-structure)
- [Getting started](#getting-started)
- [Environment variables](#environment-variables)
- [Available scripts](#available-scripts)
- [API overview](#api-overview)
- [Data model overview](#data-model-overview)
- [Engineering notes and limitations](#engineering-notes-and-limitations)
- [Future work](#future-work)

## Product overview

RideNest has three application roles:

| Role | Responsibilities |
| --- | --- |
| Customer | Find nearby vehicles, estimate a fare, create bookings, make payments, track rides, and chat with the assigned partner. |
| Partner | Complete onboarding, submit identity and vehicle documents, configure vehicle pricing, manage ride requests, and view earnings. |
| Administrator | Review partner documents, manage video KYC, approve or reject vehicle submissions, and view platform metrics and commission summaries. |

### Core workflows

#### 1. Account registration and authentication

- Email and password authentication using NextAuth.js Credentials.
- Password hashing with bcrypt.
- Email verification using a one-time password sent through the configured email provider.
- Google OAuth sign-in.
- Role-aware application experiences for customers, partners, and administrators.

#### 2. Vehicle discovery and fare estimation

- Search for approved, active vehicles from online partners.
- Nearby partner lookup using MongoDB geospatial queries with a 10 km search radius.
- Map-based pickup and drop-off selection using Leaflet and OpenStreetMap.
- Place search and reverse geocoding using Photon and Nominatim, with fallback providers.
- Route distance calculation through OSRM, with Haversine distance as a fallback.
- Fare estimation based on the vehicle's base fare and per-kilometre rate.

The current fare calculation is:

`fare = baseFare + (distanceInKm × pricePerKM)`

The vehicle model also stores a waiting-charge value for pricing configuration.

#### 3. Booking and payment lifecycle

- Customers can create a booking against an approved partner and vehicle.
- Partners can accept or reject incoming booking requests.
- Customers can confirm a booking with cash or proceed through Razorpay Checkout.
- Booking status is tracked through states such as `requested`, `awaiting_payment`, `confirmed`, `started`, `completed`, `cancelled`, and `rejected`.
- Pickup and drop OTP workflows are used during the ride lifecycle.
- Commission and partner amount are calculated when the payment or trip completion flow updates the booking.

#### 4. Live ride updates and communication

- A dedicated Socket.IO service handles persistent client connections and real-time event delivery.
- Authenticated clients obtain a short-lived socket token from the Next.js backend.
- Ride participants can join booking-specific rooms.
- Driver location updates are broadcast to the relevant ride room.
- Customers and partners can exchange in-ride chat messages.
- Chat messages are stored in MongoDB.
- Gemini API integration generates short reply suggestions based on the latest chat message.

#### 5. Partner onboarding and verification

Partner onboarding is split into multiple steps:

1. Vehicle registration.
2. Identity and vehicle document submission (Aadhaar, driving licence, and vehicle RC).
3. Bank and payout information.
4. Partner document review by an administrator.
5. One-to-one video KYC using ZegoCloud.
6. Vehicle image and pricing configuration.
7. Vehicle pricing review.
8. Partner activation after the required approvals.

Uploaded documents and vehicle images are stored through Cloudinary. Administrators can approve or reject submissions and provide a reason for rejection.

#### 6. Admin and partner dashboards

- Admin dashboard with partner status metrics.
- Partner and vehicle review queues.
- Video KYC initiation and review workflow.
- Seven-day platform commission and partner earnings summaries.
- Recharts-based earnings visualizations.

---

## Architecture

The project is split into two independently maintained repositories:

- **Main application:** Next.js UI, server-side API routes, authentication, booking workflows, payment integration, and MongoDB access.
- **Socket service:** Express and Socket.IO service for authenticated real-time connections, location updates, ride rooms, chat events, and server-triggered event delivery.

```mermaid
flowchart TD
    Customer[Customer Browser]
    Partner[Partner Browser]
    Admin[Admin Browser]

    subgraph Main["RideNest Next.js Application"]
        UI[App Router UI]
        API[Route Handlers]
        Auth[NextAuth Authentication]
        Business[Booking and Onboarding Logic]
    end

    DB[(MongoDB)]
    Razorpay[Razorpay]
    Cloudinary[Cloudinary]
    Email[Email Provider]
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
    UI <-->|Socket.IO| Socket
    API -->|Authenticated internal events| HTTP
    HTTP --> Socket
    Socket <--> DB
```

The Next.js backend owns the main application workflows and data operations. The socket service is responsible for real-time communication; it does not replace the booking APIs or act as the source of truth for booking state.

---

## Screenshots

![RideNest landing hero](docs/screenshots/01-hero.png)
*Multi-category vehicle booking landing page built with Next.js App Router and Tailwind CSS.*

### Customer Discovery & Checkout

| Geospatial Search & Route Fare | Checkout & Payment Lifecycle |
| :---: | :---: |
| ![Geospatial vehicle search and route map](docs/screenshots/02-geospatial-search.png) | ![Booking checkout and payment selection](docs/screenshots/03-checkout-payment.png) |
| *MongoDB `2dsphere` 10 km nearby vehicle query, Leaflet + OSRM route, and dynamic fare estimation.* | *State-driven booking confirmation supporting Cash and online payment (UPI, Card, Netbanking via Razorpay).* |

### Real-Time Ride Lifecycle & AI Chat

| Customer Live Tracking | Partner Active Ride & OTP |
| :---: | :---: |
| ![Customer live ride map and ETA](docs/screenshots/04-customer-live-ride.png) | ![Partner active ride and OTP verification](docs/screenshots/05-partner-active-ride.png) |
| *Socket.IO live driver marker updates, route progress, dynamic ETA, and drop OTP.* | *Pickup and drop OTP verification workflow synced in real time.* |

> **In-Ride Chat with Gemini AI Suggestions**
>
> ![In-ride Socket.IO chat with Gemini AI suggestions](docs/screenshots/09-ride-chat.png)
> *Persisted booking chat over Socket.IO with context-aware Gemini quick-reply suggestions.*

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

## Technology stack

| Area | Technologies |
| --- | --- |
| Web framework | Next.js 16 (App Router) |
| UI | React 19 |
| Language | TypeScript |
| Styling | Tailwind CSS 4 |
| Authentication | NextAuth.js v5, Credentials, Google OAuth |
| Database | MongoDB |
| ODM | Mongoose |
| Client state | Redux Toolkit, React Redux |
| Maps | Leaflet, React Leaflet, OpenStreetMap |
| Geocoding and routing | Photon, Nominatim, OSRM, BigDataCloud fallback |
| Real-time communication | Socket.IO |
| Payments | Razorpay |
| File storage | Cloudinary |
| Email | Nodemailer |
| AI integration | Google Gemini API |
| Video KYC | ZegoCloud UIKit |
| Charts | Recharts |
| Rate limiting | Upstash Redis and Ratelimit |
| Animation | Motion |

The Socket.IO service uses Node.js, Express, Socket.IO, Mongoose, Helmet, CORS, and optional Upstash-based HTTP rate limiting.

---

## Repository structure

This repository contains the main Next.js application.

```text
RideNest/
├── public/                  # Static assets
├── src/
│   ├── app/
│   │   ├── admin/           # Admin review and dashboard pages
│   │   ├── api/             # Next.js route handlers
│   │   ├── partner/         # Partner dashboard and onboarding pages
│   │   ├── user/            # Customer search, booking, checkout and ride pages
│   │   ├── video-kyc/       # Video KYC room
│   │   ├── layout.tsx
│   │   └── page.tsx
│   ├── components/          # Shared UI and feature components
│   ├── hooks/               # React hooks
│   ├── lib/                  # Database, auth helpers, integrations and utilities
│   ├── models/               # Mongoose models
│   ├── redux/                # Redux store and slices
│   ├── auth.ts               # NextAuth configuration
│   └── proxy.ts              # Request proxy / route handling
├── next.config.ts
├── package.json
└── README.md
```

The real-time service is maintained separately:

**[Pratik-Tiruwa/ridenest-socketServer](https://github.com/Pratik-Tiruwa/ridenest-socketServer)**

---

## Getting started

### Prerequisites

- Node.js 20.9 or later.
- npm.
- A MongoDB database (local instance or MongoDB Atlas).
- Credentials for the third-party services you intend to run: email, Cloudinary, Razorpay, Google OAuth, Gemini, and ZegoCloud.
- The companion Socket.IO service for live location, chat, and real-time notifications.

### 1. Clone both repositories

Keep the two repositories as sibling folders in your workspace:

```bash
git clone https://github.com/Pratik-Tiruwa/RideNest.git
git clone https://github.com/Pratik-Tiruwa/ridenest-socketServer.git
```

### 2. Install dependencies

Main application:

```bash
cd RideNest
npm install
```

Socket service, from a separate terminal:

```bash
cd ridenest-socketServer
npm install
```

### 3. Configure environment variables

Create a `.env.local` file in the main `RideNest` directory and a `.env` file in the `ridenest-socketServer` directory. See the variable reference below.

### 4. Start the services

Start the Socket.IO service:

```bash
cd ridenest-socketServer
npm run dev
```

Start the Next.js application in another terminal:

```bash
cd RideNest
npm run dev
```

The Next.js development server is configured to run on [http://localhost:3008](http://localhost:3008). The Socket.IO service defaults to port `6000`.

---

## Environment variables

Do not commit real credentials or production secrets. Use separate credentials for local development and deployment.

### Main application: `.env.local`

| Variable | Purpose |
| --- | --- |
| `MONGODB_URL` | MongoDB connection string. |
| `AUTH_SECRET` | NextAuth session/JWT secret. |
| `AUTH_GOOGLE_ID` | Google OAuth client ID. |
| `AUTH_GOOGLE_SECRET` | Google OAuth client secret. |
| `EMAIL` | Sender email address used by Nodemailer. |
| `PASS` | Email account app password when using Gmail SMTP. |
| `CLOUDINARY_CLOUD_NAME` | Cloudinary cloud name. |
| `CLOUDINARY_API_KEY` | Cloudinary API key. |
| `CLOUDINARY_API_SECRET` | Cloudinary API secret. |
| `RAZORPAY_KEY_ID` | Razorpay key ID. |
| `RAZORPAY_KEY_SECRET` | Razorpay key secret. |
| `NEXT_PUBLIC_RAZORPAY_KEY_ID` | Razorpay key ID used by the browser checkout integration. |
| `GEMINI_API_URL` | Gemini generate-content endpoint URL, including the API key as required by the current integration. |
| `NEXT_PUBLIC_ZEGO_APP_ID` | ZegoCloud application ID. |
| `ZEGO_SERVER_SECRET` | ZegoCloud server secret. Keep this server-side. |
| `NEXT_PUBLIC_SOCKET_SERVER_URL` | Socket service URL used by the browser client. |
| `SOCKET_SERVER_URL` | Optional server-side Socket service URL for backend event dispatch. |
| `SOCKET_JWT_SECRET` | Shared secret used to sign and verify Socket.IO authentication tokens. |
| `SOCKET_INTERNAL_SECRET` | Shared secret for authenticated server-to-server socket event requests. |
| `UPSTASH_REDIS_REST_URL` | Optional Upstash Redis REST URL for rate limiting. |
| `UPSTASH_REDIS_REST_TOKEN` | Optional Upstash Redis REST token for rate limiting. |

Example local configuration (replace every placeholder with your own value):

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

### Socket service: `ridenest-socketServer/.env`

| Variable | Purpose |
| --- | --- |
| `PORT` | HTTP and Socket.IO port. Defaults to `6000`. |
| `MONGODB_URL` | MongoDB connection string. It should point to the same database used by the main application. |
| `NEXT_BASE_URL` | Allowed application origin for Socket.IO CORS. |
| `SOCKET_JWT_SECRET` | Must match the main application's socket JWT secret. |
| `SOCKET_INTERNAL_SECRET` | Must match the main application's internal event secret. |
| `UPSTASH_REDIS_REST_URL` | Optional Upstash Redis REST URL for HTTP emit rate limiting. |
| `UPSTASH_REDIS_REST_TOKEN` | Optional Upstash Redis REST token for HTTP emit rate limiting. |

Example:

```env
PORT=6000
MONGODB_URL=mongodb+srv://<username>:<password>@<cluster>/<database>
NEXT_BASE_URL=http://localhost:3008

SOCKET_JWT_SECRET=<same-value-as-main-app>
SOCKET_INTERNAL_SECRET=<same-value-as-main-app>

UPSTASH_REDIS_REST_URL=<upstash-redis-url>
UPSTASH_REDIS_REST_TOKEN=<upstash-redis-token>
```

For local development, configure the same MongoDB database and matching socket secrets in both services. If Upstash variables are omitted, the current rate-limiting implementation does not apply the Redis-backed limits.

---

## Available scripts

### Main application

| Command | Description |
| --- | --- |
| `npm run dev` | Start Next.js in development mode on port 3008. |
| `npm run build` | Create a production build. |
| `npm run start` | Start the production Next.js server. |
| `npm run lint` | Run ESLint. |

### Socket service

| Command | Description |
| --- | --- |
| `npm run dev` | Start the Socket.IO service with Nodemon. |

---

## API overview

The main application exposes REST endpoints through the Next.js App Router. The following table groups the main API areas; it is not intended to be an exhaustive endpoint specification.

| Area | Route prefix | Responsibility |
| --- | --- | --- |
| Authentication | `/api/auth` | Registration, email verification, and NextAuth handlers. |
| Customer bookings | `/api/booking`, `/api/user` | Create, confirm, cancel, and retrieve bookings. |
| Vehicle discovery | `/api/vehicles` | Find nearby approved and active vehicles. |
| Partner operations | `/api/partner` | Booking requests, ride OTPs, onboarding, earnings, and video KYC requests. |
| Administration | `/api/admin` | Dashboard metrics, partner and vehicle reviews, and video KYC administration. |
| Payments | `/api/payment` | Create Razorpay orders and verify checkout signatures. |
| Chat | `/api/chat` | Retrieve and send ride messages and request AI reply suggestions. |
| Real-time authentication | `/api/socket` | Issue short-lived tokens for Socket.IO connections. |

The companion Socket.IO service exposes internal HTTP event-dispatch endpoints and Socket.IO events. Refer to its [README](https://github.com/Pratik-Tiruwa/ridenest-socketServer#readme) for the service-level interface.

---

## Data model overview

The main application uses Mongoose models for the following domain entities:

| Model | Responsibility |
| --- | --- |
| `User` | Account details, role, email verification, partner onboarding and KYC status, online presence, and location. |
| `Vehicle` | Partner-owned vehicle details, registration number, category, image, pricing, approval status, and availability. |
| `Booking` | Customer, driver, and vehicle references; pickup/drop locations; fare; booking and payment status; OTP fields; and commission values. |
| `PartnerDocs` | Cloudinary document URLs and partner document review status. |
| `PartnerBank` | Partner bank and payout information with review status. |
| `ChatMessage` | Booking-scoped chat messages and sender information. |

User and vehicle location data use GeoJSON Point coordinates in `[longitude, latitude]` order. A MongoDB `2dsphere` index supports nearby partner queries.

---

## Engineering notes and limitations

This section describes implementation boundaries that matter when running or extending the project:

- **External services are required for the full workflow.** Maps, email delivery, Cloudinary uploads, Razorpay checkout, Gemini suggestions, ZegoCloud video KYC, and Socket.IO depend on valid service configuration.
- **Rate limiting depends on Upstash configuration.** The current application and socket service skip their Redis-backed rate limiters when the Upstash environment variables are absent. Configure them for environments where rate limiting is required.
- **Payment verification needs further hardening before production use.** The current API validates the Razorpay HMAC signature, but the booking record does not persist the Razorpay order ID. The verification flow should bind the order to the booking and reconcile payment status, amount, and currency with Razorpay, preferably with webhook-based reconciliation and an atomic booking-state transition.
- **Socket delivery is real-time, not durable messaging.** An emitted event is not a persisted message queue and does not guarantee that a disconnected client received or processed it. Important state must remain in MongoDB and be recoverable through the application APIs.
- **Socket deployment needs lifecycle and scaling work.** The current service stores a single socket ID per user. Multi-device support, robust reconnect handling, database-ready startup, and a Redis Socket.IO adapter should be considered before horizontal scaling.
- **Booking transitions are enforced in route handlers.** Keep state-transition checks server-side and make updates atomic where concurrent requests could affect the same booking.
- **Automated tests are not currently documented in the package scripts.** Add unit and integration coverage for authentication, authorization, booking transitions, payment verification, and socket event permissions before treating the application as production-ready.

These are engineering follow-ups, not claims that the application is production-certified.

---

## Future work

Potential next improvements include:

- Add automated unit and integration tests for the critical booking and payment workflows.
- Persist and reconcile Razorpay order/payment identifiers and add webhook handling.
- Make booking state transitions atomic and explicitly model allowed transitions.
- Add reliable multi-device socket session management and reconnect handling.
- Add durable event delivery for notifications that must not be lost.
- Add scheduled bookings and partner payout workflows.
- Add structured logging, monitoring, and operational health checks.
- Add deployment documentation for the Next.js application, MongoDB, and Socket.IO service.

---

## Author

**Pratik Tiruwa**

- GitHub: [@Pratik-Tiruwa](https://github.com/Pratik-Tiruwa)
- Main project: [RideNest](https://github.com/Pratik-Tiruwa/RideNest)
- Real-time service: [ridenest-socketServer](https://github.com/Pratik-Tiruwa/ridenest-socketServer)
