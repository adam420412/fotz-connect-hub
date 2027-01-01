-- Owner path of Przekod: check a contact right before an approved sales e-mail and record only a confirmed Gmail delivery.
-- Authentication is delegated to przekod_mtp_v1, so no secret or hash lives here. Every refusal is the same {"ok":false}.
CREATE FUNCTION public.przekod_sales_v1(p_auth text, p jsonb)
RETURNS jsonb
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = pg_catalog
AS $function$
DECLARE
  c_deny constant jsonb := '{"ok":false}'::jsonb;
  c_utc constant text := '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}([.][0-9]{1,6})?(Z|[+]00:00)$';
  c_date constant text := '^[0-9]{4}-[0-9]{2}-[0-9]{2}$';
  c_uuid constant text := '^[0-9a-fA-F]{8}(-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12}$';
  c_from_chars constant text := 'ąćęłńóśźż';
  c_to_chars constant text := 'acelnoszz';
  -- Polish legal forms, ignored when comparing company names (after folding diacritics).
  c_legal constant text := '\m(prosta spolka akcyjna|spolka z ograniczona odpowiedzialnoscia|spolka akcyjna|spolka komandytowa|spolka jawna|spolka cywilna|sp[.]? *z *o[.]? *o[.]?|sp[.]? *k[.]?|sp[.]? *j[.]?|p[.]? ?s[.]? ?a[.]?|s[.]? ?a[.]?|s[.]? ?c[.]?)(?![[:alnum:]])';
  -- Mailbox providers: an address there does not identify a company. Subdomains count too.
  c_public constant text := '(^|[.])((gmail|googlemail|outlook|hotmail|live|yahoo|ymail|rocketmail|icloud|aol|gmx|zoho|zohomail|protonmail|proton|tutanota|tuta|yandex)[.](com|net|org|me|io|pl|de|fr|it|es|nl|eu|cz|ru|ch|at|co[.]uk|com[.]pl)|(msn|me|mac|mail|email|hey|inbox|fastmail)[.]com|(web|mail)[.]de|(mail|inbox)[.]ru|(seznam|email)[.]cz|pm[.]me|duck[.]com|(wp|o2|go2|onet|op|vp|interia|poczta|tlen|gazeta|buziaczek|autograf|spoko|prokonto|amorki|int|neostrada|vip|opoczta)[.](pl|eu|com[.]pl)|interiowy[.]pl|interia[.]com|poczta[.]fm|pacz[.]to|fotz[.]pl)$';
  -- Refusals and bans: apply to every card and to everything written about it.
  c_ban constant text := 'nie pisac|nie pisz|nie kontaktowac|nie kontaktuj|nie wracac|nie zyczy sobie|nie ?(jestem |jest |sa |jestesmy )?zainteresowan|nie chce|nie wysylac|nie wysylaj|odmow|rezygn|wstrzym|maili nie wysyla|zakaz kontakt|sprzeciw|wypisac|wypisz|wypisal|usunac z bazy|unsubscribe|not interested|do not contact|opt.?out|\mstop\M';
  -- Waiting states of LinkedIn cards: apply to the next step only, as in przekod_mtp_v1.
  c_wait constant text := 'czeka|nie ponawia|nie wysyla|nie powtarza|bez (powtor|wznow|ponaw|ponagl|rownoleg|kolejn|ponown|automatyczn|sekwencj|dalsz)|ponaglen|duplikat|odseparowac|zaproszeni|do weryfikacji|weryfikuje|decyduje|koniec wiadomosci|zakonczylo|wroc tylko';
  v_now timestamptz := pg_catalog.clock_timestamp();
  v_op text;
  v_job uuid;
  v_to text;
  v_domain text;
  v_domain_re text;
  v_firm text;
  v_new boolean;
  v_lead uuid;
  v_approved timestamptz;
  v_verified timestamptz;
  v_sent timestamptz;
  v_day date;
  v_consent date;
  v_matches integer;
  v_card record;
  v_receipt record;
  v_text text;
