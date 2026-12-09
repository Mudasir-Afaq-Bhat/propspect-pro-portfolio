# PropSpect Pro — Architecture Notes

## Runtime shape

The product is a React 18 + TypeScript single-page application built with Vite. React Router maps the public, staff, administration, tenant and customer areas. TanStack Query is installed for server-state handling. Supabase JS is the client integration for authentication and database access.

## Main application areas

- Public landing and authentication flows
- Staff dashboard, properties, report detail, report lists and photo comparison
- Templates, analytics, scheduling and calendar views
- Team management, messages and settings
- AI bulk upload for image/audio intake
- Tenant portal and tenant report view
- Customer portal

Route wrappers in `src/components/ProtectedRoute.tsx` apply role-aware navigation for the different areas. These checks should always be paired with database-level authorisation; frontend routing is not a security boundary.

## AI-assisted media workflow

```mermaid
sequenceDiagram
    actor Inspector
    participant UI as React application
    participant DB as Supabase
    participant Flow as n8n workflow
    participant AI as AI model/service
    participant Callback as Supabase Edge Function

    Inspector->>UI: Select report and upload media
    UI->>DB: Create / track processing job
    UI->>Flow: Send prepared media to configured webhook
    Flow->>AI: Analyse inspection media
    AI-->>Flow: Structured room and item output
    Flow->>Callback: POST job result + signature
    Callback->>DB: Load job and organisation settings
    Callback->>Callback: Validate payload and HMAC signature
    Callback->>DB: Persist room and item results
    UI->>DB: Refresh report data
```

The n8n workflow and AI provider configuration are external to this repository. This codebase contains the upload interface and callback integration, not the private workflow definitions.

## Edge Functions

The checked-in Supabase configuration declares these functions:

- `n8n-callback` — accepts automation results, validates the payload and verifies an organisation-specific HMAC signature before persisting results.
- `classify-room-photos` — classifies report photos against room/item taxonomies through an OpenAI-compatible vision/chat-completions API. Configure `AI_API_KEY` and `AI_MODEL`; `AI_API_URL` is optional and defaults to the OpenAI chat-completions endpoint.
- `geocode-address` — geocodes property addresses through Mapbox and uses a database cache.
- `optimize-schedule`, `apply-schedule`, `discard-schedule` and `compute-route-matrix` — scheduling and route-operation endpoints.
- `get-mapbox-token`, `generate-pdf`, `upload-template`, `create-invitation` and `process-ai-items` — supporting application functions.

Function JWT settings are defined in `supabase/config.toml`. Review those settings together with each function's own authorisation logic before deployment.

## Configuration boundaries

Frontend configuration currently reads:

- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_PUBLISHABLE_KEY`

Server-side integrations use Supabase Edge Function environment secrets. The photo classifier requires `AI_API_KEY` and `AI_MODEL`; `AI_API_URL` is optional and defaults to `https://api.openai.com/v1/chat/completions`. Choose a vision-capable model supported by the configured provider. Other integrations may require `MAPBOX_PUBLIC_TOKEN` and `GOOGLE_ROUTES_API_KEY`. Keep service-role credentials, webhook signing secrets and provider tokens server-side. Never commit production values or customer data.

## Security review reminders

- Enforce organisation and role isolation in Supabase Row Level Security policies.
- Treat browser route guards as navigation only, not authorisation.
- Keep webhook secrets and service-role keys out of the browser bundle.
- Validate and constrain all inbound webhook payloads.
- Review CORS origins and function JWT configuration for each production endpoint.
- Avoid logging signatures, access tokens, private webhook URLs or customer media.
- Test tenant/customer access boundaries using separate test accounts before release.


## Portfolio screenshots

The repository README includes a small screenshot gallery sourced from the running application. The images are stored in `docs/screenshots/` and are presentation assets only; they are not application fixtures or test data. Before publishing, confirm that screenshots contain no real customer names, property addresses, personal information, access tokens or other confidential details. The current gallery uses redacted examples.
