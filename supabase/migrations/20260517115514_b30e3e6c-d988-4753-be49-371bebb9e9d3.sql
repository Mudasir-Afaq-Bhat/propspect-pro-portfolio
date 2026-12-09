CREATE OR REPLACE FUNCTION public.notify_direct_message()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _sender_name text;
  _preview text;
BEGIN
  SELECT COALESCE(NULLIF(trim(name), ''), email, 'Someone')
    INTO _sender_name
    FROM public.profiles WHERE id = NEW.sender_id;

  _preview := CASE
    WHEN length(NEW.body) > 120 THEN substring(NEW.body FROM 1 FOR 117) || '...'
    ELSE NEW.body
  END;

  -- Collapse prior unread message notifications for this conversation
  DELETE FROM public.notifications
   WHERE user_id = NEW.recipient_id
     AND type = 'direct_message'
     AND read = false
     AND (metadata->>'conversation_id') = NEW.conversation_id::text;

  INSERT INTO public.notifications (user_id, type, title, message, action_url, metadata)
  VALUES (
    NEW.recipient_id,
    'direct_message',
    'New message from ' || _sender_name,
    _preview,
    '/messages?conversation=' || NEW.conversation_id::text,
    jsonb_build_object(
      'conversation_id', NEW.conversation_id,
      'sender_id', NEW.sender_id,
      'message_id', NEW.id
    )
  );

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_notify_direct_message ON public.messages;
CREATE TRIGGER trg_notify_direct_message
AFTER INSERT ON public.messages
FOR EACH ROW EXECUTE FUNCTION public.notify_direct_message();

-- Also clear unread notifications when the recipient marks the message read
CREATE OR REPLACE FUNCTION public.clear_message_notification_on_read()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.read_at IS NOT NULL AND OLD.read_at IS NULL THEN
    UPDATE public.notifications
       SET read = true
     WHERE user_id = NEW.recipient_id
       AND type = 'direct_message'
       AND read = false
       AND (metadata->>'conversation_id') = NEW.conversation_id::text;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_clear_message_notification ON public.messages;
CREATE TRIGGER trg_clear_message_notification
AFTER UPDATE ON public.messages
FOR EACH ROW EXECUTE FUNCTION public.clear_message_notification_on_read();