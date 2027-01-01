-- Private Przekod gateway: pre-send contact check and confirmed MTP delivery receipt.
-- The caller must present a secret whose SHA-256 is pinned below; the secret is not stored here.
CREATE FUNCTION public.przekod_mtp_v1(p_auth text, p jsonb)
RETURNS jsonb
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path TO 'pg_catalog'
AS $function$
DECLARE
  c_deny constant jsonb := '{"ok":false}'::jsonb;
  c_ts constant text := '^[0-9]{4}-[0-9]{2}-[0-9]{2}[T ][0-9]{2}:[0-9]{2}(:[0-9]{2}([.][0-9]{1,6})?)?(Z|[+-][0-9]{2}(:?[0-9]{2})?)$';
  c_uuid constant text := '^[0-9a-fA-F]{8}(-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12}$';
  -- Polish legal forms, ignored when comparing company names.
  c_legal constant text := '\m(sp[.]? *z *o[.]? *o[.]?|sp[.]? *k[.]?|sp[.]? *j[.]?|s[.]? ?a[.]?|spółka z ograniczoną odpowiedzialnością|spółka akcyjna|spółka komandytowa)(?![[:alnum:]])';
  v_now timestamptz := pg_catalog.clock_timestamp();
  v_op text;
  v_job uuid;
  v_to text;
  v_firm text;
  v_new boolean;
  v_lead uuid;
  v_approved timestamptz;
  v_updated timestamptz;
  v_verified timestamptz;
  v_sent timestamptz;
  v_card record;
  v_receipt record;
  v_step text;
