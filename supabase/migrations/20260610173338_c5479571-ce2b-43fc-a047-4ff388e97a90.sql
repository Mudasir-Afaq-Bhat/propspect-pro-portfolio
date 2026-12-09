
ALTER TABLE public.messages
  ADD COLUMN IF NOT EXISTS attachment_path text,
  ADD COLUMN IF NOT EXISTS attachment_type text,
  ADD COLUMN IF NOT EXISTS attachment_name text,
  ADD COLUMN IF NOT EXISTS attachment_size integer,
  ADD COLUMN IF NOT EXISTS attachment_duration_ms integer;

ALTER TABLE public.messages ALTER COLUMN body DROP NOT NULL;
ALTER TABLE public.messages
  DROP CONSTRAINT IF EXISTS messages_body_or_attachment_chk;
ALTER TABLE public.messages
  ADD CONSTRAINT messages_body_or_attachment_chk
  CHECK (
    (body IS NOT NULL AND length(btrim(body)) > 0)
    OR attachment_path IS NOT NULL
  );

-- Helper: is the current user a participant in this conversation?
CREATE OR REPLACE FUNCTION public.is_conversation_participant(_conv_id uuid, _user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.conversations
    WHERE id = _conv_id AND (user_a = _user_id OR user_b = _user_id)
  )
$$;

-- Storage policies for message-attachments bucket
-- Path layout: {conversation_id}/{uuid}.{ext}
DROP POLICY IF EXISTS "Participants can read message attachments" ON storage.objects;
CREATE POLICY "Participants can read message attachments"
ON storage.objects FOR SELECT TO authenticated
USING (
  bucket_id = 'message-attachments'
  AND public.is_conversation_participant(
    (split_part(name, '/', 1))::uuid,
    auth.uid()
  )
);

DROP POLICY IF EXISTS "Participants can upload message attachments" ON storage.objects;
CREATE POLICY "Participants can upload message attachments"
ON storage.objects FOR INSERT TO authenticated
WITH CHECK (
  bucket_id = 'message-attachments'
  AND public.is_conversation_participant(
    (split_part(name, '/', 1))::uuid,
    auth.uid()
  )
);

DROP POLICY IF EXISTS "Sender can delete own message attachments" ON storage.objects;
CREATE POLICY "Sender can delete own message attachments"
ON storage.objects FOR DELETE TO authenticated
USING (
  bucket_id = 'message-attachments'
  AND owner = auth.uid()
);
