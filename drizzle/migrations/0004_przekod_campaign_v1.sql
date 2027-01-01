-- Campaign path of Przekod: check the CRM right before an approved e-mail of one of three campaigns, then record only
-- a confirmed Gmail delivery together with its campaign touchpoint, in one transaction.
-- Authentication is delegated to przekod_mtp_v1, so no secret or hash lives here. Every refusal is the same {"ok":false}.
CREATE FUNCTION public.przekod_campaign_v1(p_auth text, p jsonb)
RETURNS jsonb
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = pg_catalog
AS $function$
DECLARE
  c_deny constant jsonb := '{"ok":false}'::jsonb;
  c_utc constant text := '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}([.][0-9]{1,6})?(Z|[+]00:00)$';
  -- Also accepts the PostgreSQL text form of leads.updated_at.
  c_stamp constant text := '^[0-9]{4}-[0-9]{2}-[0-9]{2}[T ][0-9]{2}:[0-9]{2}:[0-9]{2}([.][0-9]{1,6})?(Z|[+]00(:?00)?)$';
  c_date constant text := '^[0-9]{4}-[0-9]{2}-[0-9]{2}$';
  c_uuid constant text := '^[0-9a-fA-F]{8}(-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12}$';
  c_from_chars constant text := 'ąćęłńóśźż';
  c_to_chars constant text := 'acelnoszz';
  -- Polish legal forms, ignored when comparing company names (after folding diacritics).
  c_legal constant text := '\m(prosta spolka akcyjna|spolka z ograniczona odpowiedzialnoscia|spolka akcyjna|spolka komandytowa|spolka jawna|spolka cywilna|sp[.]? *z *o[.]? *o[.]?|sp[.]? *k[.]?|sp[.]? *j[.]?|p[.]? ?s[.]? ?a[.]?|s[.]? ?a[.]?|s[.]? ?c[.]?)(?![[:alnum:]])';
  -- Mailbox providers: an address there does not identify a company. Subdomains count too.
  c_public constant text := '(^|[.])((gmail|googlemail|outlook|hotmail|live|yahoo|ymail|rocketmail|icloud|aol|gmx|zoho|zohomail|protonmail|proton|tutanota|tuta|yandex)[.](com|net|org|me|io|pl|de|fr|it|es|nl|eu|cz|ru|ch|at|co[.]uk|com[.]pl)|(msn|me|mac|mail|email|hey|inbox|fastmail)[.]com|(web|mail)[.]de|(mail|inbox)[.]ru|(seznam|email)[.]cz|pm[.]me|duck[.]com|(wp|o2|go2|onet|op|vp|interia|poczta|tlen|gazeta|buziaczek|autograf|spoko|prokonto|amorki|int|neostrada|vip|opoczta)[.](pl|eu|com[.]pl)|interiowy[.]pl|interia[.]com|poczta[.]fm|pacz[.]to)$';
  -- The owner's own addresses are never recipients.
  c_own constant text := '@([a-z0-9-]+[.])*fotz(-studio)?[.]pl$|^a[.]?m[.]?a[.]?z[.]?z[.]?i[.]?a[.]?r[.]?z([+][^@]*)?@(gmail|googlemail)[.]com$';
  -- Refusals and bans: apply to every card and to everything written about it.
  c_ban constant text := 'nie pisac|nie pisz|nie kontaktowac|nie kontaktuj|nie wracac|nie zyczy sobie|nie ?(jestem |jest |sa |jestesmy )?zainteresowan|nie chc(e|emy|ial|iala|ieli)\M|nie wysylac|nie wysylaj|odmow|rezygn|wstrzym|maili nie wysyla|zakaz kontakt|sprzeciw|wypisac|wypisz|wypisal|usunac z bazy|unsubscribe|not interested|do not contact|opt.?out|\mstop\M';
  -- Wording that only looks like a ban or a waiting state.
  c_harmless constant text := '\mbez ponawiania po (tym|tej) (e-?)?(mailu|wiadomosci)\M|\mnie odmowa\M';
  -- Waiting states of LinkedIn cards: apply to the next step only, as in przekod_mtp_v1.
  c_wait constant text := 'czeka|nie ponawia|nie wysyla|nie powtarza|bez (powtor|wznow|ponaw|ponagl|rownoleg|kolejn|ponown|automatyczn|sekwencj|dalsz)|ponaglen|duplikat|odseparowac|zaproszeni|do weryfikacji|weryfikuje|decyduje|koniec wiadomosci|zakonczylo|wroc tylko';
  v_now timestamptz := pg_catalog.clock_timestamp();
  v_op text;
  v_job uuid;
  v_to text;
  v_domain text;
  v_domain_re text;
  v_firm text;
  v_channel text;
  v_code text;
  v_campaign uuid;
  v_campaign_status text;
  v_is_public boolean;
  v_result jsonb;
  v_new boolean;
  v_lead uuid;
  v_approved timestamptz;
  v_verified timestamptz;
  v_sent timestamptz;
  v_day date;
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
  IF v_op = 'probe' THEN RETURN '{"ok":true,"v":45}'::jsonb; END IF;

  IF NOT COALESCE(v_op IN ('check', 'record')
    AND (v_now AT TIME ZONE 'Europe/Warsaw')::date >= DATE '2027-01-02', false)
  THEN RETURN c_deny; END IF;

  -- Every contract field is required, and all but confirmedRequest are JSON strings.
  IF EXISTS (
    SELECT 1 FROM pg_catalog.unnest(ARRAY['mode','job','from','to','campaignCode','rowId','firm','person','channel',
      'leadId','approvedAt','verifiedAt','note','next','nextDate']) AS k(name)
    WHERE pg_catalog.jsonb_typeof(p->k.name) IS DISTINCT FROM 'string'
  ) THEN RETURN c_deny; END IF;

  v_to := pg_catalog.lower(p->>'to');
  v_domain := pg_catalog.split_part(v_to, '@', 2);
  v_is_public := v_domain ~ c_public;
  v_channel := p->>'channel';
  v_code := p->>'campaignCode';
  v_new := p->>'leadId' = 'new';
  IF NOT COALESCE(
    p->>'mode' = 'campaign-approved-v1'
    AND p->>'job' ~ c_uuid
    AND p->>'from' = 'adam@fotz.pl'
    AND pg_catalog.length(v_to) <= 254
    AND v_to ~ '^[a-z0-9_%+''-]+([.][a-z0-9_%+''-]+)*@([a-z0-9]([a-z0-9-]*[a-z0-9])?[.])+[a-z][a-z0-9-]*[a-z0-9]$'
    AND v_to !~ c_own
    AND CASE v_code
      WHEN 'FOTZ-2027-NADARZYN-0216' THEN p->>'rowId' ~ '^e[a-z0-9]{2,12}$'
      WHEN 'FOTZ-2027-PARTNERZY' THEN p->>'rowId' ~ '^a[a-z0-9]{2,12}$'
      WHEN 'FOTZ-2027-ROZWOJ' THEN p->>'rowId' ~ '^u[a-z0-9]{2,12}$'
      ELSE false END
    AND v_channel IN ('reply', 'invitation', 'meeting', 'phone', 'gmail')
    AND (v_new OR (p->>'leadId' ~ c_uuid AND pg_catalog.jsonb_typeof(p->'leadUpdated') = 'string'
      AND p->>'leadUpdated' ~ c_stamp))
    -- A free mailbox does not identify a company: only a reply to somebody who already has a card.
    AND (NOT v_is_public OR (NOT v_new AND v_channel = 'reply'))
    AND pg_catalog.length(pg_catalog.btrim(p->>'firm')) BETWEEN 1 AND 160
    AND pg_catalog.length(p->>'firm') <= 160
    AND p->>'firm' !~ '[[:cntrl:]]'
    AND pg_catalog.length(pg_catalog.btrim(p->>'person')) BETWEEN 1 AND 160
    AND pg_catalog.length(p->>'person') <= 160
    AND p->>'person' !~ '[[:cntrl:]]'
    AND p->'confirmedRequest' = 'true'::jsonb
    AND p->>'approvedAt' ~ c_utc
    AND p->>'verifiedAt' ~ c_utc
    AND pg_catalog.starts_with(p->>'note', 'Przekod · ')
    AND pg_catalog.length(p->>'note') <= 1200
    AND pg_catalog.length(pg_catalog.btrim(p->>'next')) >= 1
    AND pg_catalog.length(p->>'next') <= 480
    AND p->>'nextDate' ~ c_date
  , false) THEN RETURN c_deny; END IF;

  v_job := (p->>'job')::uuid;
  v_approved := (p->>'approvedAt')::timestamptz;
  v_verified := (p->>'verifiedAt')::timestamptz;
  IF NOT v_new THEN
    v_lead := (p->>'leadId')::uuid;
    PERFORM (p->>'leadUpdated')::timestamptz;
  END IF;
  v_day := (v_approved AT TIME ZONE 'Europe/Warsaw')::date;
  -- An impossible calendar date raises here and is refused below.
  PERFORM (p->>'nextDate')::date;
  IF v_day < DATE '2027-01-02'
    OR v_approved > v_now + interval '30 seconds'
    OR v_verified > v_approved
    OR v_verified < v_approved - interval '36 hours'
  THEN RETURN c_deny; END IF;

  v_firm := pg_catalog.regexp_replace(pg_catalog.regexp_replace(
    pg_catalog.translate(pg_catalog.lower(p->>'firm'), c_from_chars, c_to_chars), c_legal, '', 'g'), '[^[:alnum:]]', '', 'g');
  IF v_firm = '' THEN RETURN c_deny; END IF;
  v_domain_re := '(^|[^a-z0-9-])' || pg_catalog.replace(v_domain, '.', '[.]') || '($|[^a-z0-9.-])';

  SELECT g.id, g.status INTO v_campaign, v_campaign_status FROM public.growth_campaigns AS g WHERE g.code = v_code;
  IF NOT FOUND THEN RETURN c_deny; END IF;

  IF v_op = 'check' THEN
    IF v_campaign_status NOT IN ('planned', 'active')
      OR v_approved < v_now - interval '120 seconds'
      OR EXISTS (SELECT 1 FROM przekod_fotz.receipts AS r WHERE r.job = v_job)
    THEN RETURN c_deny; END IF;
  ELSE
    IF NOT COALESCE(
      p->>'confirmed' = 'GMAIL_SENT'
      AND p->>'messageId' ~ '^[a-f0-9]{10,24}$'
      AND p->>'sentAt' ~ c_utc
    , false) THEN RETURN c_deny; END IF;
    v_sent := (p->>'sentAt')::timestamptz;
    -- Gmail may cut the time to whole seconds, hence the small tolerance before the approval.
    IF v_approved < v_now - interval '7 days'
      OR v_sent < v_approved - interval '30 seconds'
      OR v_sent > v_approved + interval '5 minutes'
      OR v_sent > v_now
    THEN RETURN c_deny; END IF;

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
        -- A receipt written by another path, or for another campaign or row, is a conflict and not a repetition.
        AND EXISTS (
          SELECT 1 FROM public.lead_touchpoints AS t
          WHERE t.lead_id = v_receipt.lead_id AND t.provider = 'przekod' AND t.event_type = 'outreach.sent'
          AND t.external_event_id = p->>'messageId' AND t.campaign_id = v_campaign
          AND t.metadata->>'job' = v_job::text AND t.metadata->>'rowId' = p->>'rowId')
      THEN
        v_result := przekod_fotz.record_delivery(p);
        RETURN pg_catalog.jsonb_build_object('job', v_result->'job', 'message_id', v_result->'message_id',
          'lead_id', v_result->'lead_id', 'history_id', v_result->'history_id',
          'step_saved', v_result->'step_saved', 'campaign_id', v_campaign);
      END IF;
      RETURN c_deny;
    END IF;
    IF EXISTS (SELECT 1 FROM przekod_fotz.receipts AS r WHERE r.message_id = p->>'messageId')
      OR EXISTS (SELECT 1 FROM public.lead_touchpoints AS t
        WHERE t.provider = 'przekod' AND t.external_event_id = p->>'messageId')
    THEN
      RETURN c_deny;
    END IF;
    IF v_new THEN
      -- No other writer may add the same company between this comparison and the insert.
      PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(v_to, 1));
      LOCK TABLE public.leads IN SHARE ROW EXCLUSIVE MODE;
    END IF;
  END IF;

  IF v_op = 'record' AND NOT v_new THEN
    -- The message is already sent: only the identity is checked, and record_delivery keeps a newer next step.
    IF NOT EXISTS (
      SELECT 1 FROM public.leads AS l
      WHERE l.id = v_lead AND (pg_catalog.lower(pg_catalog.btrim(l.email)) = v_to OR l.email_normalized = v_to)
    ) THEN RETURN c_deny; END IF;
  ELSE
    SELECT pg_catalog.count(*) INTO v_matches FROM public.leads AS l
    WHERE pg_catalog.lower(pg_catalog.btrim(l.email)) = v_to OR l.email_normalized = v_to;
    IF v_matches <> (CASE WHEN v_new THEN 0 ELSE 1 END) THEN RETURN c_deny; END IF;

    -- Another card of the same company, by domain, website, address in notes or name.
    IF EXISTS (
      SELECT 1 FROM public.leads AS l
      WHERE NOT COALESCE(pg_catalog.lower(pg_catalog.btrim(l.email)) = v_to OR l.email_normalized = v_to, false)
      AND (
        (NOT v_is_public AND pg_catalog.lower(pg_catalog.concat_ws(' ', l.email, l.email_normalized, l.external_url, l.metadata->>'website')) ~ v_domain_re)
        OR (NOT v_is_public AND pg_catalog.split_part(pg_catalog.lower(pg_catalog.btrim(l.email)), '@', 2) LIKE '%.%'
          AND pg_catalog.right(v_domain, pg_catalog.length(pg_catalog.split_part(pg_catalog.lower(pg_catalog.btrim(l.email)), '@', 2)) + 1)
            = '.' || pg_catalog.split_part(pg_catalog.lower(pg_catalog.btrim(l.email)), '@', 2))
        OR pg_catalog.strpos(pg_catalog.lower(l.notes), v_to) > 0
        OR v_firm IN (
          pg_catalog.regexp_replace(pg_catalog.regexp_replace(pg_catalog.translate(pg_catalog.lower(COALESCE(l.company, '')),
            c_from_chars, c_to_chars), c_legal, '', 'g'), '[^[:alnum:]]', '', 'g'),
          pg_catalog.regexp_replace(pg_catalog.regexp_replace(pg_catalog.translate(pg_catalog.lower(l.name),
            c_from_chars, c_to_chars), c_legal, '', 'g'), '[^[:alnum:]]', '', 'g')))
    ) THEN RETURN c_deny; END IF;
  END IF;

  IF v_op = 'record' THEN
    v_result := przekod_fotz.record_delivery(p);
    IF v_result->>'history_id' IS NULL OR v_result->>'lead_id' IS NULL THEN
      RAISE EXCEPTION 'Missing receipt';
    END IF;
    -- A failure here also rolls back the receipt and the history entry.
    INSERT INTO public.lead_touchpoints(lead_id, campaign_id, event_type, channel, provider, external_event_id,
      message, metadata, occurred_at)
    VALUES ((v_result->>'lead_id')::uuid, v_campaign, 'outreach.sent', 'email', 'przekod', p->>'messageId',
      p->>'note', pg_catalog.jsonb_build_object('job', v_job, 'rowId', p->>'rowId', 'campaignCode', v_code,
        'history_id', v_result->'history_id'), v_sent);
    RETURN pg_catalog.jsonb_build_object('job', v_result->'job', 'message_id', v_result->'message_id',
      'lead_id', v_result->'lead_id', 'history_id', v_result->'history_id',
      'step_saved', v_result->'step_saved', 'campaign_id', v_campaign);
  END IF;
  IF v_new THEN RETURN '{"ok":true,"leadId":"new"}'::jsonb; END IF;

  SELECT l.id, l.status, l.updated_at, l.next_step, l.notes, l.metadata,
    pg_catalog.regexp_replace(pg_catalog.regexp_replace(pg_catalog.translate(
      pg_catalog.lower(COALESCE(l.company, '')), c_from_chars, c_to_chars), c_legal, '', 'g'), '[^[:alnum:]]', '', 'g') AS firm,
    pg_catalog.concat_ws(' ', l.source, l.source_channel, l.source_provider, l.external_url) AS origin
  INTO v_card FROM public.leads AS l
  WHERE pg_catalog.lower(pg_catalog.btrim(l.email)) = v_to OR l.email_normalized = v_to;

  IF v_card.id IS DISTINCT FROM v_lead
    OR v_card.updated_at IS DISTINCT FROM (p->>'leadUpdated')::timestamptz
    -- Cards often hold a longer description, such as the fair or the town, so containment is enough.
    -- A card without a company has nothing to contradict.
    OR NOT (v_card.firm = '' OR v_card.firm = v_firm
      OR (pg_catalog.length(v_firm) >= 4 AND pg_catalog.strpos(v_card.firm, v_firm) > 0)
      OR (pg_catalog.length(v_card.firm) >= 4 AND pg_catalog.strpos(v_firm, v_card.firm) > 0))
    OR v_card.updated_at > v_verified
    OR pg_catalog.lower(v_card.metadata->>'do_not_contact') = 'true'
    OR pg_catalog.lower(v_card.metadata->>'hold_parallel_outreach') = 'true'
    OR pg_catalog.lower(v_card.metadata->>'linkedin_invitation_status') = 'pending'
    OR pg_catalog.lower(v_card.metadata->>'sales_stage') IN ('closed', 'lost')
    OR pg_catalog.lower(v_card.status) IN ('lost', 'closed')
    -- Earlier won work is fine only when developing an existing client.
    OR (v_code <> 'FOTZ-2027-ROZWOJ' AND (
      pg_catalog.lower(v_card.metadata->>'sales_stage') = 'won'
      OR pg_catalog.lower(v_card.status) IN ('won', 'converted')))
    OR (EXISTS (SELECT 1 FROM public.deals AS d WHERE d.lead_id = v_card.id AND d.stage IN ('won', 'lost'))
      AND NOT EXISTS (SELECT 1 FROM public.deals AS d WHERE d.lead_id = v_card.id
        AND (d.stage NOT IN ('won', 'lost') OR (d.stage = 'won' AND v_code = 'FOTZ-2027-ROZWOJ'))))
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
  v_text := pg_catalog.regexp_replace(pg_catalog.regexp_replace(pg_catalog.translate(
    pg_catalog.lower(v_text), c_from_chars, c_to_chars), '\s+', ' ', 'g'), c_harmless, ' ', 'g');
  IF v_text ~ c_ban
    OR (v_card.origin ~* 'linkedin|kanbox' AND pg_catalog.regexp_replace(pg_catalog.regexp_replace(pg_catalog.translate(
      pg_catalog.lower(COALESCE(v_card.next_step, '')), c_from_chars, c_to_chars), '\s+', ' ', 'g'), c_harmless, ' ', 'g') ~ c_wait)
  THEN RETURN c_deny; END IF;

  -- Microseconds are kept: record compares this value exactly before changing the next step.
  RETURN pg_catalog.jsonb_build_object('ok', true, 'leadId', v_card.id,
    'leadUpdated', pg_catalog.to_char(v_card.updated_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"'));
EXCEPTION WHEN OTHERS THEN
  -- No error text: it could carry contact data into responses or logs.
  RETURN c_deny;
END
$function$;

REVOKE ALL ON FUNCTION public.przekod_campaign_v1(text, jsonb) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.przekod_campaign_v1(text, jsonb) TO anon;
