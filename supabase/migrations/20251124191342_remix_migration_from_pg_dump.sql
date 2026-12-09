CREATE EXTENSION IF NOT EXISTS "pg_graphql";
CREATE EXTENSION IF NOT EXISTS "pg_stat_statements";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";
CREATE EXTENSION IF NOT EXISTS "plpgsql";
CREATE EXTENSION IF NOT EXISTS "supabase_vault";
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
--
-- PostgreSQL database dump
--


-- Dumped from database version 17.6
-- Dumped by pg_dump version 17.7

SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET transaction_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;

--
-- Name: public; Type: SCHEMA; Schema: -; Owner: -
--



--
-- Name: app_role; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.app_role AS ENUM (
    'owner',
    'manager',
    'inspector',
    'client',
    'tenant'
);


--
-- Name: condition_rating; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.condition_rating AS ENUM (
    'new',
    'good',
    'fair',
    'poor'
);


--
-- Name: issue_severity; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.issue_severity AS ENUM (
    'low',
    'medium',
    'high',
    'critical'
);


--
-- Name: report_status; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.report_status AS ENUM (
    'draft',
    'awaiting_signature',
    'finalized'
);


--
-- Name: report_type; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.report_type AS ENUM (
    'check_in',
    'check_out',
    'interim',
    'snagging'
);


--
-- Name: accept_org_invitation(uuid, uuid, public.app_role); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.accept_org_invitation(_invitation_id uuid, _org_id uuid, _role public.app_role) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
DECLARE
  _user_id uuid;
  _result jsonb;
BEGIN
  _user_id := auth.uid();
  
  IF _user_id IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Not authenticated');
  END IF;

  -- Update user's org_id
  UPDATE public.profiles
  SET org_id = _org_id
  WHERE id = _user_id;

  -- Insert or update user role
  INSERT INTO public.user_roles (user_id, role)
  VALUES (_user_id, _role)
  ON CONFLICT (user_id, role) DO NOTHING;

  -- Mark invitation notification as read
  UPDATE public.notifications
  SET read = true
  WHERE id = _invitation_id AND user_id = _user_id;

  RETURN jsonb_build_object('success', true);
EXCEPTION
  WHEN OTHERS THEN
    RETURN jsonb_build_object('success', false, 'error', SQLERRM);
END;
$$;


