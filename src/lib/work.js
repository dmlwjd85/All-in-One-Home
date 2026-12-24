/**
 * 업무·예산: 선생님이 맡은 업무(체육·6학년·수학여행·졸업 등)마다 예산과 쓴 돈을 적고, 그 업무의 할 일·일정을 모아 봅니다.
 * 화면·저장 없이 돌아가는 순수 함수만 둡니다(scripts/check-work.mjs).
 *
 * 저장 자리: 업무 하나가 메모(notes) 한 장입니다(아이디 work-…, 태그 '업무'). 급식표와 같은 방식이라 규칙을 바꾸지 않아도
 * 로그인한 기기끼리 이어지고, 백업·복원·되돌리기도 그대로 됩니다. 두 기기에서 따로 적은 지출은 줄마다 합칩니다(mergeWork).
 * 고친 시각은 36진수 글자로 둡니다. 숫자 그대로 두면 전화번호로 보여 이 기기 전용으로 빠질 수 있습니다.
 */
import { addDaysYmd, isValidYmd } from './date.js';
import { schoolYearOf } from './studentLog.js';

export const WORK_TAG = '업무';
export const WORK_PREFIX = 'work-';
export const WORK_LEAD = '업무·예산 기록이에요. 업무·예산 화면에서 봐요.';
const MARK = '@@WORK1';
export const TEXT_MAX = 19500; /* 규칙은 메모 한 장 20000자까지 */
export const AMOUNT_MAX = 999999999;
export const WORK_COLORS = ['sky', 'green', 'peach', 'rose', 'lav', 'yellow', 'mint'];
/** 처음 고를 때 보이는 업무 이름. 색은 고른 차례대로 돌아갑니다. */
export const WORK_PRESETS = ['체육', '6학년', '수학여행', '졸업', '과학', '정보', '생활', '방과후', '도서', '현장체험학습', '학예회', '안전'];
/** 돈의 단계. 계획: 아직 품의 전 · 품의: 결재 올림(쓰기로 잡아 둔 돈) · 집행: 다 치른 돈 */
export const SPEND_STATES = [
    { id: 'plan', label: '계획' },
    { id: 'ask', label: '품의' },
    { id: 'done', label: '집행' },
];
const STATE_IDS = SPEND_STATES.map((row) => row.id);
export const stateLabel = (id) => SPEND_STATES.find((row) => row.id === id)?.label || '계획';

export function isWorkNote(row) {
    return String(row?.id || '').startsWith(WORK_PREFIX) && (row?.tags || []).includes(WORK_TAG);
}

const at36 = (ms) => Math.max(0, Math.round(Number(ms) || 0)).toString(36);
const from36 = (text) => { const n = parseInt(String(text || '0'), 36); return Number.isFinite(n) ? n : 0; };
const clip = (text, max) => Array.from(String(text ?? '').replace(/\s+/g, ' ').trim()).slice(0, max).join('');
export function cleanAmount(value) {
    const n = Math.round(Number(value) || 0);
    return Math.max(0, Math.min(AMOUNT_MAX, n));
}
export function workItemId(prefix, rand = Math.random, now = Date.now()) {
    return `${prefix}${now.toString(36)}${Math.floor(rand() * 46656).toString(36).padStart(3, '0')}`;
}

function cleanSpend(row) {
    const id = String(row?.id || '').slice(0, 20);
    if (!/^[a-z0-9]{2,20}$/.test(id)) return null;
    return {
        id,
        date: isValidYmd(row.date) ? row.date : '',
        title: clip(row.title, 60),
        amount: cleanAmount(row.amount),
        state: STATE_IDS.includes(row.state) ? row.state : 'plan',
        line: String(row.line || '').slice(0, 20),
        memo: clip(row.memo, 100),
        at: Math.max(0, Number(row.at) || 0),
        gone: Boolean(row.gone),
    };
}
function cleanLine(row) {
    const id = String(row?.id || '').slice(0, 20);
    if (!/^[a-z0-9]{2,20}$/.test(id)) return null;
    return { id, name: clip(row.name, 30), amount: cleanAmount(row.amount), at: Math.max(0, Number(row.at) || 0), gone: Boolean(row.gone) };
}

