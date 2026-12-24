/**
 * 평가 기록: 단원평가 점수나 수행평가 단계를 한 번에 적고, 학생별로 모아 봅니다.
 * 성적은 민감한 자료라 이 기기에만 둡니다(local.notes, 아이디 eval-…, 태그 '평가'). 클라우드에는 올리지 않고, 백업 파일에는
 * 「이 기기 자료 넣기」를 골랐을 때만 들어갑니다. 화면 없이 돌아가는 순수 함수만 둡니다(scripts/check-evals.mjs).
 */
import { isValidYmd } from './date.js';

export const EVAL_TAG = '평가';
export const EVAL_PREFIX = 'eval-';
const MARK = '@@EVAL1';
export const EVAL_KINDS = [
    { id: 'score', label: '점수', levels: [] },
    { id: 'three', label: '3단계', levels: ['잘함', '보통', '노력'] },
    { id: 'four', label: '4단계', levels: ['매우잘함', '잘함', '보통', '노력'] },
];
export const levelsOf = (kind) => EVAL_KINDS.find((row) => row.id === kind)?.levels || [];

export function isEvalNote(row) {
    return String(row?.id || '').startsWith(EVAL_PREFIX) && (row?.tags || []).includes(EVAL_TAG);
}
const clip = (text, max) => Array.from(String(text ?? '').replace(/\s+/g, ' ').trim()).slice(0, max).join('');

export function cleanMark(kind, value, max = 100) {
    if (value === '' || value == null) return '';
    if (kind === 'score') {
        const n = Number(String(value).replace(/[^\d.]/g, ''));
        return Number.isFinite(n) && String(value).match(/\d/) ? Math.max(0, Math.min(max, Math.round(n * 10) / 10)) : '';
    }
    return levelsOf(kind).includes(value) ? value : '';
}
export function cleanEval(raw = {}) {
    const kind = EVAL_KINDS.some((row) => row.id === raw.kind) ? raw.kind : 'score';
    const max = Math.max(1, Math.min(1000, Math.round(Number(raw.max) || 100)));
    const marks = {};
    for (const [sid, value] of Object.entries(raw.marks || {})) {
        const v = cleanMark(kind, value, max);
        if (/^[A-Za-z0-9_-]{1,40}$/.test(sid) && v !== '') marks[sid] = v;
    }
    return { id: String(raw.id || ''), subject: clip(raw.subject, 12), title: clip(raw.title, 40) || '평가', date: isValidYmd(raw.date) ? raw.date : '', kind, max, marks };
}
export function evalFromNote(row) {
    if (!isEvalNote(row)) return null;
    const text = String(row.text || '');
    const cut = text.indexOf(MARK);
    if (cut < 0) return null;
    try { return cleanEval({ ...JSON.parse(text.slice(cut + MARK.length)), id: row.id }); } catch { return null; }
}
export function evalToNote(one) {
    const { id, ...body } = cleanEval(one);
    return { id, title: `평가 ${body.title}`.slice(0, 60), text: `평가 기록이에요. 학생 기록 › 평가에서 봐요.\n${MARK}${JSON.stringify(body)}`, date: body.date, tags: [EVAL_TAG], pinned: false, source: 'app' };
}
export function evalsFromNotes(notes) {
    return (notes || []).map(evalFromNote).filter(Boolean).sort((a, b) => String(b.date).localeCompare(String(a.date)) || String(b.id).localeCompare(String(a.id)));
}
/** 넣은 수, 평균(점수) 또는 단계별 수. students 를 넘기면 지금 반 학생만 셉니다. */
export function evalStats(one, students = null) {
    const ids = students ? new Set(students.map((row) => row.id)) : null;
    const values = Object.entries(one.marks).filter(([sid]) => !ids || ids.has(sid)).map(([, v]) => v);
    if (one.kind === 'score') {
        const avg = values.length ? Math.round((values.reduce((n, v) => n + v, 0) / values.length) * 10) / 10 : null;
        return { count: values.length, avg, text: avg == null ? '' : `평균 ${avg}점` };
    }
    const levels = levelsOf(one.kind).map((label) => [label, values.filter((v) => v === label).length]);
    return { count: values.length, avg: null, levels, text: values.length ? levels.filter(([, n]) => n).map(([label, n]) => `${label} ${n}`).join(' · ') : '' };
}
export const markText = (one, value) => (value === '' || value == null ? '' : one.kind === 'score' ? `${value}점` : value);
/** 한 학생의 평가를 최근 것부터. */
export function studentEvals(evals, sid) {
    return evals.filter((one) => one.marks[sid] !== undefined).map((one) => ({ one, value: one.marks[sid] }));
}
export function evalSheets(evals, students) {
    const cols = [...evals].reverse();
    const rows = [['번호', '이름', ...cols.map((one) => `${one.date ? `${Number(one.date.slice(5, 7))}/${Number(one.date.slice(8))} ` : ''}${one.subject ? `${one.subject} ` : ''}${one.title}`)]];
    for (const s of students) rows.push([s.no, s.name, ...cols.map((one) => one.marks[s.id] ?? '')]);
    rows.push(['', '평균·분포', ...cols.map((one) => evalStats(one, students).text)]);
    return [{ name: '평가', rows, widths: [6, 11, ...cols.map(() => 16)], freezeCols: 2 }];
}
