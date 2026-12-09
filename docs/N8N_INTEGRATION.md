# n8n AI-processing integration

PropSpect Pro uses an external n8n workflow to orchestrate AI-assisted processing of inspection media. The workflow definitions and provider credentials are maintained outside this repository and are not included here.

## Processing lifecycle

1. An authorised staff user selects a draft report and uploads inspection images and/or audio through the bulk-upload interface.
2. The application prepares the selected media and submits it to the organisation's configured n8n webhook.
3. The workflow performs the configured media analysis and returns structured room and item data to the Supabase Edge Function callback.
4. The callback validates the payload, resolves the processing job and organisation, verifies the organisation-specific HMAC-SHA256 signature, and persists the resulting report data.
5. The application refreshes the report so the user can review and amend the generated content.

## Callback contract

The callback expects a job identifier and structured room data. Payload validation is enforced with Zod schemas in `supabase/functions/n8n-callback/index.ts`. The callback limits room and item payload sizes and verifies a signature using the relevant organisation webhook secret before persisting results.

The callback endpoint has JWT verification disabled in `supabase/config.toml` because it authenticates automation requests using the HMAC signature. Do not treat the endpoint as unauthenticated: configure a strong, unique signing secret for each organisation and keep it in server-side configuration.

## Configuration boundaries

- Webhook URLs and signing secrets are organisation-specific configuration.
- Supabase service-role credentials and provider API keys must remain in Edge Function secrets.
- Do not commit customer media, production webhook URLs, signing secrets, or service-role credentials.
- The external n8n workflow is deliberately not part of this source repository.

## Implementation references

- Frontend upload flow: `src/pages/AIBulkUpload.tsx`
- Callback implementation: `supabase/functions/n8n-callback/index.ts`
- Function configuration: `supabase/config.toml`


## Related AI classification

The separate `classify-room-photos` Edge Function matches uploaded report photos to the report room/item taxonomy using an OpenAI-compatible vision endpoint. Configure `AI_API_KEY` in Supabase Edge Function secrets. `AI_API_URL` is optional and defaults to the OpenAI chat-completions endpoint. Set `AI_MODEL` to a vision-capable model identifier supported by the configured provider; the function fails with a configuration error if it is missing. This avoids silently selecting an unverified model name. This classifier is separate from the external n8n workflow described above.
