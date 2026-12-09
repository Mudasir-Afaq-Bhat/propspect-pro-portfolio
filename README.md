# PropSpect Pro

<p align="center"><img src="docs/brand/propspect-pro-wordmark.svg" alt="PropSpect Pro" width="380"></p>

**AI-assisted property inventory and inspection management.**

[![Portfolio CI](https://github.com/Mudasir-Afaq-Bhat/propspect-pro-portfolio/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/Mudasir-Afaq-Bhat/propspect-pro-portfolio/actions/workflows/ci.yml)

PropSpect Pro is a property operations platform designed to help teams create, manage and share structured inspection reports. It brings property records, inspection workflows, media capture, scheduling and role-specific access into one application, with an AI-assisted media-processing workflow for turning uploaded inspection material into structured room and item data.

> This repository contains the application code. Production credentials, customer records, private automation workflows and operational data are intentionally excluded.

> **Proprietary project — all rights reserved.** This repository is provided for viewing and evaluation only. No licence or permission is granted to reuse, copy, modify, distribute, publish, or create derivative works from the project or its original materials without prior written permission from the rights holder. See [LICENSE](LICENSE). Third-party components remain subject to their own licences.

## Product overview

Property inspections generate large volumes of photos, notes and administrative work. PropSpect Pro is designed to organise that work into a repeatable digital process:

1. Create and manage property records.
2. Prepare an inspection report and select the relevant report workflow.
3. Upload inspection photos and audio, individually or in batches.
4. Send eligible media through an external n8n automation workflow for AI-assisted processing.
5. Receive structured room and item information through a signed callback.
6. Review and manage reports through staff, tenant and customer-facing areas of the application.

The AI workflow is intended to reduce manual report preparation. Product performance figures should be treated as operational targets or customer-specific outcomes, not universal guarantees.

## Product screenshots

The screenshots below show the main application experiences. They are included as a visual product tour; sample property names, addresses and operational figures should not be interpreted as live customer information.

| Dashboard | Property management |
| --- | --- |
| ![PropSpect Pro dashboard](docs/screenshots/dashboard.jpg) | ![PropSpect Pro properties](docs/screenshots/properties.jpg) |

| Inspection report | AI bulk upload |
| --- | --- |
| ![PropSpect Pro inspection report](docs/screenshots/inspection-report.jpg) | ![PropSpect Pro AI bulk upload](docs/screenshots/ai-bulk-upload.jpg) |

## At a glance

| Property operations | Inspection intelligence | Team workflows |
| --- | --- | --- |
| Property and portfolio records | Photo and audio intake | Staff scheduling |
| Check-in / check-out reports | AI-assisted room and item extraction | Tenant and customer portals |
| Report templates and exports | Signed automation callbacks | Team management and messaging |

## Core capabilities

- **Property and report management** — property records, report lists, report details and photo comparison.
- **Inspection workflows** — check-in, check-out and specialist report flows, with reusable templates.
- **AI-assisted media intake** — bulk image and audio upload, room selection, media preparation and processing-job tracking.
- **Workflow integration** — n8n webhook integration with HMAC-SHA256 signature verification on callbacks.
- **Role-aware experiences** — protected staff routes, administration areas, and separate tenant and customer portals.
- **Scheduling and operations** — calendars, assigned schedules, team management and messages.
- **Reporting and oversight** — analytics, audit-related data structures and report status management.
- **Internationalisation** — translation infrastructure using i18next.

## Technical architecture

The application is a React single-page app. Supabase provides the application data and authentication integration, while Supabase Edge Functions handle selected server-side operations. AI media processing is orchestrated outside the frontend through n8n.

```mermaid
flowchart TB
    subgraph USERS["Product experiences"]
        direction LR
        STAFF["Staff & inspectors"]
        TENANTS["Tenants"]
        CUSTOMERS["Customers"]
    end

    subgraph APP["PropSpect Pro · React + TypeScript"]
        direction TB
        UI["Web application"]
        MEDIA["Inspection media intake"]
        REPORTS["Properties · Reports · Scheduling"]
    end

    subgraph SUPABASE["Supabase platform"]
        direction LR
        AUTH["Authentication"]
        DB[("Postgres database")]
        EDGE["Edge Functions"]
    end

    subgraph AUTOMATION["External AI automation"]
        direction LR
        N8N["n8n workflow"]
        AI["AI media analysis"]
        SIGNED["HMAC-signed callback"]
    end

    STAFF --> UI
    TENANTS --> UI
    CUSTOMERS --> UI
    UI --> AUTH
    UI <--> DB
    UI --> REPORTS
    UI --> MEDIA
    MEDIA --> N8N
    N8N --> AI --> SIGNED --> EDGE
    EDGE <--> DB
    UI --> EDGE
```

### Stack visible in this repository

| Area | Technologies |
| --- | --- |
| Frontend | React 18, TypeScript, Vite |
| Routing and data fetching | React Router, TanStack Query |
| UI | Tailwind CSS, Radix UI, shadcn-style components, Lucide |
| Forms and validation | React Hook Form, Zod |
| Backend services | Supabase Auth, Postgres and Edge Functions |
| Automation | n8n webhooks and signed callbacks |
| Mapping | Mapbox geocoding |
| Internationalisation | i18next, react-i18next |

## Repository quality checks

GitHub Actions runs on pushes and pull requests targeting `main`. The workflow installs dependencies, creates the production bundle with `npm run build`, and runs ESLint with `npm run lint`. The workflow is a build-and-lint check; it does not connect to a live Supabase project or run end-to-end tests.

## Engineering notes

### AI media-processing flow

The bulk-upload experience supports image and audio inputs and prepares media before sending it into the configured automation workflow. Processing results are associated with a report through a job identifier. The callback function validates the incoming payload, retrieves the organisation-specific webhook secret and verifies an HMAC-SHA256 signature before writing structured room and item data.

The n8n workflow itself is configured per organisation and is not included in this repository. Secrets and production webhook URLs should be supplied through secure configuration, never committed to source control.

### Access control

The frontend uses protected route wrappers to separate staff, administration, tenant and customer experiences. These client-side route checks are a user-experience layer; data access must also be enforced by Supabase policies and server-side checks.

### Server-side functions

The Supabase functions directory contains server-side integrations, including the n8n callback, room-photo classification, address geocoding, scheduling and route operations. Function-level JWT settings are declared in `supabase/config.toml`.

## Local development

### Requirements

- Node.js (current LTS recommended)
- npm
- A Supabase project configured for the application

### Setup

```bash
git clone https://github.com/Mudasir-Afaq-Bhat/propspect-pro-portfolio.git
cd propspect-pro-portfolio
npm install
```

Copy the example environment file and add the public project values for your own Supabase project:

```bash
cp .env.example .env
```

Then populate the following values in `.env`:

```bash
VITE_SUPABASE_URL=
VITE_SUPABASE_PUBLISHABLE_KEY=
```

Server-side integrations require secrets configured in the Supabase Edge Function environment. The room-photo classifier uses an OpenAI-compatible chat-completions endpoint configured with `AI_API_KEY`, optional `AI_API_URL` (defaults to the OpenAI endpoint), and required `AI_MODEL` (set it to a vision-capable model supported by the configured provider). Other functions may require `MAPBOX_PUBLIC_TOKEN` and `GOOGLE_ROUTES_API_KEY`. Supabase supplies its own project URL and service credentials to deployed functions. Do not put server-side secrets in frontend variables.

Start the development server:

```bash
npm run dev
```

Build for production:

```bash
npm run build
```

Run lint checks:

```bash
npm run lint
```

## Configuration and deployment

1. Configure the Supabase project and apply the database migrations from the repository.
2. Set the frontend Supabase URL and publishable key in the deployment environment.
3. Configure Edge Function secrets, including the Supabase service-role key and any external provider credentials, using the hosting platform's secret manager.
4. Configure organisation-specific n8n webhook URLs and signing secrets in the application.
5. Deploy the frontend and Supabase functions using the deployment process for the target environment.

Never commit real customer data, production environment files, private webhook URLs, signing secrets or service-role keys.

## Scope and attribution

PropSpect Pro is a product founded by **Mudasir Afaq**. This repository documents the application implementation and the integrations represented in the codebase. External automation workflows and third-party services remain separate components; ownership and contribution should be attributed according to the relevant agreements.

---

*Product and implementation details evolve. This README describes the code and configuration currently represented in this repository; it is not a substitute for a production security review or deployment runbook.*
