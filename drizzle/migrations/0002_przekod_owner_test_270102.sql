-- One-off private owner test PK-LIVE-270102-C. Every written value is fixed here; only messageId and sentAt come from the caller.
-- Authentication is delegated to public.przekod_mtp_v1, so no secret or digest is repeated in this file.
CREATE FUNCTION public.przekod_owner_test_270102(p_auth text, p jsonb)
RETURNS jsonb
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path TO 'pg_catalog'
AS $function$
DECLARE
  c_deny constant jsonb := '{"ok":false}'::jsonb;
  c_utc constant text := '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}([.][0-9]{1,6})?(Z|[+]00:00)$';
  c_job constant uuid := '9ec6d6a9-0590-4891-8105-9e3e8c7f72e8';
  c_lead constant uuid := '4d2e00cf-8155-478b-b1e6-88f8582892bf';
  c_to constant text := 'a.mazziarz@gmail.com';
  c_from constant text := 'adam@fotz.pl';
  c_updated constant text := '2027-01-01 12:25:28.135544+00';
  c_day constant date := DATE '2027-01-02';
  v_now timestamptz := pg_catalog.clock_timestamp();
  v_op text;
  v_approved timestamptz;
  v_sent timestamptz;
BEGIN
  -- Authentication comes before any look at the payload or the data.
  IF public.przekod_mtp_v1(p_auth, '{"op":"probe"}'::jsonb) IS DISTINCT FROM '{"ok":true}'::jsonb THEN
    RETURN c_deny;
  END IF;

  IF p IS NULL OR pg_catalog.jsonb_typeof(p) IS DISTINCT FROM 'object'
    OR p->>'job' IS DISTINCT FROM c_job::text
    OR p->>'mode' IS DISTINCT FROM 'owner-test-270102'
    OR p->>'to' IS DISTINCT FROM c_to
    OR p->>'from' IS DISTINCT FROM c_from
    OR p->>'leadId' IS DISTINCT FROM c_lead::text
    OR p->>'pdfHash' IS DISTINCT FROM 'c9a22f6260980ca9bc59b33e725a19c7fa21af247b95046b1f8ec2badde0eab3'
  THEN RETURN c_deny; END IF;

  v_op := p->>'op';
  IF NOT COALESCE(v_op IN ('probe', 'check', 'record'), false) THEN RETURN c_deny; END IF;

  -- The fixed test card must hold this address, and no other card may.
  IF NOT EXISTS (
      SELECT 1 FROM public.leads AS l
      WHERE l.id = c_lead AND pg_catalog.lower(pg_catalog.btrim(l.email)) = c_to)
    OR EXISTS (
      SELECT 1 FROM public.leads AS l
      WHERE l.id <> c_lead
      AND (pg_catalog.lower(pg_catalog.btrim(l.email)) = c_to OR l.email_normalized = c_to))
  THEN RETURN c_deny; END IF;

  IF v_op = 'probe' THEN RETURN '{"ok":true}'::jsonb; END IF;

  IF NOT COALESCE(p->>'approvedAt' ~ c_utc, false) THEN RETURN c_deny; END IF;
  v_approved := (p->>'approvedAt')::timestamptz;
  IF (v_approved AT TIME ZONE 'Europe/Warsaw')::date <> c_day
    OR v_approved > v_now + interval '30 seconds'
  THEN RETURN c_deny; END IF;

  IF v_op = 'check' THEN
    IF (v_now AT TIME ZONE 'Europe/Warsaw')::date <> c_day
      OR v_approved < v_now - interval '3 minutes'
      OR EXISTS (SELECT 1 FROM przekod_fotz.receipts AS r WHERE r.job = c_job)
      OR NOT EXISTS (
        SELECT 1 FROM public.leads AS l
        WHERE l.id = c_lead
        AND l.status = 'lost'
        AND l.updated_at = c_updated::timestamptz
        AND pg_catalog.starts_with(l.next_step, '[TEST PK-PDF-2701-B]'))
    THEN RETURN c_deny; END IF;
    RETURN '{"ok":true}'::jsonb;
  END IF;

  -- record: 10 minutes from approval plus 30 seconds of clock tolerance.
  IF v_approved < v_now - interval '10 minutes 30 seconds'
    OR p->>'confirmed' IS DISTINCT FROM 'GMAIL_SENT'
    OR NOT COALESCE(p->>'messageId' ~ '^[a-f0-9]{10,24}$', false)
    OR NOT COALESCE(p->>'sentAt' ~ c_utc, false)
  THEN RETURN c_deny; END IF;
  v_sent := (p->>'sentAt')::timestamptz;
  IF v_sent < v_approved - interval '30 seconds' OR v_sent > v_now + interval '30 seconds' THEN
    RETURN c_deny;
  END IF;

  -- record_delivery locks the job, returns the existing receipt for the same message
  -- and fails on the receipt key for a different one.
  RETURN COALESCE(przekod_fotz.record_delivery(pg_catalog.jsonb_build_object(
    'job', c_job,
    'leadId', c_lead,
    'leadUpdated', c_updated,
    'from', c_from,
    'to', c_to,
    'confirmed', 'GMAIL_SENT',
    'note', '[TEST PK-LIVE-270102-C] Wysłano do właściciela przykładową ofertę PDF. 3 rolki produktowe, 3 000 zł netto. Poza sprzedażą.',
    'next', '[TEST PK-LIVE-270102-C] Sprawdź odbiór załącznika i pojedynczy wpis w historii. Bez kontaktu sprzedażowego.',
    'nextDate', '2027-01-04',
    'messageId', p->>'messageId',
    'sentAt', v_sent
  )), c_deny);
EXCEPTION WHEN OTHERS THEN
  -- No error text: it could carry contact data into responses or logs.
  RETURN c_deny;
END
$function$;

REVOKE ALL ON FUNCTION public.przekod_owner_test_270102(text, jsonb) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.przekod_owner_test_270102(text, jsonb) TO anon;

COMMENT ON FUNCTION public.przekod_owner_test_270102(text, jsonb) IS
  'One-off owner test PK-LIVE-270102-C for a single fixed card. Usable for check and record only on 2027-01-02; safe to drop afterwards.';