BEGIN
  -- Authentication comes before any look at the payload or the data.
  IF public.przekod_mtp_v1(p_auth, '{"op":"probe"}'::jsonb) IS DISTINCT FROM '{"ok":true}'::jsonb THEN
    RETURN c_deny;
  END IF;
  IF p IS NULL OR pg_catalog.jsonb_typeof(p) IS DISTINCT FROM 'object' THEN RETURN c_deny; END IF;

  v_op := p->>'op';
  IF v_op = 'probe' THEN RETURN '{"ok":true,"v":39}'::jsonb; END IF;

  IF NOT COALESCE(v_op IN ('check', 'record')
    AND (v_now AT TIME ZONE 'Europe/Warsaw')::date >= DATE '2027-01-02', false)
  THEN RETURN c_deny; END IF;

  -- Every contract field is required, and all but confirmedRequest are JSON strings.
  IF EXISTS (
    SELECT 1 FROM pg_catalog.unnest(ARRAY['mode','job','from','to','domain','firm','person','segment',
      'approvedAt','verifiedAt','consentDate','note','next','nextDate']) AS k(name)
    WHERE pg_catalog.jsonb_typeof(p->k.name) IS DISTINCT FROM 'string'
  ) THEN RETURN c_deny; END IF;

  v_to := p->>'to';
  v_domain := p->>'domain';
  IF NOT COALESCE(
    p->>'mode' = 'sales-approved-v1'
    AND p->>'job' ~ c_uuid
    AND p->>'from' = 'adam@fotz.pl'
    AND pg_catalog.length(v_to) <= 254
    AND v_to ~ '^[a-z0-9._%+''-]+@[a-z0-9-]+([.][a-z0-9-]+)+$'
    AND v_domain = pg_catalog.split_part(v_to, '@', 2)
    AND v_domain !~ c_public
    AND pg_catalog.length(pg_catalog.btrim(p->>'firm')) BETWEEN 1 AND 160
    AND pg_catalog.length(p->>'firm') <= 160
    AND p->>'firm' !~ '[[:cntrl:]]'
    AND pg_catalog.length(pg_catalog.btrim(p->>'person')) BETWEEN 1 AND 160
    AND pg_catalog.length(p->>'person') <= 160
    AND p->>'person' !~ '[[:cntrl:]]'
    AND p->>'segment' IN ('monthly', 'website')
    AND p->'confirmedRequest' = 'true'::jsonb
    AND p->>'approvedAt' ~ c_utc
    AND p->>'verifiedAt' ~ c_utc
    AND p->>'consentDate' ~ c_date
    AND pg_catalog.starts_with(p->>'note', 'Przekod · ')
    AND pg_catalog.length(p->>'note') <= 1200
    AND pg_catalog.length(pg_catalog.btrim(p->>'next')) >= 1
    AND pg_catalog.length(p->>'next') <= 480
    AND p->>'nextDate' ~ c_date
  , false) THEN RETURN c_deny; END IF;

  v_job := (p->>'job')::uuid;
  v_approved := (p->>'approvedAt')::timestamptz;
  v_verified := (p->>'verifiedAt')::timestamptz;
  v_consent := (p->>'consentDate')::date;
  v_day := (v_approved AT TIME ZONE 'Europe/Warsaw')::date;
  -- An impossible calendar date raises here and is refused below.
  PERFORM (p->>'nextDate')::date;
  -- Consent is counted from the approval day, so a later retry of the record gives the same answer.
  IF v_day < DATE '2027-01-02'
    OR v_approved > v_now + interval '30 seconds'
    OR v_verified > v_approved
    OR v_verified < v_approved - interval '36 hours'
    OR v_consent > v_day
    OR v_consent < v_day - 30
  THEN RETURN c_deny; END IF;

  v_firm := pg_catalog.regexp_replace(pg_catalog.regexp_replace(
    pg_catalog.translate(pg_catalog.lower(p->>'firm'), c_from_chars, c_to_chars), c_legal, '', 'g'), '[^[:alnum:]]', '', 'g');
  IF v_firm = '' THEN RETURN c_deny; END IF;
  v_domain_re := '(^|[^a-z0-9-])' || pg_catalog.replace(v_domain, '.', '[.]') || '($|[^a-z0-9.-])';

  IF v_op = 'check' THEN
    IF v_approved < v_now - interval '120 seconds'
      OR EXISTS (SELECT 1 FROM przekod_fotz.receipts AS r WHERE r.job = v_job)
    THEN RETURN c_deny; END IF;
  ELSE
    IF NOT COALESCE(
      p->>'confirmed' = 'GMAIL_SENT'
      AND p->>'messageId' ~ '^[a-f0-9]{10,24}$'
      AND p->>'sentAt' ~ c_utc
      AND (p->>'leadId' = 'new' OR p->>'leadId' ~ c_uuid)
      AND (p->>'leadUpdated' IS NULL OR p->>'leadUpdated' ~ c_utc)
    , false) THEN RETURN c_deny; END IF;
    v_sent := (p->>'sentAt')::timestamptz;
    -- Gmail may cut the time to whole seconds, hence the small tolerance before the approval.
    IF v_approved < v_now - interval '7 days'
      OR v_sent < v_approved - interval '30 seconds'
      OR v_sent > v_approved + interval '5 minutes'
      OR v_sent > v_now
    THEN RETURN c_deny; END IF;
    v_new := p->>'leadId' = 'new';
    IF NOT v_new THEN v_lead := (p->>'leadId')::uuid; END IF;

    -- Same lock as record_delivery, so a parallel retry sees the finished receipt.
    PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(v_job::text, 0));
    SELECT r.message_id, r.lead_id, l.email, l.email_normalized, h.content INTO v_receipt
    FROM przekod_fotz.receipts AS r
    LEFT JOIN public.leads AS l ON l.id = r.lead_id
    LEFT JOIN public.contact_history AS h ON h.id = r.history_id
    WHERE r.job = v_job;
    IF FOUND THEN
      IF v_receipt.message_id = p->>'messageId'
        AND (v_new OR v_receipt.lead_id = v_lead)
        AND COALESCE(pg_catalog.lower(pg_catalog.btrim(v_receipt.email)) = v_to
          OR v_receipt.email_normalized = v_to
          OR pg_catalog.strpos(v_receipt.content, E'\nDo: ' || v_to || E'\n') > 0, false)
      THEN RETURN COALESCE(przekod_fotz.record_delivery(p), c_deny); END IF;
      RETURN c_deny;
    END IF;
    IF EXISTS (SELECT 1 FROM przekod_fotz.receipts AS r WHERE r.message_id = p->>'messageId') THEN
      RETURN c_deny;
    END IF;
    IF v_new THEN
      -- No other writer may add the same company between this comparison and the insert.
      PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(v_to, 1));
      LOCK TABLE public.leads IN SHARE ROW EXCLUSIVE MODE;
    END IF;
  END IF;

  SELECT pg_catalog.count(*) INTO v_matches FROM public.leads AS l
  WHERE pg_catalog.lower(pg_catalog.btrim(l.email)) = v_to OR l.email_normalized = v_to;
  IF v_matches > 1 THEN RETURN c_deny; END IF;

  IF v_op = 'record' AND NOT v_new THEN
    -- The message is already sent: only the identity is checked, and record_delivery keeps a newer next step.
    IF v_matches <> 1 OR NOT EXISTS (
      SELECT 1 FROM public.leads AS l
      WHERE l.id = v_lead AND (pg_catalog.lower(pg_catalog.btrim(l.email)) = v_to OR l.email_normalized = v_to)
    ) THEN RETURN c_deny; END IF;
    RETURN COALESCE(przekod_fotz.record_delivery(p), c_deny);
  END IF;
  IF v_op = 'record' AND v_matches <> 0 THEN RETURN c_deny; END IF;

  -- Another card of the same company, by domain, website, address in notes or name.
  IF EXISTS (
    SELECT 1 FROM public.leads AS l
    WHERE NOT COALESCE(pg_catalog.lower(pg_catalog.btrim(l.email)) = v_to OR l.email_normalized = v_to, false)
    AND (
      pg_catalog.lower(pg_catalog.concat_ws(' ', l.email, l.email_normalized, l.external_url, l.metadata->>'website')) ~ v_domain_re
      OR (pg_catalog.split_part(pg_catalog.lower(pg_catalog.btrim(l.email)), '@', 2) LIKE '%.%'
        AND pg_catalog.right(v_domain, pg_catalog.length(pg_catalog.split_part(pg_catalog.lower(pg_catalog.btrim(l.email)), '@', 2)) + 1)
          = '.' || pg_catalog.split_part(pg_catalog.lower(pg_catalog.btrim(l.email)), '@', 2))
      OR pg_catalog.strpos(pg_catalog.lower(l.notes), v_to) > 0
      OR v_firm IN (
        pg_catalog.regexp_replace(pg_catalog.regexp_replace(pg_catalog.translate(pg_catalog.lower(COALESCE(l.company, '')),
          c_from_chars, c_to_chars), c_legal, '', 'g'), '[^[:alnum:]]', '', 'g'),
        pg_catalog.regexp_replace(pg_catalog.regexp_replace(pg_catalog.translate(pg_catalog.lower(l.name),
          c_from_chars, c_to_chars), c_legal, '', 'g'), '[^[:alnum:]]', '', 'g')))
  ) THEN RETURN c_deny; END IF;

  IF v_op = 'record' THEN RETURN COALESCE(przekod_fotz.record_delivery(p), c_deny); END IF;
  IF v_matches = 0 THEN RETURN '{"ok":true,"leadId":"new"}'::jsonb; END IF;

  SELECT l.id, l.status, l.updated_at, l.next_step, l.notes, l.metadata,
    pg_catalog.regexp_replace(pg_catalog.regexp_replace(pg_catalog.translate(
      pg_catalog.lower(COALESCE(NULLIF(pg_catalog.btrim(l.company), ''), l.name)),
      c_from_chars, c_to_chars), c_legal, '', 'g'), '[^[:alnum:]]', '', 'g') AS firm,
    pg_catalog.concat_ws(' ', l.source, l.source_channel, l.source_provider, l.external_url) AS origin
  INTO v_card FROM public.leads AS l
  WHERE pg_catalog.lower(pg_catalog.btrim(l.email)) = v_to OR l.email_normalized = v_to;

  IF NOT FOUND
    OR v_card.firm IS DISTINCT FROM v_firm
    OR v_card.updated_at > v_verified
    OR pg_catalog.lower(v_card.metadata->>'do_not_contact') = 'true'
    OR pg_catalog.lower(v_card.metadata->>'hold_parallel_outreach') = 'true'
    OR pg_catalog.lower(v_card.metadata->>'linkedin_invitation_status') = 'pending'
    OR pg_catalog.lower(v_card.metadata->>'sales_stage') IN ('closed', 'lost', 'won')
    OR pg_catalog.lower(v_card.status) IN ('lost', 'won', 'converted', 'closed')
    OR (EXISTS (SELECT 1 FROM public.deals AS d WHERE d.lead_id = v_card.id AND d.stage IN ('won', 'lost'))
      AND NOT EXISTS (SELECT 1 FROM public.deals AS d WHERE d.lead_id = v_card.id AND d.stage NOT IN ('won', 'lost')))
    OR EXISTS (SELECT 1 FROM public.deals AS d WHERE d.lead_id = v_card.id AND d.updated_at > v_verified)
    OR EXISTS (
      SELECT 1 FROM public.contact_history AS h
      WHERE (h.lead_id = v_card.id OR h.deal_id IN (SELECT d.id FROM public.deals AS d WHERE d.lead_id = v_card.id))
      AND (h.created_at > v_verified OR h.contact_date > v_verified))
    OR EXISTS (
      SELECT 1 FROM public.lead_touchpoints AS t
      WHERE t.lead_id = v_card.id AND (t.created_at > v_verified OR t.occurred_at > v_verified))
  THEN RETURN c_deny; END IF;

  v_text := pg_catalog.concat_ws(E'\n', v_card.next_step, v_card.notes, v_card.metadata::text,
    (SELECT pg_catalog.string_agg(pg_catalog.concat_ws(E'\n', h.subject, h.content), E'\n')
      FROM public.contact_history AS h
      WHERE h.lead_id = v_card.id OR h.deal_id IN (SELECT d.id FROM public.deals AS d WHERE d.lead_id = v_card.id)),
    (SELECT pg_catalog.string_agg(pg_catalog.concat_ws(E'\n', t.message, t.metadata::text), E'\n')
      FROM public.lead_touchpoints AS t WHERE t.lead_id = v_card.id),
    (SELECT pg_catalog.string_agg(pg_catalog.concat_ws(E'\n', d.next_step, d.notes), E'\n')
      FROM public.deals AS d WHERE d.lead_id = v_card.id));
  IF pg_catalog.regexp_replace(pg_catalog.translate(pg_catalog.lower(v_text), c_from_chars, c_to_chars), '\s+', ' ', 'g') ~ c_ban
    OR (v_card.origin ~* 'linkedin|kanbox' AND pg_catalog.regexp_replace(pg_catalog.translate(
      pg_catalog.lower(COALESCE(v_card.next_step, '')), c_from_chars, c_to_chars), '\s+', ' ', 'g') ~ c_wait)
  THEN RETURN c_deny; END IF;

  -- Microseconds are kept: record compares this value exactly before changing the next step.
  RETURN pg_catalog.jsonb_build_object('ok', true, 'leadId', v_card.id,
    'leadUpdated', pg_catalog.to_char(v_card.updated_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"'));
EXCEPTION WHEN OTHERS THEN
  -- No error text: it could carry contact data into responses or logs.
  RETURN c_deny;
END
$function$;

REVOKE ALL ON FUNCTION public.przekod_sales_v1(text, jsonb) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.przekod_sales_v1(text, jsonb) TO anon;
