// CSV comparison stays in memory. Only return display fields, not profile URLs or message bodies.
export interface LinkedinBase {
    name: string;
    company: string | null;
    profile: string | null;
    stage: string;
}
interface ComparisonRow {
    name: string;
    company: string;
    date: string;
    dir: string;
    stamp: number;
    match: string;
    count: number;
}
export const norm = (x: unknown): string => String(x || '').trim().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[Łł]/g, 'l').toLowerCase().replace(/\s+/g, ' ');
export function profileKey(x: unknown): string {
    const s = String(x || '').trim();
    if (!/^(?:https?:\/\/)?(?:[a-z]{2,3}\.)?linkedin\.com\/in\/[^,; \s/?#]+\/?(?:[?#][^\s,;]*)?$/i.test(s))
        return '';
    try {
        const p = decodeURIComponent(s.split(/\/in\//i)[1].split(/[?#/]/)[0]).normalize('NFC');
        return /^[\p{L}\p{N}._-]+$/u.test(p) ? p.toLowerCase() : '';
    }
    catch {
        return '';
    }
}
function parse(text: string, sep: string): string[][] {
    const rows: string[][] = [];
    let row: string[] = [], s = '', quoted = false;
    function next() { row.push(s); s = ''; }
    for (let i = 0; i < text.length; i++) {
        const c = text[i];
        if (c === '"' && quoted && text[i + 1] === '"') {
            s += '"';
            i++;
        }
        else if (c === '"' && (quoted || s === ''))
            quoted = !quoted;
        else if (!quoted && c === sep)
            next();
        else if (!quoted && (c === '\n' || c === '\r')) {
            next();
            if (row.some(v => v.trim()))
                rows.push(row);
            row = [];
            if (c === '\r' && text[i + 1] === '\n')
                i++;
        }
        else
            s += c;
    }
    if (quoted)
        throw Error('Niedomknięty cudzysłów w pliku. Sprawdź eksport.');
    next();
    if (row.some(v => v.trim()))
        rows.push(row);
    return rows;
}
export function compare(csv: string, owner: string, base: readonly LinkedinBase[]) {
    if (csv.length > 30000000)
        throw Error('Plik przekracza 30 MB.');
    const text = csv.replace(/^\uFEFF/, '');
    const header = text.split(/\r\n?|\n/, 40).find(l => /first name.*last name.*url.*connected on|sender profile url.*recipient profile url/i.test(l));
    if (!header)
        throw Error('Nie rozpoznano pliku. Wybierz Connections.csv lub messages.csv w języku angielskim.');
    const sep = [',', ';', '\t'].sort((a, b) => header.split(b).length - header.split(a).length)[0];
    const rows = parse(text.slice(text.indexOf(header)), sep), h = (rows.shift() || []).map(norm);
    const message = h.includes('sender profile url'), me = profileKey(owner);
    const required = message ? ['sender profile url', 'date', 'conversation id', 'from', 'to'] : ['first name', 'last name', 'url', 'connected on'];
    if (!required.every(k => h.includes(k)) || message && !h.some(k => k === 'recipient profile url' || k === 'recipient profile urls'))
        throw Error('Brakuje wymaganych kolumn eksportu.');
    if (message && !me)
        throw Error('Podaj własny adres profilu LinkedIn, aby ustalić kierunek wiadomości.');
    const byURL = new Map<string, LinkedinBase[]>();
    const names = new Set<string>();
    const people = new Map<string, ComparisonRow>();
    const events = new Set<string>();
    const day = new Intl.DateTimeFormat("pl-PL", { timeZone: "Europe/Warsaw" });
    for (const x of base) {
        const p = profileKey(x.profile);
        if (p)
            byURL.set(p, [...(byURL.get(p) || []), x]);
        names.add(norm(x.name));
    }
    let skipped = 0, dupes = 0;
    for (const row of rows) {
        if (row.length !== h.length) {
            skipped++;
            continue;
        }
        const col = (k: string) => (row[h.indexOf(k)] || '').trim();
        let key = '', name = '', date = '', dir = '', stamp = 0;
        if (message) {
            const a = profileKey(col('sender profile url')), b = profileKey(col('recipient profile url') || col('recipient profile urls'));
            stamp = Date.parse(col('date').replace(/^(\d{4}-\d{2}-\d{2}) (\d{2}:\d{2}:\d{2}(?:\.\d+)?) UTC$/i, '$1T$2Z'));
            if (!a || !b || a === b || !(a === me || b === me) || !col('conversation id') || !Number.isFinite(stamp)) {
                skipped++;
                continue;
            }
            const identity = JSON.stringify([col('conversation id'), a, b, stamp, col('subject'), col('content')]);
            if (events.has(identity)) {
                dupes++;
                continue;
            }
            events.add(identity);
            key = a === me ? b : a;
            name = a === me ? col('to') : col('from');
            dir = a === me ? 'FOTZ' : 'Rozmówca';
            date = day.format(stamp);
        }
        else {
            key = profileKey(col('url'));
            name = (col('first name') + ' ' + col('last name')).trim();
            date = col('connected on');
            if (!key || !name || key === me) {
                skipped++;
                continue;
            }
        }
        const existing = people.get(key);
        if (existing) {
            if (norm(existing.name) !== norm(name))
                existing.match = 'Różne nazwy przy jednym URL';
            if (!message) {
                dupes++;
                continue;
            }
            existing.count++;
            if (stamp > existing.stamp)
                Object.assign(existing, { date, dir, stamp });
            else if (stamp === existing.stamp && dir !== existing.dir)
                existing.dir = 'Sprawdź kolejność';
            continue;
        }
        const found = byURL.get(key) || [];
        let match = 'Brak dopasowania';
        if (found.length > 1)
            match = 'Kilka kart z tym URL';
        else if (found.length === 1) {
            match = norm(name) === norm(found[0].name) ? 'W CRM · ' + found[0].stage : 'URL w CRM, nazwa inna';
        }
        else if (names.has(norm(name)))
            match = 'Ta sama nazwa · sprawdź';
        people.set(key, { name: name || 'Profil bez nazwy', company: (found.length === 1 && found[0].company) || col('company'), date, dir, stamp, match, count: 1 });
    }
    const output = [...people.values()].sort((a, b) => b.stamp - a.stamp);
    return { message, output, skipped, dupes, matched: output.filter(x => x.match.startsWith('W CRM ·')).length };
}