BEGIN
  -- Authentication comes before any look at the payload or the data.
  IF p_auth IS NULL OR p_auth !~ '^[0-9a-f]{64}$'
    OR pg_catalog.encode(extensions.digest(p_auth, 'sha256'), 'hex')
      IS DISTINCT FROM '007a132d8b7a4ce3976207da2d86f37a2db033bc2476132f136853a2ee43ad4e' THEN
    RETURN c_deny;
  END IF;
  IF p IS NULL OR pg_catalog.jsonb_typeof(p) <> 'object' THEN RETURN c_deny; END IF;

  v_op := p->>'op';
  IF v_op = 'probe' THEN RETURN '{"ok":true}'::jsonb; END IF;

  IF NOT COALESCE(
    v_op IN ('check', 'record')
    AND p->>'mode' = 'mtp-approved-v1'
    AND (v_now AT TIME ZONE 'Europe/Warsaw')::date > DATE '2027-01-01'
    AND p->>'job' ~ c_uuid
    AND p->>'approvedAt' ~ c_ts
    AND p->>'tradeId' ~ '^[ejnfx][0-9]{1,2}$'
    AND p->>'from' = 'adam@fotz.pl'
    AND pg_catalog.length(p->>'to') <= 254
    AND pg_catalog.btrim(p->>'to') ~ '^[A-Za-z0-9._%+''-]+@[A-Za-z0-9-]+([.][A-Za-z0-9-]+)+$'
    AND pg_catalog.length(pg_catalog.btrim(p->>'firm')) BETWEEN 1 AND 160
    AND pg_catalog.starts_with(p->>'note', 'MTP · ')
    AND pg_catalog.length(p->>'note') <= 1200
    AND p->>'pdfHash' ~ '^[0-9a-f]{64}$'
    AND (p->>'leadId' = 'new' OR p->>'leadId' ~ c_uuid)
  , false) THEN RETURN c_deny; END IF;

  v_approved := (p->>'approvedAt')::timestamptz;
  IF v_approved < v_now - interval '10 minutes' OR v_approved > v_now + interval '30 seconds' THEN
    RETURN c_deny;
  END IF;

  v_job := (p->>'job')::uuid;
  v_to := pg_catalog.lower(pg_catalog.btrim(p->>'to'));
  v_new := p->>'leadId' = 'new';
  IF NOT v_new THEN
    v_lead := (p->>'leadId')::uuid;
    IF NOT COALESCE(p->>'leadUpdated' ~ c_ts, false) THEN RETURN c_deny; END IF;
    v_updated := (p->>'leadUpdated')::timestamptz;
  END IF;

  IF v_op = 'record' THEN
    IF NOT COALESCE(
      p->>'confirmed' = 'GMAIL_SENT'
      AND p->>'messageId' ~ '^[a-f0-9]{10,24}$'
      AND p->>'sentAt' ~ c_ts
    , false) THEN RETURN c_deny; END IF;
    v_sent := (p->>'sentAt')::timestamptz;
    IF v_sent < v_approved - interval '30 seconds' OR v_sent > v_now + interval '30 seconds' THEN
      RETURN c_deny;
    END IF;
    -- Same lock as record_delivery, so a parallel retry sees the finished receipt.
    PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(v_job::text, 0));
  END IF;

  SELECT r.message_id, r.lead_id INTO v_receipt FROM przekod_fotz.receipts AS r WHERE r.job = v_job;
  IF FOUND THEN
    IF v_op = 'record' AND v_receipt.message_id = p->>'messageId'
      AND (v_new OR v_receipt.lead_id = v_lead) THEN
      RETURN przekod_fotz.record_delivery(p);
    END IF;
    RETURN c_deny;
  END IF;

  IF v_new THEN
    IF v_op = 'record' THEN
      PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(v_to, 1));
    END IF;
    v_firm := pg_catalog.regexp_replace(
      pg_catalog.regexp_replace(pg_catalog.lower(p->>'firm'), c_legal, '', 'g'), '[^[:alnum:]]', '', 'g');
    IF v_firm = '' OR EXISTS (
      SELECT 1 FROM public.leads AS l
      WHERE pg_catalog.lower(pg_catalog.btrim(l.email)) = v_to
        OR l.email_normalized = v_to
        OR v_firm IN (
          pg_catalog.regexp_replace(pg_catalog.regexp_replace(
            pg_catalog.lower(COALESCE(l.company, '')), c_legal, '', 'g'), '[^[:alnum:]]', '', 'g'),
          pg_catalog.regexp_replace(pg_catalog.regexp_replace(
            pg_catalog.lower(l.name), c_legal, '', 'g'), '[^[:alnum:]]', '', 'g'))
    ) THEN RETURN c_deny; END IF;
  ELSE
    SELECT l.email, l.status, l.updated_at, l.next_step,
      pg_catalog.concat_ws(' ', l.source, l.source_channel, l.source_provider, l.external_url) AS origin
    INTO v_card FROM public.leads AS l WHERE l.id = v_lead;
    IF NOT FOUND
      OR pg_catalog.lower(pg_catalog.btrim(v_card.email)) IS DISTINCT FROM v_to
      OR EXISTS (
        SELECT 1 FROM public.leads AS l WHERE l.id <> v_lead
        AND (pg_catalog.lower(pg_catalog.btrim(l.email)) = v_to OR l.email_normalized = v_to)
      ) THEN RETURN c_deny; END IF;
  END IF;

  -- The message is already sent: record_delivery keeps the history and flags a card changed meanwhile.
  IF v_op = 'record' THEN RETURN przekod_fotz.record_delivery(p); END IF;

  IF NOT v_new THEN
    IF NOT COALESCE(p->>'verifiedAt' ~ c_ts, false) THEN RETURN c_deny; END IF;
    v_verified := (p->>'verifiedAt')::timestamptz;
    IF v_verified > v_now + interval '30 seconds'
      OR v_card.updated_at IS DISTINCT FROM v_updated
      OR v_card.status IN ('lost', 'won', 'converted', 'closed')
      OR (EXISTS (SELECT 1 FROM public.deals AS d WHERE d.lead_id = v_lead AND d.stage IN ('won', 'lost'))
        AND NOT EXISTS (SELECT 1 FROM public.deals AS d WHERE d.lead_id = v_lead AND d.stage NOT IN ('won', 'lost')))
      OR EXISTS (
        SELECT 1 FROM public.contact_history AS h
        WHERE (h.lead_id = v_lead OR h.deal_id IN (SELECT d.id FROM public.deals AS d WHERE d.lead_id = v_lead))
        AND (h.created_at > v_verified OR h.contact_date > v_verified))
      OR EXISTS (
        SELECT 1 FROM public.lead_touchpoints AS t
        WHERE t.lead_id = v_lead AND (t.created_at > v_verified OR t.occurred_at > v_verified))
    THEN RETURN c_deny; END IF;

    v_step := pg_catalog.translate(pg_catalog.lower(COALESCE(v_card.next_step, '')), 'ąćęłńóśźż', 'acelnoszz');
    -- An explicit ban applies to every source; LinkedIn cards also stop on waiting and open invitations.
    IF v_step ~ 'nie pisac|nie pisz|nie kontaktowac|nie wracac|nie zyczy sobie|nie (jestem |jest )?zainteresowan|odmowa|rezygn|wstrzym|maili nie wysyla|\mstop\M'
      OR (v_card.origin ~* 'linkedin|kanbox' AND v_step ~
        'czeka|nie ponawia|nie wysyla|nie powtarza|bez (powtor|wznow|ponaw|ponagl|rownoleg|kolejn|ponown|automatyczn|sekwencj|dalsz)|ponaglen|duplikat|odseparowac|zaproszeni|do weryfikacji|weryfikuje|decyduje|koniec wiadomosci|zakonczylo|wroc tylko')
    THEN RETURN c_deny; END IF;
  END IF;

  RETURN '{"ok":true}'::jsonb;
EXCEPTION WHEN OTHERS THEN
  -- No error text: it could carry contact data into responses or logs.
  RETURN c_deny;
END
$function$;

REVOKE ALL ON FUNCTION public.przekod_mtp_v1(text, jsonb) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.przekod_mtp_v1(text, jsonb) TO anon;

COMMENT ON FUNCTION public.przekod_mtp_v1(text, jsonb) IS
  'Private Przekod gateway for approved MTP offers: probe, check before sending, record a confirmed Gmail delivery. Authenticates inside the function.';