--
-- Name: decline_org_invitation(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.decline_org_invitation(_invitation_id uuid) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
DECLARE
  _user_id uuid;
BEGIN
  _user_id := auth.uid();
  
  IF _user_id IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Not authenticated');
  END IF;

  -- Delete the notification
  DELETE FROM public.notifications
  WHERE id = _invitation_id AND user_id = _user_id;

  RETURN jsonb_build_object('success', true);
EXCEPTION
  WHEN OTHERS THEN
    RETURN jsonb_build_object('success', false, 'error', SQLERRM);
END;
$$;


--
-- Name: delete_user_account(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.delete_user_account() RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
DECLARE
  _user_id uuid;
  _org_id uuid;
  _is_owner boolean;
  _member_count integer;
BEGIN
  _user_id := auth.uid();
  
  IF _user_id IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Not authenticated');
  END IF;

  -- Get user's org_id and check if owner
  SELECT p.org_id, EXISTS(
    SELECT 1 FROM user_roles WHERE user_id = _user_id AND role = 'owner'
  )
  INTO _org_id, _is_owner
  FROM profiles p
  WHERE p.id = _user_id;

  -- If user is owner, check if they're the only member
  IF _is_owner THEN
    SELECT COUNT(*)
    INTO _member_count
    FROM profiles
    WHERE org_id = _org_id;

    IF _member_count > 1 THEN
      RETURN jsonb_build_object(
        'success', false, 
        'error', 'Cannot delete account while you are the owner with other members. Transfer ownership or remove members first.'
      );
    END IF;

    -- Delete the organization if owner and only member
    DELETE FROM organizations WHERE id = _org_id;
  END IF;

  -- Delete user profile (cascade will handle user_roles)
  DELETE FROM profiles WHERE id = _user_id;
  
  -- Delete auth user
  DELETE FROM auth.users WHERE id = _user_id;

  RETURN jsonb_build_object('success', true);
EXCEPTION
  WHEN OTHERS THEN
    RETURN jsonb_build_object('success', false, 'error', SQLERRM);
END;
$$;


--
-- Name: generate_report_number(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.generate_report_number() RETURNS integer
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
DECLARE
  new_number INTEGER;
  max_attempts INTEGER := 100;
  attempt INTEGER := 0;
BEGIN
  LOOP
    -- Generate random 8-digit number (10000000 to 99999999)
    new_number := floor(random() * 90000000 + 10000000)::INTEGER;
    
    -- Check if this number already exists
    IF NOT EXISTS (SELECT 1 FROM reports WHERE report_number = new_number) THEN
      RETURN new_number;
    END IF;
    
    attempt := attempt + 1;
    IF attempt >= max_attempts THEN
      RAISE EXCEPTION 'Could not generate unique report number after % attempts', max_attempts;
    END IF;
  END LOOP;
END;
$$;


--
-- Name: get_user_org_id(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.get_user_org_id(_user_id uuid) RETURNS uuid
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  select org_id from public.profiles where id = _user_id limit 1
$$;


--
-- Name: handle_new_user(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.handle_new_user() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $_$
DECLARE
  new_org_id uuid;
  user_name text;
  user_email text;
  user_locale text;
BEGIN
  -- Validate email format
  IF NEW.email IS NULL OR NEW.email !~ '^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$' THEN
    RAISE EXCEPTION 'Invalid email format';
  END IF;
  
  -- Sanitize and validate name input
  user_name := COALESCE(
    substring(NEW.raw_user_meta_data->>'name' FROM 1 FOR 100),
    substring(NEW.email FROM '^[^@]+')
  );
  
  -- Remove potentially dangerous characters from name
  user_name := regexp_replace(user_name, '[<>"''\\;]', '', 'g');
  
  -- Ensure name is not empty after sanitization
  IF user_name IS NULL OR trim(user_name) = '' THEN
    user_name := substring(NEW.email FROM '^[^@]+');
  END IF;
  
  user_email := NEW.email;
  
  -- Validate and sanitize locale
  user_locale := COALESCE(NEW.raw_user_meta_data->>'locale', 'en');
  IF user_locale !~ '^[a-z]{2}$' THEN
    user_locale := 'en';
  END IF;

  -- Create organization
  INSERT INTO public.organizations (name, locale_default)
  VALUES (
    user_name || '''s Organization',
    user_locale
  )
  RETURNING id INTO new_org_id;
  
  -- Create user profile
  INSERT INTO public.profiles (id, name, email, org_id, locale)
  VALUES (
    NEW.id,
    user_name,
    user_email,
    new_org_id,
    user_locale
  );
  
  -- Assign owner role
  INSERT INTO public.user_roles (user_id, role)
  VALUES (NEW.id, 'owner');
  
  -- Log user creation for audit trail
  INSERT INTO public.audits (org_id, entity_type, entity_id, action, user_id, metadata_json)
  VALUES (
    new_org_id,
    'user',
    NEW.id,
    'create',
    NEW.id,
    jsonb_build_object(
      'email', NEW.email,
      'source', 'signup',
      'created_at', now()
    )
  );
  
  RETURN NEW;
END;
$_$;


--
-- Name: has_elevated_role(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.has_elevated_role(_user_id uuid) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.user_roles
    WHERE user_id = _user_id
      AND role IN ('owner', 'manager')
  )
$$;


--
-- Name: has_role(uuid, public.app_role); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.has_role(_user_id uuid, _role public.app_role) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.user_roles
    WHERE user_id = _user_id
      AND role = _role
  )
$$;


--
-- Name: notify_inspection_assignment(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.notify_inspection_assignment() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
DECLARE
  _property_address text;
  _report_type text;
  _scheduled_date text;
BEGIN
  -- Only notify if assigned_user_id changed and is not null
  IF NEW.assigned_user_id IS NOT NULL AND 
     (TG_OP = 'INSERT' OR OLD.assigned_user_id IS DISTINCT FROM NEW.assigned_user_id) THEN
    
    -- Get property details
    SELECT p.address_line1 || ', ' || p.city
    INTO _property_address
    FROM properties p
    WHERE p.id = NEW.property_id;

    -- Format report type
    _report_type := CASE NEW.type
      WHEN 'check_in' THEN 'Check-In'
      WHEN 'check_out' THEN 'Check-Out'
      ELSE 'Inspection'
    END;

    -- Format scheduled date
    _scheduled_date := COALESCE(
      to_char(NEW.scheduled_at, 'DD Mon YYYY at HH24:MI'),
      'Not scheduled'
    );

    -- Create notification
    INSERT INTO public.notifications (
      user_id,
      type,
      title,
      message,
      action_url,
      metadata
    )
    VALUES (
      NEW.assigned_user_id,
      'inspection_assigned',
      'New Inspection Assigned',
      'You have been assigned to perform a ' || _report_type || ' inspection at ' || _property_address || ' scheduled for ' || _scheduled_date,
      '/reports/' || NEW.id,
      jsonb_build_object(
        'report_id', NEW.id,
        'property_address', _property_address,
        'scheduled_at', NEW.scheduled_at
      )
    );
  END IF;

  RETURN NEW;
END;
$$;


--
-- Name: set_report_number(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.set_report_number() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
BEGIN
  IF NEW.report_number IS NULL THEN
    NEW.report_number := generate_report_number();
  END IF;
  RETURN NEW;
END;
$$;


--
-- Name: update_ai_processing_jobs_updated_at(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.update_ai_processing_jobs_updated_at() RETURNS trigger
    LANGUAGE plpgsql
    SET search_path TO 'public'
    AS $$
BEGIN
  NEW.updated_at = now();
  IF NEW.status IN ('completed', 'failed') AND OLD.status NOT IN ('completed', 'failed') THEN
    NEW.completed_at = now();
  END IF;
  RETURN NEW;
END;
$$;


--
-- Name: update_updated_at_column(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.update_updated_at_column() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;


SET default_table_access_method = heap;

--
-- Name: ai_processing_jobs; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.ai_processing_jobs (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    org_id uuid NOT NULL,
    report_id uuid NOT NULL,
    status text DEFAULT 'pending'::text NOT NULL,
    file_count integer DEFAULT 0 NOT NULL,
    room_count integer DEFAULT 0 NOT NULL,
    result_json jsonb,
    error_message text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    completed_at timestamp with time zone,
    CONSTRAINT ai_processing_jobs_status_check CHECK ((status = ANY (ARRAY['pending'::text, 'processing'::text, 'completed'::text, 'failed'::text])))
);


--
-- Name: audits; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.audits (
    id uuid DEFAULT extensions.uuid_generate_v4() NOT NULL,
    org_id uuid NOT NULL,
    entity_type text NOT NULL,
    entity_id uuid NOT NULL,
    user_id uuid,
    action text NOT NULL,
    metadata_json jsonb DEFAULT '{}'::jsonb,
    created_at timestamp with time zone DEFAULT now()
);


--
-- Name: clauses; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.clauses (
    id uuid DEFAULT extensions.uuid_generate_v4() NOT NULL,
    org_id uuid NOT NULL,
    key text NOT NULL,
    text_en text NOT NULL,
    text_el text,
    text_tr text,
    tags text[] DEFAULT '{}'::text[],
    created_at timestamp with time zone DEFAULT now(),
    updated_at timestamp with time zone DEFAULT now()
);


--
-- Name: clients; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.clients (
    id uuid DEFAULT extensions.uuid_generate_v4() NOT NULL,
    org_id uuid NOT NULL,
    name text NOT NULL,
    email text,
    phone text,
    notes text,
    created_at timestamp with time zone DEFAULT now(),
    updated_at timestamp with time zone DEFAULT now()
);


--
-- Name: condition_summaries; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.condition_summaries (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    report_id uuid NOT NULL,
    overall_condition text,
    walls_condition text,
    floors_condition text,
    ceilings_condition text,
    windows_condition text,
    doors_condition text,
    kitchen_condition text,
    bathroom_condition text,
    general_notes text,
    maintenance_required text,
    created_at timestamp with time zone DEFAULT now(),
    updated_at timestamp with time zone DEFAULT now(),
    CONSTRAINT condition_summaries_overall_condition_check CHECK ((overall_condition = ANY (ARRAY['excellent'::text, 'good'::text, 'fair'::text, 'poor'::text, 'very_poor'::text])))
);


--
-- Name: invitations; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.invitations (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    token uuid DEFAULT gen_random_uuid() NOT NULL,
    email text NOT NULL,
    role public.app_role NOT NULL,
    org_id uuid NOT NULL,
    created_by uuid NOT NULL,
    expires_at timestamp with time zone DEFAULT (now() + '7 days'::interval) NOT NULL,
    used_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now(),
    CONSTRAINT valid_expiry CHECK ((expires_at > created_at))
);


--
-- Name: issues; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.issues (
    id uuid DEFAULT extensions.uuid_generate_v4() NOT NULL,
    report_id uuid NOT NULL,
    item_id uuid,
    severity public.issue_severity DEFAULT 'medium'::public.issue_severity,
    cost_estimate numeric,
    due_date date,
    status text DEFAULT 'open'::text,
    description text,
    created_at timestamp with time zone DEFAULT now(),
    updated_at timestamp with time zone DEFAULT now()
);


--
-- Name: keys; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.keys (
    id uuid DEFAULT extensions.uuid_generate_v4() NOT NULL,
    report_id uuid NOT NULL,
    description text NOT NULL,
    quantity integer DEFAULT 1,
    photo_id uuid,
    created_at timestamp with time zone DEFAULT now()
);


--
-- Name: media; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.media (
    id uuid DEFAULT extensions.uuid_generate_v4() NOT NULL,
    report_id uuid NOT NULL,
    item_id uuid,
    type text DEFAULT 'image'::text,
    url text NOT NULL,
    caption text,
    annotations_json jsonb DEFAULT '{}'::jsonb,
    created_at timestamp with time zone DEFAULT now()
);


--
-- Name: meter_readings; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.meter_readings (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    checklist_id uuid NOT NULL,
    meter_type text NOT NULL,
    reading numeric(10,2) NOT NULL,
    unit text DEFAULT 'kWh'::text,
    photo_url text,
    notes text,
    created_at timestamp with time zone DEFAULT now(),
    CONSTRAINT meter_readings_meter_type_check CHECK ((meter_type = ANY (ARRAY['electricity'::text, 'gas'::text, 'water'::text, 'heating'::text])))
);


--
-- Name: meters; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.meters (
    id uuid DEFAULT extensions.uuid_generate_v4() NOT NULL,
    report_id uuid NOT NULL,
    type text NOT NULL,
    reading numeric NOT NULL,
    unit text,
    photo_id uuid,
    created_at timestamp with time zone DEFAULT now()
);


--
-- Name: notifications; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.notifications (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    user_id uuid NOT NULL,
    type text NOT NULL,
    title text NOT NULL,
    message text NOT NULL,
    action_url text,
    metadata jsonb DEFAULT '{}'::jsonb,
    read boolean DEFAULT false,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    expires_at timestamp with time zone
);


--
-- Name: organizations; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.organizations (
    id uuid DEFAULT extensions.uuid_generate_v4() NOT NULL,
    name text NOT NULL,
    logo_url text,
    brand_colors jsonb DEFAULT '{"accent": "#f97316", "primary": "#2563eb"}'::jsonb,
    locale_default text DEFAULT 'en'::text,
    created_at timestamp with time zone DEFAULT now(),
    updated_at timestamp with time zone DEFAULT now(),
    n8n_webhook_url text,
    n8n_webhook_secret text
);


--
-- Name: profiles; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.profiles (
    id uuid NOT NULL,
    org_id uuid,
    name text NOT NULL,
    email text NOT NULL,
    locale text DEFAULT 'en'::text,
    avatar_url text,
    created_at timestamp with time zone DEFAULT now(),
    updated_at timestamp with time zone DEFAULT now()
);


--
-- Name: properties; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.properties (
    id uuid DEFAULT extensions.uuid_generate_v4() NOT NULL,
    org_id uuid NOT NULL,
    client_id uuid,
    address_line1 text NOT NULL,
    address_line2 text,
    city text NOT NULL,
    postcode text,
    property_type text,
    notes text,
    tags text[] DEFAULT '{}'::text[],
    created_at timestamp with time zone DEFAULT now(),
    updated_at timestamp with time zone DEFAULT now(),
    bedrooms integer,
    bathrooms numeric(3,1),
    furnishing_status text,
    CONSTRAINT properties_furnishing_status_check CHECK ((furnishing_status = ANY (ARRAY['furnished'::text, 'unfurnished'::text, 'part_furnished'::text])))
);


--
-- Name: report_checklists; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.report_checklists (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    report_id uuid NOT NULL,
    smoking_allowed boolean DEFAULT false,
    smoking_evidence text,
    pets_allowed boolean DEFAULT false,
    pets_present boolean DEFAULT false,
    pet_notes text,
    keys_count integer DEFAULT 0,
    keys_description text,
    keys_photo_url text,
    fire_alarm_working boolean,
    fire_alarm_notes text,
    carbon_monoxide_alarm boolean,
    smoke_detectors_count integer DEFAULT 0,
    odor_present boolean DEFAULT false,
    odor_description text,
    cleaning_required boolean DEFAULT false,
    cleaning_notes text,
    electricity_working boolean DEFAULT true,
    water_working boolean DEFAULT true,
    heating_working boolean DEFAULT true,
    created_at timestamp with time zone DEFAULT now(),
    updated_at timestamp with time zone DEFAULT now()
);


--
-- Name: report_items; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.report_items (
    id uuid DEFAULT extensions.uuid_generate_v4() NOT NULL,
    section_id uuid NOT NULL,
    room_id uuid,
    name text NOT NULL,
    condition public.condition_rating,
    notes text,
    findings_json jsonb DEFAULT '{}'::jsonb,
    created_at timestamp with time zone DEFAULT now(),
    updated_at timestamp with time zone DEFAULT now()
);


--
-- Name: report_sections; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.report_sections (
    id uuid DEFAULT extensions.uuid_generate_v4() NOT NULL,
    report_id uuid NOT NULL,
    key text NOT NULL,
    title text NOT NULL,
    section_order integer DEFAULT 0,
    json_data jsonb DEFAULT '{}'::jsonb,
    created_at timestamp with time zone DEFAULT now()
);


--
-- Name: reports; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.reports (
    id uuid DEFAULT extensions.uuid_generate_v4() NOT NULL,
    org_id uuid NOT NULL,
    property_id uuid NOT NULL,
    template_id uuid,
    type public.report_type NOT NULL,
    status public.report_status DEFAULT 'draft'::public.report_status,
    version integer DEFAULT 1,
    assigned_user_id uuid,
    scheduled_at timestamp with time zone,
    finalized_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now(),
    updated_at timestamp with time zone DEFAULT now(),
    deleted_at timestamp with time zone,
    report_number integer,
    tenancy_start_date date,
    tenancy_end_date date,
    occupants_count integer
);


--
-- Name: rooms; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.rooms (
    id uuid DEFAULT extensions.uuid_generate_v4() NOT NULL,
    property_id uuid NOT NULL,
    name text NOT NULL,
    room_order integer DEFAULT 0,
    created_at timestamp with time zone DEFAULT now()
);


--
-- Name: shares; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.shares (
    id uuid DEFAULT extensions.uuid_generate_v4() NOT NULL,
    report_id uuid NOT NULL,
    role_allowed public.app_role NOT NULL,
    email text NOT NULL,
    token text NOT NULL,
    expires_at timestamp with time zone NOT NULL,
    access_count integer DEFAULT 0,
    created_at timestamp with time zone DEFAULT now()
);


--
-- Name: signatures; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.signatures (
    id uuid DEFAULT extensions.uuid_generate_v4() NOT NULL,
    report_id uuid NOT NULL,
    role text NOT NULL,
    name text NOT NULL,
    signed_at timestamp with time zone DEFAULT now(),
    ip text,
    signature_image_url text,
    hash text,
    created_at timestamp with time zone DEFAULT now()
);


--
-- Name: templates; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.templates (
    id uuid DEFAULT extensions.uuid_generate_v4() NOT NULL,
    org_id uuid NOT NULL,
    type public.report_type NOT NULL,
    name text NOT NULL,
    is_default boolean DEFAULT false,
    json_schema jsonb DEFAULT '{}'::jsonb,
    created_at timestamp with time zone DEFAULT now(),
    updated_at timestamp with time zone DEFAULT now()
);


--
-- Name: user_roles; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.user_roles (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    user_id uuid NOT NULL,
    role public.app_role NOT NULL,
    created_at timestamp with time zone DEFAULT now()
);


--
-- Name: ai_processing_jobs ai_processing_jobs_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.ai_processing_jobs
    ADD CONSTRAINT ai_processing_jobs_pkey PRIMARY KEY (id);


--
-- Name: audits audits_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.audits
    ADD CONSTRAINT audits_pkey PRIMARY KEY (id);


--
-- Name: clauses clauses_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.clauses
    ADD CONSTRAINT clauses_pkey PRIMARY KEY (id);


--
-- Name: clients clients_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.clients
    ADD CONSTRAINT clients_pkey PRIMARY KEY (id);


--
-- Name: condition_summaries condition_summaries_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.condition_summaries
    ADD CONSTRAINT condition_summaries_pkey PRIMARY KEY (id);


--
-- Name: condition_summaries condition_summaries_report_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.condition_summaries
    ADD CONSTRAINT condition_summaries_report_id_key UNIQUE (report_id);


--
-- Name: invitations invitations_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.invitations
    ADD CONSTRAINT invitations_pkey PRIMARY KEY (id);


--
-- Name: invitations invitations_token_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.invitations
    ADD CONSTRAINT invitations_token_key UNIQUE (token);


--
-- Name: issues issues_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.issues
    ADD CONSTRAINT issues_pkey PRIMARY KEY (id);


--
-- Name: keys keys_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.keys
    ADD CONSTRAINT keys_pkey PRIMARY KEY (id);


--
-- Name: media media_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.media
    ADD CONSTRAINT media_pkey PRIMARY KEY (id);


--
-- Name: meter_readings meter_readings_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.meter_readings
    ADD CONSTRAINT meter_readings_pkey PRIMARY KEY (id);


--
-- Name: meters meters_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.meters
    ADD CONSTRAINT meters_pkey PRIMARY KEY (id);


--
-- Name: notifications notifications_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.notifications
    ADD CONSTRAINT notifications_pkey PRIMARY KEY (id);


--
-- Name: organizations organizations_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.organizations
    ADD CONSTRAINT organizations_pkey PRIMARY KEY (id);


--
-- Name: profiles profiles_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.profiles
    ADD CONSTRAINT profiles_pkey PRIMARY KEY (id);


--
-- Name: properties properties_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.properties
    ADD CONSTRAINT properties_pkey PRIMARY KEY (id);


--
-- Name: report_checklists report_checklists_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.report_checklists
    ADD CONSTRAINT report_checklists_pkey PRIMARY KEY (id);


--
-- Name: report_items report_items_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.report_items
    ADD CONSTRAINT report_items_pkey PRIMARY KEY (id);


--
-- Name: report_sections report_sections_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.report_sections
    ADD CONSTRAINT report_sections_pkey PRIMARY KEY (id);


--
-- Name: reports reports_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.reports
    ADD CONSTRAINT reports_pkey PRIMARY KEY (id);


--
-- Name: rooms rooms_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.rooms
    ADD CONSTRAINT rooms_pkey PRIMARY KEY (id);


--
-- Name: shares shares_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.shares
    ADD CONSTRAINT shares_pkey PRIMARY KEY (id);


--
-- Name: shares shares_token_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.shares
    ADD CONSTRAINT shares_token_key UNIQUE (token);


--
-- Name: signatures signatures_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.signatures
    ADD CONSTRAINT signatures_pkey PRIMARY KEY (id);


--
-- Name: templates templates_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.templates
    ADD CONSTRAINT templates_pkey PRIMARY KEY (id);


--
-- Name: user_roles user_roles_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.user_roles
    ADD CONSTRAINT user_roles_pkey PRIMARY KEY (id);


--
-- Name: user_roles user_roles_user_id_role_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.user_roles
    ADD CONSTRAINT user_roles_user_id_role_key UNIQUE (user_id, role);


--
-- Name: idx_ai_processing_jobs_org_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_ai_processing_jobs_org_id ON public.ai_processing_jobs USING btree (org_id);


--
-- Name: idx_ai_processing_jobs_report_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_ai_processing_jobs_report_id ON public.ai_processing_jobs USING btree (report_id);


--
-- Name: idx_ai_processing_jobs_status; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_ai_processing_jobs_status ON public.ai_processing_jobs USING btree (status);


--
-- Name: idx_condition_summaries_report_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_condition_summaries_report_id ON public.condition_summaries USING btree (report_id);


--
-- Name: idx_invitations_email; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_invitations_email ON public.invitations USING btree (email);


--
-- Name: idx_invitations_token; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_invitations_token ON public.invitations USING btree (token);


--
-- Name: idx_meter_readings_checklist_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_meter_readings_checklist_id ON public.meter_readings USING btree (checklist_id);


--
-- Name: idx_notifications_unread; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_notifications_unread ON public.notifications USING btree (user_id, read) WHERE (read = false);


--
-- Name: idx_notifications_user_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_notifications_user_id ON public.notifications USING btree (user_id, created_at DESC);


--
-- Name: idx_report_checklists_report_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_report_checklists_report_id ON public.report_checklists USING btree (report_id);


--
-- Name: idx_reports_deleted_at; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_reports_deleted_at ON public.reports USING btree (deleted_at);


--
-- Name: reports set_report_number_trigger; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER set_report_number_trigger BEFORE INSERT ON public.reports FOR EACH ROW EXECUTE FUNCTION public.set_report_number();


--
-- Name: reports trigger_notify_inspection_assignment; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trigger_notify_inspection_assignment AFTER INSERT OR UPDATE OF assigned_user_id ON public.reports FOR EACH ROW EXECUTE FUNCTION public.notify_inspection_assignment();


--
-- Name: ai_processing_jobs update_ai_processing_jobs_updated_at; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER update_ai_processing_jobs_updated_at BEFORE UPDATE ON public.ai_processing_jobs FOR EACH ROW EXECUTE FUNCTION public.update_ai_processing_jobs_updated_at();


--
-- Name: condition_summaries update_condition_summaries_updated_at; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER update_condition_summaries_updated_at BEFORE UPDATE ON public.condition_summaries FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();


--
-- Name: organizations update_organizations_updated_at; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER update_organizations_updated_at BEFORE UPDATE ON public.organizations FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();


--
-- Name: profiles update_profiles_updated_at; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER update_profiles_updated_at BEFORE UPDATE ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();


--
-- Name: properties update_properties_updated_at; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER update_properties_updated_at BEFORE UPDATE ON public.properties FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();


--
-- Name: report_checklists update_report_checklists_updated_at; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER update_report_checklists_updated_at BEFORE UPDATE ON public.report_checklists FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();


--
-- Name: report_items update_report_items_updated_at; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER update_report_items_updated_at BEFORE UPDATE ON public.report_items FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();


--
-- Name: reports update_reports_updated_at; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER update_reports_updated_at BEFORE UPDATE ON public.reports FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();


--
-- Name: templates update_templates_updated_at; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER update_templates_updated_at BEFORE UPDATE ON public.templates FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();


--
-- Name: ai_processing_jobs ai_processing_jobs_org_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.ai_processing_jobs
    ADD CONSTRAINT ai_processing_jobs_org_id_fkey FOREIGN KEY (org_id) REFERENCES public.organizations(id) ON DELETE CASCADE;


--
-- Name: ai_processing_jobs ai_processing_jobs_report_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.ai_processing_jobs
    ADD CONSTRAINT ai_processing_jobs_report_id_fkey FOREIGN KEY (report_id) REFERENCES public.reports(id) ON DELETE CASCADE;


--
-- Name: audits audits_org_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.audits
    ADD CONSTRAINT audits_org_id_fkey FOREIGN KEY (org_id) REFERENCES public.organizations(id) ON DELETE CASCADE;


--
-- Name: audits audits_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.audits
    ADD CONSTRAINT audits_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.profiles(id) ON DELETE SET NULL;


--
-- Name: clauses clauses_org_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.clauses
    ADD CONSTRAINT clauses_org_id_fkey FOREIGN KEY (org_id) REFERENCES public.organizations(id) ON DELETE CASCADE;


--
-- Name: clients clients_org_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.clients
    ADD CONSTRAINT clients_org_id_fkey FOREIGN KEY (org_id) REFERENCES public.organizations(id) ON DELETE CASCADE;


--
-- Name: condition_summaries condition_summaries_report_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.condition_summaries
    ADD CONSTRAINT condition_summaries_report_id_fkey FOREIGN KEY (report_id) REFERENCES public.reports(id) ON DELETE CASCADE;


--
-- Name: invitations invitations_created_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.invitations
    ADD CONSTRAINT invitations_created_by_fkey FOREIGN KEY (created_by) REFERENCES auth.users(id);


--
-- Name: invitations invitations_org_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.invitations
    ADD CONSTRAINT invitations_org_id_fkey FOREIGN KEY (org_id) REFERENCES public.organizations(id) ON DELETE CASCADE;


--
-- Name: issues issues_item_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.issues
    ADD CONSTRAINT issues_item_id_fkey FOREIGN KEY (item_id) REFERENCES public.report_items(id) ON DELETE CASCADE;


--
-- Name: issues issues_report_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.issues
    ADD CONSTRAINT issues_report_id_fkey FOREIGN KEY (report_id) REFERENCES public.reports(id) ON DELETE CASCADE;


--
-- Name: keys keys_photo_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.keys
    ADD CONSTRAINT keys_photo_id_fkey FOREIGN KEY (photo_id) REFERENCES public.media(id) ON DELETE SET NULL;


--
-- Name: keys keys_report_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.keys
    ADD CONSTRAINT keys_report_id_fkey FOREIGN KEY (report_id) REFERENCES public.reports(id) ON DELETE CASCADE;


--
-- Name: media media_item_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.media
    ADD CONSTRAINT media_item_id_fkey FOREIGN KEY (item_id) REFERENCES public.report_items(id) ON DELETE CASCADE;


--
-- Name: media media_report_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.media
    ADD CONSTRAINT media_report_id_fkey FOREIGN KEY (report_id) REFERENCES public.reports(id) ON DELETE CASCADE;


--
-- Name: meter_readings meter_readings_checklist_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.meter_readings
    ADD CONSTRAINT meter_readings_checklist_id_fkey FOREIGN KEY (checklist_id) REFERENCES public.report_checklists(id) ON DELETE CASCADE;


--
-- Name: meters meters_photo_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.meters
    ADD CONSTRAINT meters_photo_id_fkey FOREIGN KEY (photo_id) REFERENCES public.media(id) ON DELETE SET NULL;


--
-- Name: meters meters_report_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.meters
    ADD CONSTRAINT meters_report_id_fkey FOREIGN KEY (report_id) REFERENCES public.reports(id) ON DELETE CASCADE;


--
-- Name: notifications notifications_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.notifications
    ADD CONSTRAINT notifications_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;


--
-- Name: profiles profiles_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.profiles
    ADD CONSTRAINT profiles_id_fkey FOREIGN KEY (id) REFERENCES auth.users(id) ON DELETE CASCADE;


--
-- Name: profiles profiles_org_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.profiles
    ADD CONSTRAINT profiles_org_id_fkey FOREIGN KEY (org_id) REFERENCES public.organizations(id) ON DELETE CASCADE;


--
-- Name: properties properties_client_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.properties
    ADD CONSTRAINT properties_client_id_fkey FOREIGN KEY (client_id) REFERENCES public.clients(id) ON DELETE SET NULL;


--
-- Name: properties properties_org_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.properties
    ADD CONSTRAINT properties_org_id_fkey FOREIGN KEY (org_id) REFERENCES public.organizations(id) ON DELETE CASCADE;


--
-- Name: report_checklists report_checklists_report_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.report_checklists
    ADD CONSTRAINT report_checklists_report_id_fkey FOREIGN KEY (report_id) REFERENCES public.reports(id) ON DELETE CASCADE;


--
-- Name: report_items report_items_room_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.report_items
    ADD CONSTRAINT report_items_room_id_fkey FOREIGN KEY (room_id) REFERENCES public.rooms(id) ON DELETE SET NULL;


--
-- Name: report_items report_items_section_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.report_items
    ADD CONSTRAINT report_items_section_id_fkey FOREIGN KEY (section_id) REFERENCES public.report_sections(id) ON DELETE CASCADE;


--
-- Name: report_sections report_sections_report_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.report_sections
    ADD CONSTRAINT report_sections_report_id_fkey FOREIGN KEY (report_id) REFERENCES public.reports(id) ON DELETE CASCADE;


--
-- Name: reports reports_assigned_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.reports
    ADD CONSTRAINT reports_assigned_user_id_fkey FOREIGN KEY (assigned_user_id) REFERENCES public.profiles(id) ON DELETE SET NULL;


--
-- Name: reports reports_org_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.reports
    ADD CONSTRAINT reports_org_id_fkey FOREIGN KEY (org_id) REFERENCES public.organizations(id) ON DELETE CASCADE;


--
-- Name: reports reports_property_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.reports
    ADD CONSTRAINT reports_property_id_fkey FOREIGN KEY (property_id) REFERENCES public.properties(id) ON DELETE CASCADE;


--
-- Name: reports reports_template_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.reports
    ADD CONSTRAINT reports_template_id_fkey FOREIGN KEY (template_id) REFERENCES public.templates(id) ON DELETE SET NULL;


--
-- Name: rooms rooms_property_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.rooms
    ADD CONSTRAINT rooms_property_id_fkey FOREIGN KEY (property_id) REFERENCES public.properties(id) ON DELETE CASCADE;


--
-- Name: shares shares_report_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.shares
    ADD CONSTRAINT shares_report_id_fkey FOREIGN KEY (report_id) REFERENCES public.reports(id) ON DELETE CASCADE;


--
-- Name: signatures signatures_report_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.signatures
    ADD CONSTRAINT signatures_report_id_fkey FOREIGN KEY (report_id) REFERENCES public.reports(id) ON DELETE CASCADE;


--
-- Name: templates templates_org_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.templates
    ADD CONSTRAINT templates_org_id_fkey FOREIGN KEY (org_id) REFERENCES public.organizations(id) ON DELETE CASCADE;


--
-- Name: user_roles user_roles_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.user_roles
    ADD CONSTRAINT user_roles_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;


--
-- Name: clients Anonymous users cannot access clients; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Anonymous users cannot access clients" ON public.clients TO anon USING (false);


--
-- Name: profiles Anonymous users cannot access profiles; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Anonymous users cannot access profiles" ON public.profiles FOR SELECT TO anon USING (false);


--
-- Name: reports Assigned users can update draft reports; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Assigned users can update draft reports" ON public.reports FOR UPDATE USING (((assigned_user_id = auth.uid()) AND (status = 'draft'::public.report_status)));


--
-- Name: profiles Authenticated users can view profiles in their org; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Authenticated users can view profiles in their org" ON public.profiles FOR SELECT TO authenticated USING ((org_id = public.get_user_org_id(auth.uid())));


--
-- Name: reports Inspectors can create reports; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Inspectors can create reports" ON public.reports FOR INSERT WITH CHECK ((org_id IN ( SELECT profiles.org_id
   FROM public.profiles
  WHERE (profiles.id = auth.uid()))));


--
-- Name: shares Managers and owners can create shares; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Managers and owners can create shares" ON public.shares FOR INSERT WITH CHECK ((report_id IN ( SELECT r.id
   FROM public.reports r
  WHERE (r.org_id IN ( SELECT p.org_id
           FROM public.profiles p
          WHERE ((p.id = auth.uid()) AND public.has_elevated_role(auth.uid())))))));


--
-- Name: clients Managers and owners can delete clients; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Managers and owners can delete clients" ON public.clients FOR DELETE TO authenticated USING (((org_id IN ( SELECT p.org_id
   FROM public.profiles p
  WHERE (p.id = auth.uid()))) AND public.has_elevated_role(auth.uid())));


--
-- Name: shares Managers and owners can delete shares; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Managers and owners can delete shares" ON public.shares FOR DELETE USING ((report_id IN ( SELECT r.id
   FROM public.reports r
  WHERE (r.org_id IN ( SELECT p.org_id
           FROM public.profiles p
          WHERE ((p.id = auth.uid()) AND public.has_elevated_role(auth.uid())))))));


--
-- Name: clients Managers and owners can insert clients; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Managers and owners can insert clients" ON public.clients FOR INSERT TO authenticated WITH CHECK (((org_id IN ( SELECT p.org_id
   FROM public.profiles p
  WHERE (p.id = auth.uid()))) AND public.has_elevated_role(auth.uid())));


--
-- Name: properties Managers and owners can insert properties; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Managers and owners can insert properties" ON public.properties FOR INSERT WITH CHECK ((org_id IN ( SELECT p.org_id
   FROM public.profiles p
  WHERE ((p.id = auth.uid()) AND public.has_elevated_role(auth.uid())))));


--
-- Name: clients Managers and owners can select clients; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Managers and owners can select clients" ON public.clients FOR SELECT TO authenticated USING (((org_id IN ( SELECT p.org_id
   FROM public.profiles p
  WHERE (p.id = auth.uid()))) AND public.has_elevated_role(auth.uid())));


--
-- Name: clients Managers and owners can update clients; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Managers and owners can update clients" ON public.clients FOR UPDATE TO authenticated USING (((org_id IN ( SELECT p.org_id
   FROM public.profiles p
  WHERE (p.id = auth.uid()))) AND public.has_elevated_role(auth.uid()))) WITH CHECK (((org_id IN ( SELECT p.org_id
   FROM public.profiles p
  WHERE (p.id = auth.uid()))) AND public.has_elevated_role(auth.uid())));


--
-- Name: properties Managers and owners can update properties; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Managers and owners can update properties" ON public.properties FOR UPDATE USING ((org_id IN ( SELECT p.org_id
   FROM public.profiles p
  WHERE ((p.id = auth.uid()) AND public.has_elevated_role(auth.uid())))));


--
-- Name: shares Managers and owners can update shares; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Managers and owners can update shares" ON public.shares FOR UPDATE USING ((report_id IN ( SELECT r.id
   FROM public.reports r
  WHERE (r.org_id IN ( SELECT p.org_id
           FROM public.profiles p
          WHERE ((p.id = auth.uid()) AND public.has_elevated_role(auth.uid())))))));


--
-- Name: shares Managers and owners can view shares; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Managers and owners can view shares" ON public.shares FOR SELECT USING ((report_id IN ( SELECT r.id
   FROM public.reports r
  WHERE (r.org_id IN ( SELECT p.org_id
           FROM public.profiles p
          WHERE ((p.id = auth.uid()) AND public.has_elevated_role(auth.uid())))))));


--
-- Name: signatures Managers owners and assigned users can manage signatures; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Managers owners and assigned users can manage signatures" ON public.signatures USING ((report_id IN ( SELECT r.id
   FROM public.reports r
  WHERE ((r.org_id IN ( SELECT p.org_id
           FROM public.profiles p
          WHERE (p.id = auth.uid()))) AND (public.has_elevated_role(auth.uid()) OR (r.assigned_user_id = auth.uid()))))));


--
-- Name: signatures Managers owners and assigned users can view signatures; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Managers owners and assigned users can view signatures" ON public.signatures FOR SELECT USING ((report_id IN ( SELECT r.id
   FROM public.reports r
  WHERE ((r.org_id IN ( SELECT p.org_id
           FROM public.profiles p
          WHERE (p.id = auth.uid()))) AND (public.has_elevated_role(auth.uid()) OR (r.assigned_user_id = auth.uid()))))));


--
-- Name: audits Org access; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Org access" ON public.audits USING ((org_id IN ( SELECT profiles.org_id
   FROM public.profiles
  WHERE (profiles.id = auth.uid()))));


--
-- Name: issues Org access; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Org access" ON public.issues USING ((report_id IN ( SELECT reports.id
   FROM public.reports
  WHERE (reports.org_id IN ( SELECT profiles.org_id
           FROM public.profiles
          WHERE (profiles.id = auth.uid()))))));


--
-- Name: keys Org access; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Org access" ON public.keys USING ((report_id IN ( SELECT reports.id
   FROM public.reports
  WHERE (reports.org_id IN ( SELECT profiles.org_id
           FROM public.profiles
          WHERE (profiles.id = auth.uid()))))));


--
-- Name: media Org access; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Org access" ON public.media USING ((report_id IN ( SELECT reports.id
   FROM public.reports
  WHERE (reports.org_id IN ( SELECT profiles.org_id
           FROM public.profiles
          WHERE (profiles.id = auth.uid()))))));


--
-- Name: meters Org access; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Org access" ON public.meters USING ((report_id IN ( SELECT reports.id
   FROM public.reports
  WHERE (reports.org_id IN ( SELECT profiles.org_id
           FROM public.profiles
          WHERE (profiles.id = auth.uid()))))));


--
-- Name: report_items Org access; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Org access" ON public.report_items USING ((section_id IN ( SELECT report_sections.id
   FROM public.report_sections
  WHERE (report_sections.report_id IN ( SELECT reports.id
           FROM public.reports
          WHERE (reports.org_id IN ( SELECT profiles.org_id
                   FROM public.profiles
                  WHERE (profiles.id = auth.uid()))))))));


--
-- Name: report_sections Org access; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Org access" ON public.report_sections USING ((report_id IN ( SELECT reports.id
   FROM public.reports
  WHERE (reports.org_id IN ( SELECT profiles.org_id
           FROM public.profiles
          WHERE (profiles.id = auth.uid()))))));


--
-- Name: rooms Org access; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Org access" ON public.rooms USING ((property_id IN ( SELECT properties.id
   FROM public.properties
  WHERE (properties.org_id IN ( SELECT profiles.org_id
           FROM public.profiles
          WHERE (profiles.id = auth.uid()))))));


--
-- Name: report_checklists Org access to checklists; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Org access to checklists" ON public.report_checklists USING ((report_id IN ( SELECT reports.id
   FROM public.reports
  WHERE (reports.org_id IN ( SELECT profiles.org_id
           FROM public.profiles
          WHERE (profiles.id = auth.uid()))))));


--
-- Name: condition_summaries Org access to condition summaries; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Org access to condition summaries" ON public.condition_summaries USING ((report_id IN ( SELECT reports.id
   FROM public.reports
  WHERE (reports.org_id IN ( SELECT profiles.org_id
           FROM public.profiles
          WHERE (profiles.id = auth.uid()))))));


--
-- Name: meter_readings Org access to meter readings; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Org access to meter readings" ON public.meter_readings USING ((checklist_id IN ( SELECT report_checklists.id
   FROM public.report_checklists
  WHERE (report_checklists.report_id IN ( SELECT reports.id
           FROM public.reports
          WHERE (reports.org_id IN ( SELECT profiles.org_id
                   FROM public.profiles
                  WHERE (profiles.id = auth.uid()))))))));


--
-- Name: clauses Owners and managers can manage clauses; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Owners and managers can manage clauses" ON public.clauses USING ((org_id IN ( SELECT p.org_id
   FROM public.profiles p
  WHERE ((p.id = auth.uid()) AND public.has_elevated_role(auth.uid())))));


--
-- Name: templates Owners and managers can manage templates; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Owners and managers can manage templates" ON public.templates USING ((org_id IN ( SELECT p.org_id
   FROM public.profiles p
  WHERE ((p.id = auth.uid()) AND public.has_elevated_role(auth.uid())))));


--
-- Name: profiles Owners can delete profiles in their org; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Owners can delete profiles in their org" ON public.profiles FOR DELETE USING (((id <> auth.uid()) AND (EXISTS ( SELECT 1
   FROM public.user_roles
  WHERE ((user_roles.user_id = auth.uid()) AND (user_roles.role = 'owner'::public.app_role))))));


--
-- Name: properties Owners can delete properties; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Owners can delete properties" ON public.properties FOR DELETE USING ((org_id IN ( SELECT p.org_id
   FROM public.profiles p
  WHERE ((p.id = auth.uid()) AND public.has_role(auth.uid(), 'owner'::public.app_role)))));


--
-- Name: reports Owners can delete reports in their org; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Owners can delete reports in their org" ON public.reports FOR DELETE TO authenticated USING ((org_id IN ( SELECT p.org_id
   FROM public.profiles p
  WHERE ((p.id = auth.uid()) AND public.has_role(auth.uid(), 'owner'::public.app_role)))));


--
-- Name: invitations Owners can manage invitations; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Owners can manage invitations" ON public.invitations TO authenticated USING ((org_id IN ( SELECT p.org_id
   FROM public.profiles p
  WHERE ((p.id = auth.uid()) AND public.has_role(auth.uid(), 'owner'::public.app_role)))));


--
-- Name: user_roles Owners can manage roles in their org; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Owners can manage roles in their org" ON public.user_roles USING ((user_id IN ( SELECT p.id
   FROM public.profiles p
  WHERE (p.org_id IN ( SELECT profiles.org_id
           FROM public.profiles
          WHERE ((profiles.id = auth.uid()) AND public.has_role(auth.uid(), 'owner'::public.app_role)))))));


--
-- Name: organizations Owners can update org; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Owners can update org" ON public.organizations FOR UPDATE USING ((id IN ( SELECT p.org_id
   FROM public.profiles p
  WHERE ((p.id = auth.uid()) AND public.has_role(auth.uid(), 'owner'::public.app_role)))));


--
-- Name: notifications Service role can insert notifications; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Service role can insert notifications" ON public.notifications FOR INSERT TO authenticated WITH CHECK (true);


--
-- Name: ai_processing_jobs System can update processing jobs; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "System can update processing jobs" ON public.ai_processing_jobs FOR UPDATE USING (true);


--
-- Name: ai_processing_jobs Users can create processing jobs for their org; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Users can create processing jobs for their org" ON public.ai_processing_jobs FOR INSERT WITH CHECK ((org_id IN ( SELECT profiles.org_id
   FROM public.profiles
  WHERE (profiles.id = auth.uid()))));


--
-- Name: notifications Users can delete own notifications; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Users can delete own notifications" ON public.notifications FOR DELETE TO authenticated USING ((user_id = auth.uid()));


--
-- Name: ai_processing_jobs Users can delete their org's processing jobs; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Users can delete their org's processing jobs" ON public.ai_processing_jobs FOR DELETE USING ((org_id IN ( SELECT profiles.org_id
   FROM public.profiles
  WHERE (profiles.id = auth.uid()))));


--
-- Name: profiles Users can insert own profile via trigger only; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Users can insert own profile via trigger only" ON public.profiles FOR INSERT WITH CHECK ((id = auth.uid()));


--
-- Name: notifications Users can update own notifications; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Users can update own notifications" ON public.notifications FOR UPDATE TO authenticated USING ((user_id = auth.uid())) WITH CHECK ((user_id = auth.uid()));


--
-- Name: profiles Users can update own profile; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Users can update own profile" ON public.profiles FOR UPDATE USING ((id = auth.uid())) WITH CHECK ((id = auth.uid()));


--
-- Name: clauses Users can view clauses in their org; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Users can view clauses in their org" ON public.clauses FOR SELECT USING ((org_id IN ( SELECT profiles.org_id
   FROM public.profiles
  WHERE (profiles.id = auth.uid()))));


--
-- Name: notifications Users can view own notifications; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Users can view own notifications" ON public.notifications FOR SELECT TO authenticated USING ((user_id = auth.uid()));


--
-- Name: properties Users can view properties in their org; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Users can view properties in their org" ON public.properties FOR SELECT USING ((org_id IN ( SELECT profiles.org_id
   FROM public.profiles
  WHERE (profiles.id = auth.uid()))));


--
-- Name: reports Users can view reports in their org; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Users can view reports in their org" ON public.reports FOR SELECT USING ((org_id IN ( SELECT profiles.org_id
   FROM public.profiles
  WHERE (profiles.id = auth.uid()))));


--
-- Name: templates Users can view templates in their org; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Users can view templates in their org" ON public.templates FOR SELECT USING ((org_id IN ( SELECT profiles.org_id
   FROM public.profiles
  WHERE (profiles.id = auth.uid()))));


--
-- Name: organizations Users can view their org; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Users can view their org" ON public.organizations FOR SELECT USING ((id IN ( SELECT profiles.org_id
   FROM public.profiles
  WHERE (profiles.id = auth.uid()))));


--
-- Name: ai_processing_jobs Users can view their org's processing jobs; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Users can view their org's processing jobs" ON public.ai_processing_jobs FOR SELECT USING ((org_id IN ( SELECT profiles.org_id
   FROM public.profiles
  WHERE (profiles.id = auth.uid()))));


--
-- Name: user_roles Users can view their own roles; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Users can view their own roles" ON public.user_roles FOR SELECT USING ((user_id = auth.uid()));


--
-- Name: ai_processing_jobs; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.ai_processing_jobs ENABLE ROW LEVEL SECURITY;

--
-- Name: audits; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.audits ENABLE ROW LEVEL SECURITY;

--
-- Name: clauses; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.clauses ENABLE ROW LEVEL SECURITY;

--
-- Name: clients; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.clients ENABLE ROW LEVEL SECURITY;

--
-- Name: condition_summaries; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.condition_summaries ENABLE ROW LEVEL SECURITY;

--
-- Name: invitations; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.invitations ENABLE ROW LEVEL SECURITY;

--
-- Name: issues; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.issues ENABLE ROW LEVEL SECURITY;

--
-- Name: keys; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.keys ENABLE ROW LEVEL SECURITY;

--
-- Name: media; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.media ENABLE ROW LEVEL SECURITY;

--
-- Name: meter_readings; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.meter_readings ENABLE ROW LEVEL SECURITY;

--
-- Name: meters; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.meters ENABLE ROW LEVEL SECURITY;

--
-- Name: notifications; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;

--
-- Name: organizations; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.organizations ENABLE ROW LEVEL SECURITY;

--
-- Name: profiles; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

--
-- Name: properties; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.properties ENABLE ROW LEVEL SECURITY;

--
-- Name: report_checklists; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.report_checklists ENABLE ROW LEVEL SECURITY;

--
-- Name: report_items; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.report_items ENABLE ROW LEVEL SECURITY;

--
-- Name: report_sections; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.report_sections ENABLE ROW LEVEL SECURITY;

--
-- Name: reports; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.reports ENABLE ROW LEVEL SECURITY;

--
-- Name: rooms; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.rooms ENABLE ROW LEVEL SECURITY;

--
-- Name: shares; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.shares ENABLE ROW LEVEL SECURITY;

--
-- Name: signatures; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.signatures ENABLE ROW LEVEL SECURITY;

--
-- Name: templates; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.templates ENABLE ROW LEVEL SECURITY;

--
-- Name: user_roles; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;

--
-- PostgreSQL database dump complete
--


