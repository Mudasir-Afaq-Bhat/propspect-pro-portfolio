-- Messaging policy enum and column
CREATE TYPE messaging_policy AS ENUM ('everyone','admins_only','to_admins_only','disabled');
ALTER TABLE public.organizations ADD COLUMN messaging_policy messaging_policy NOT NULL DEFAULT 'everyone';

-- Allow managers to update their org (in addition to owners)
CREATE POLICY "Managers can update org"
ON public.organizations
FOR UPDATE
USING ((id = get_user_org_id(auth.uid())) AND has_elevated_role(auth.uid()))
WITH CHECK ((id = get_user_org_id(auth.uid())) AND has_elevated_role(auth.uid()));

-- Conversations table (1-1 DMs)
CREATE TABLE public.conversations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL,
  user_a uuid NOT NULL,
  user_b uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  last_message_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT conversations_users_ordered CHECK (user_a < user_b),
  UNIQUE (org_id, user_a, user_b)
);

ALTER TABLE public.conversations ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Participants can view conversations"
ON public.conversations FOR SELECT
USING (auth.uid() = user_a OR auth.uid() = user_b);

CREATE POLICY "Participants can insert conversations"
ON public.conversations FOR INSERT
WITH CHECK (
  org_id = get_user_org_id(auth.uid())
  AND (auth.uid() = user_a OR auth.uid() = user_b)
);

CREATE POLICY "Participants can update conversations"
ON public.conversations FOR UPDATE
USING (auth.uid() = user_a OR auth.uid() = user_b);

-- Helper: can a user message another within the org policy?
CREATE OR REPLACE FUNCTION public.can_message(_sender uuid, _recipient uuid)
RETURNS boolean
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _policy messaging_policy;
  _sender_org uuid;
  _recipient_org uuid;
BEGIN
  IF _sender = _recipient THEN RETURN false; END IF;

  SELECT org_id INTO _sender_org FROM profiles WHERE id = _sender;
  SELECT org_id INTO _recipient_org FROM profiles WHERE id = _recipient;
  IF _sender_org IS NULL OR _sender_org <> _recipient_org THEN RETURN false; END IF;

  SELECT messaging_policy INTO _policy FROM organizations WHERE id = _sender_org;
  IF _policy = 'disabled' THEN RETURN false; END IF;
  IF _policy = 'everyone' THEN RETURN true; END IF;
  IF _policy = 'admins_only' THEN
    RETURN public.has_elevated_role(_sender) AND public.has_elevated_role(_recipient);
  END IF;
  IF _policy = 'to_admins_only' THEN
    RETURN public.has_elevated_role(_recipient) OR public.has_elevated_role(_sender);
  END IF;
  RETURN false;
END;
$$;

-- Messages
CREATE TABLE public.messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id uuid NOT NULL REFERENCES public.conversations(id) ON DELETE CASCADE,
  org_id uuid NOT NULL,
  sender_id uuid NOT NULL,
  recipient_id uuid NOT NULL,
  body text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  read_at timestamptz
);

CREATE INDEX idx_messages_conversation ON public.messages(conversation_id, created_at DESC);
CREATE INDEX idx_messages_recipient_unread ON public.messages(recipient_id) WHERE read_at IS NULL;

ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Participants can view messages"
ON public.messages FOR SELECT
USING (sender_id = auth.uid() OR recipient_id = auth.uid());

CREATE POLICY "Sender can insert messages allowed by org policy"
ON public.messages FOR INSERT
WITH CHECK (
  sender_id = auth.uid()
  AND org_id = get_user_org_id(auth.uid())
  AND public.can_message(auth.uid(), recipient_id)
  AND EXISTS (
    SELECT 1 FROM public.conversations c
    WHERE c.id = conversation_id
      AND (c.user_a = auth.uid() OR c.user_b = auth.uid())
      AND (c.user_a = recipient_id OR c.user_b = recipient_id)
  )
);

CREATE POLICY "Recipient can mark messages read"
ON public.messages FOR UPDATE
USING (recipient_id = auth.uid())
WITH CHECK (recipient_id = auth.uid());

-- Trigger: update conversation last_message_at
CREATE OR REPLACE FUNCTION public.bump_conversation_last_message()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  UPDATE public.conversations SET last_message_at = NEW.created_at WHERE id = NEW.conversation_id;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_bump_conversation
AFTER INSERT ON public.messages
FOR EACH ROW EXECUTE FUNCTION public.bump_conversation_last_message();

-- Realtime
ALTER PUBLICATION supabase_realtime ADD TABLE public.messages;
ALTER PUBLICATION supabase_realtime ADD TABLE public.conversations;