/** 업무 하나를 믿을 수 있는 모양으로. */
export function cleanWork(raw = {}) {
    const links = {};
    for (const [id, value] of Object.entries(raw.links || {})) {
        if (/^[A-Za-z0-9_-]{1,60}$/.test(id) && value && typeof value === 'object') links[id] = { on: value.on ? 1 : 0, at: Math.max(0, Number(value.at) || 0) };
    }
    return {
        id: String(raw.id || ''),
        name: clip(raw.name, 20) || '업무',
        color: WORK_COLORS.includes(raw.color) ? raw.color : 'sky',
        year: Number(raw.year) >= 2020 && Number(raw.year) <= 2099 ? Number(raw.year) : schoolYearOf(new Date().toISOString().slice(0, 10)),
        total: cleanAmount(raw.total),
        words: [...new Set((Array.isArray(raw.words) ? raw.words : []).map((w) => clip(w, 12)).filter(Boolean))].slice(0, 8),
        memo: clip(raw.memo, 200),
        order: Math.max(0, Math.min(999, Math.round(Number(raw.order) || 0))),
        at: Math.max(0, Number(raw.at) || 0),
        lines: (Array.isArray(raw.lines) ? raw.lines : []).map(cleanLine).filter(Boolean),
        spends: (Array.isArray(raw.spends) ? raw.spends : []).map(cleanSpend).filter(Boolean),
        links,
        localOnly: Boolean(raw.localOnly),
    };
}

/** 메모 한 장 → 업무. 모양이 깨졌으면 null(원래 글은 메모에 그대로 있습니다). */
export function workFromNote(row) {
    if (!isWorkNote(row)) return null;
    const text = String(row.text || '');
    const cut = text.indexOf(MARK);
    if (cut < 0) return null;
    try {
        const raw = JSON.parse(text.slice(cut + MARK.length));
        return cleanWork({
            id: row.id, name: raw.n || row.title, color: raw.c, year: raw.y, total: raw.b, words: raw.w, memo: raw.m, order: raw.o, at: from36(raw.a),
            lines: (raw.l || []).map((l) => ({ id: l[0], name: l[1], amount: l[2], at: from36(l[3]), gone: l[4] })),
            spends: (raw.s || []).map((s) => ({ id: s[0], date: s[1], title: s[2], amount: s[3], state: STATE_IDS[s[4]] || 'plan', line: s[5], memo: s[6], at: from36(s[7]), gone: s[8] })),
            links: Object.fromEntries((raw.k || []).map((k) => [k[0], { on: k[1], at: from36(k[2]) }])),
            localOnly: row.localOnly,
        });
    } catch {
        return null;
    }
}

const GONE_KEEP = 90 * 24 * 3600 * 1000;
/** 업무 → 메모 한 장. 지운 줄은 다른 기기에 알리려고 90일 남겨 둡니다. */
export function workToNote(work, now = Date.now()) {
    const w = cleanWork(work);
    const keep = (row) => !row.gone || now - row.at < GONE_KEEP;
    /* 늘 같은 차례로 적습니다. 차례가 기기마다 다르면 내용이 같아도 서로 다시 올리기를 되풀이합니다. */
    const byId = (a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
    const body = {
        n: w.name, c: w.color, y: w.year, b: w.total, w: w.words, m: w.memo, o: w.order, a: at36(w.at),
        l: w.lines.filter(keep).sort(byId).map((l) => [l.id, l.gone ? '' : l.name, l.gone ? 0 : l.amount, at36(l.at), l.gone ? 1 : 0]),
        s: w.spends.filter(keep).sort(byId).map((s) => (s.gone ? [s.id, '', '', 0, 0, '', '', at36(s.at), 1] : [s.id, s.date, s.title, s.amount, STATE_IDS.indexOf(s.state), s.line, s.memo, at36(s.at), 0])),
        k: Object.entries(w.links).sort((a, b) => (a[0] < b[0] ? -1 : 1)).map(([id, v]) => [id, v.on, at36(v.at)]),
    };
    return { id: w.id, title: `업무 ${w.name}`, text: `${WORK_LEAD}\n${MARK}${JSON.stringify(body)}`, date: `${w.year}-03-01`, tags: [WORK_TAG], pinned: false, source: 'app' };
}

function mergeRows(a = [], b = []) {
    const map = new Map(a.map((row) => [row.id, row]));
    for (const row of b) {
        const mine = map.get(row.id);
        if (!mine || row.at > mine.at || (row.at === mine.at && row.gone && !mine.gone)) map.set(row.id, row);
    }
    return [...map.values()];
}
/** 두 기기의 같은 업무 합치기: 이름·예산 같은 머리는 나중에 고친 쪽, 지출·세부 예산·연결은 줄마다 나중에 고친 쪽. */
export function mergeWork(a, b) {
    const head = b.at > a.at ? b : a;
    const links = { ...a.links };
    for (const [id, value] of Object.entries(b.links)) if (!links[id] || value.at > links[id].at) links[id] = value;
    return { ...head, id: a.id, lines: mergeRows(a.lines, b.lines), spends: mergeRows(a.spends, b.spends), links, localOnly: a.localOnly };
}
/** 메모 두 장(같은 업무)을 합친 메모. 한쪽을 못 읽으면 읽히는 쪽을 씁니다. */
export function mergeWorkNotes(mine, theirs) {
    const a = workFromNote(mine);
    const b = workFromNote(theirs);
    if (!a) return b ? { ...mine, ...theirs } : mine;
    if (!b) return mine;
    const { text, title, date } = workToNote(mergeWork(a, b));
    return { ...mine, text, title, date };
}

export function worksFromNotes(notes, { year = 0 } = {}) {
    return (notes || []).map(workFromNote).filter(Boolean).filter((w) => !year || w.year === year)
        .sort((a, b) => a.order - b.order || a.name.localeCompare(b.name, 'ko'));
}

export const liveSpends = (work) => (work?.spends || []).filter((row) => !row.gone);
export const liveLines = (work) => (work?.lines || []).filter((row) => !row.gone);

/** 돈 셈. total 은 세부 예산이 있으면 그 합, 없으면 적어 둔 예산. left 는 예산 − 집행 − 품의(계획은 빼지 않고 따로 셉니다). */
export function workMoney(work) {
    const lines = liveLines(work);
    const spends = liveSpends(work);
    const sum = (rows, state) => rows.filter((row) => row.state === state).reduce((n, row) => n + row.amount, 0);
    const total = lines.length ? lines.reduce((n, row) => n + row.amount, 0) : work.total;
    const done = sum(spends, 'done');
    const ask = sum(spends, 'ask');
    const plan = sum(spends, 'plan');
    return {
        total, done, ask, plan, left: total - done - ask, over: total > 0 && done + ask > total,
        rate: total ? Math.round((done / total) * 100) : 0,
        lines: lines.map((line) => {
            const mine = spends.filter((row) => row.line === line.id);
            const used = sum(mine, 'done');
            const held = sum(mine, 'ask');
            return { ...line, done: used, ask: held, left: line.amount - used - held };
        }),
    };
}
export function sumMoney(works) {
    const out = { total: 0, done: 0, ask: 0, plan: 0, left: 0 };
    for (const work of works) { const m = workMoney(work); for (const key of Object.keys(out)) out[key] += m[key]; }
    return { ...out, rate: out.total ? Math.round((out.done / out.total) * 100) : 0 };
}

export const won = (n) => `${Math.round(Number(n) || 0).toLocaleString('ko-KR')}원`;
/** 좁은 칸에 쓰는 짧은 돈: 1,040,000 → 104만, 12,500 → 1.3만, 8,000 → 8천 */
export function shortWon(n) {
    const v = Math.abs(Math.round(Number(n) || 0));
    const sign = n < 0 ? '-' : '';
    if (v >= 100000000) return `${sign}${Math.round(v / 10000000) / 10}억`;
    if (v >= 100000) return `${sign}${Math.round(v / 10000).toLocaleString('ko-KR')}만`;
    if (v >= 10000) return `${sign}${Math.round(v / 1000) / 10}만`;
    if (v >= 1000) return `${sign}${Math.round(v / 100) / 10}천`;
    return `${sign}${v}`;
}

const NUM = '\\d{1,3}(?:,\\d{3})+|\\d+(?:\\.\\d+)?';
/** '25만', '1만5천원', '250,000', '3.5만' → 원. 못 읽으면 0. */
export function readAmount(text) {
    const raw = String(text || '').replace(/\s+/g, '').replace(/원$/, '');
    if (!raw) return 0;
    if (/^[\d,]+$/.test(raw)) return cleanAmount(raw.replace(/,/g, ''));
    const m = raw.match(new RegExp(`^(?:(${NUM})억)?(?:(${NUM})만)?(?:(${NUM})천)?(?:(${NUM})백)?(\\d[\\d,]*)?$`));
    if (!m || !m.slice(1).some(Boolean)) return 0;
    const v = (i, unit) => (m[i] ? Number(m[i].replace(/,/g, '')) * unit : 0);
    return cleanAmount(v(1, 1e8) + v(2, 1e4) + v(3, 1e3) + v(4, 1e2) + v(5, 1));
}

/** 한 줄 지출 읽기: '축구공 10개 25만원 품의' → 이름·금액·단계. 금액은 줄에서 가장 뒤에 있는 돈으로 봅니다(개수는 빼고). */
export function readSpendLine(text) {
    let rest = String(text || '').replace(/\s+/g, ' ').trim();
    let state = '';
    const tail = rest.match(/(?:^|\s)(계획|품의|집행|결제|지출)(?:\s*(?:완료|올림|중|함|했음))?$/);
    if (tail) {
        state = tail[1] === '계획' ? 'plan' : tail[1] === '품의' ? 'ask' : 'done';
        rest = rest.slice(0, tail.index).trim();
    }
    const money = [...rest.matchAll(/(?:^|\s)((?:[\d.,]+억)?(?:[\d.,]+만)?(?:[\d.,]+천)?(?:[\d.,]+백)?[\d,]*)\s*(원)?(?=\s|$)/g)]
        .filter((m) => m[1] && (m[2] || /[억만천백]/.test(m[1]) || Number(m[1].replace(/,/g, '')) >= 100) && readAmount(m[1]) > 0);
    const hit = money[money.length - 1];
    if (!hit) return { title: rest, amount: 0, state };
    return { title: `${rest.slice(0, hit.index)} ${rest.slice(hit.index + hit[0].length)}`.replace(/\s+/g, ' ').trim(), amount: readAmount(hit[1]), state };
}

/** 세부 예산 여러 줄(엑셀에서 붙인 것 포함) → [{ name, amount }]. 금액을 못 읽은 줄은 돈 0으로 둡니다. */
export function readBudgetLines(text) {
    return String(text || '').split('\n').map((line) => {
        const cells = line.split('\t').map((c) => c.trim()).filter(Boolean);
        if (cells.length >= 2) {
            const amounts = cells.map(readAmount);
            const at = amounts.map((n, i) => (n >= 100 ? i : -1)).filter((i) => i > 0).pop();
            if (at) return { name: clip(cells[0], 30), amount: amounts[at] };
        }
        const one = readSpendLine(line);
        return { name: clip(one.title.replace(/[:：=]\s*$/, ''), 30), amount: one.amount };
    }).filter((row) => row.name || row.amount).slice(0, 20);
}

/** 이 업무의 할 일·일정인지: 직접 연결·빼기가 먼저, 아니면 찾는 낱말이 제목에 있는지. */
export function belongsTo(work, row) {
    const link = work.links[String(row?.id || '')];
    if (link) return Boolean(link.on);
    const title = String(row?.title || '').replace(/\s+/g, '');
    return work.words.some((word) => title.includes(word.replace(/\s+/g, '')));
}

/** 학년도(회계연도)의 열두 달: 3월 ~ 다음 해 2월. */
export function yearMonths(year) {
    return Array.from({ length: 12 }, (_, i) => { const m = ((i + 2) % 12) + 1; return `${m <= 2 ? year + 1 : year}-${String(m).padStart(2, '0')}`; });
}
export const yearSpan = (year) => ({ from: `${year}-03-01`, to: addDaysYmd(`${year + 1}-03-01`, -1) });

/** 한 업무의 할 일과 일정. 할 일은 못 끝낸 것만(마감 빠른 차례), 일정은 이 학년도 것만. */
export function workItems(work, { todos = [], events = [], today = '' } = {}) {
    const span = yearSpan(work.year);
    const open = todos.filter((row) => !row.done && belongsTo(work, row)).sort((a, b) => String(a.due || '9999').localeCompare(String(b.due || '9999')));
    const mine = events.filter((row) => row.date >= span.from && row.date <= span.to && belongsTo(work, row)).sort((a, b) => a.date.localeCompare(b.date) || String(a.time || '').localeCompare(String(b.time || '')));
    return { todos: open, events: mine, nextEvent: mine.find((row) => (row.end || row.date) >= today) || null };
}

/** 1년 흐름: 달마다 행사와 지출. works 를 여럿 넘기면 함께 봅니다. */
export function yearFlow(works, { events = [], todos = [], year }) {
    const months = yearMonths(year);
    const out = months.map((ym) => ({ ym, items: [], done: 0, ask: 0, plan: 0 }));
    const byYm = new Map(out.map((row) => [row.ym, row]));
    for (const work of works) {
        for (const row of events) if (belongsTo(work, row)) byYm.get(String(row.date).slice(0, 7))?.items.push({ kind: 'event', id: row.id, date: row.date, title: row.title, work });
        for (const row of todos) if (row.due && belongsTo(work, row)) byYm.get(row.due.slice(0, 7))?.items.push({ kind: 'todo', id: row.id, date: row.due, title: row.title, done: Boolean(row.done), work });
        for (const row of liveSpends(work)) {
            const cell = byYm.get(String(row.date).slice(0, 7));
            if (!cell) continue;
            cell[row.state] += row.amount;
            cell.items.push({ kind: 'spend', id: row.id, date: row.date, title: row.title, amount: row.amount, state: row.state, work });
        }
    }
    for (const cell of out) cell.items.sort((a, b) => a.date.localeCompare(b.date));
    return out;
}

/** 엑셀 시트: 업무 요약과 지출 장부. */
export function workSheets(works, dayLabel = (v) => v) {
    const sum = [['업무', '예산', '집행', '품의 중', '남음', '집행률(%)', '계획(품의 전)']];
    const book = [['업무', '날짜', '내용', '세부 예산', '단계', '금액', '메모']];
    for (const work of works) {
        const m = workMoney(work);
        sum.push([work.name, m.total, m.done, m.ask, m.left, m.rate, m.plan]);
        for (const line of m.lines) sum.push([`  └ ${line.name}`, line.amount, line.done, line.ask, line.left, line.amount ? Math.round((line.done / line.amount) * 100) : 0, '']);
        for (const row of liveSpends(work).sort((a, b) => a.date.localeCompare(b.date))) book.push([work.name, dayLabel(row.date), row.title, m.lines.find((l) => l.id === row.line)?.name || '', stateLabel(row.state), row.amount, row.memo]);
    }
    const all = sumMoney(works);
    sum.push(['합계', all.total, all.done, all.ask, all.left, all.rate, all.plan]);
    return [
        { name: '업무별 예산', rows: sum, widths: [20, 13, 13, 13, 13, 10, 13] },
        { name: '지출 장부', rows: book, widths: [12, 11, 28, 16, 8, 13, 24] },
    ];
}
