/** 업무·예산과 평가 기록을 읽고 고치는 길. 늘 지금 저장된 값을 다시 읽어 고칩니다(화면에 남은 옛 값으로 덮지 않게). */
import { joined, removeItem, saveBoxNote, serverNow, snapshot } from '../lib/db.js';
import { TEXT_MAX, cleanWork, workFromNote, workItemId, workToNote, worksFromNotes, WORK_PREFIX } from '../lib/work.js';
import { EVAL_PREFIX, cleanEval, evalFromNote, evalToNote } from '../lib/evals.js';

const notes = () => joined(snapshot(), 'notes');
let last = 0;
/** 줄마다 찍는 고친 시각. 같은 순간에 두 번 고쳐도 뒤의 것이 늦습니다. */
function stamp() { last = Math.max(last + 1, serverNow()); return last; }

async function put(work) {
    const row = workToNote(work, serverNow());
    if (row.text.length > TEXT_MAX) return { ok: false, message: '이 업무에 적은 지출이 너무 많아요. 엑셀로 받아 둔 뒤 지난 지출을 지워 주세요.' };
    return saveBoxNote(row);
}
export async function addWork(patch) {
    const all = worksFromNotes(notes());
    const id = workItemId(WORK_PREFIX);
    const saved = await put(cleanWork({ order: all.length ? Math.max(...all.map((w) => w.order)) + 1 : 0, words: [patch.name], ...patch, id, at: stamp() }));
    return { ...saved, id };
}
async function edit(id, fn) {
    const row = notes().find((item) => item.id === id);
    const work = row ? workFromNote(row) : null;
    if (!work) return { ok: false, message: '그 업무를 찾지 못했어요.' };
    return put(fn(work) || work);
}
export const patchWork = (id, patch) => edit(id, (w) => ({ ...w, ...patch, at: stamp() }));
export const dropWork = (id) => removeItem('notes', id);

const putRow = (rows, row) => (rows.some((item) => item.id === row.id) ? rows.map((item) => (item.id === row.id ? { ...item, ...row } : item)) : [...rows, row]);
export async function putSpend(id, spend) {
    const row = { ...spend, id: spend.id || workItemId('s'), gone: false, at: stamp() };
    return { ...(await edit(id, (w) => ({ ...w, spends: putRow(w.spends, row) }))), row };
}
export const dropSpend = (id, spendId) => edit(id, (w) => ({ ...w, spends: w.spends.map((row) => (row.id === spendId ? { ...row, gone: true, at: stamp() } : row)) }));
/** 세부 예산을 통째로 맞춥니다: 이름이 같은 줄은 이어 쓰고(지출 연결 유지), 빠진 줄은 지웁니다. */
export const setLines = (id, rows) => edit(id, (w) => {
    const live = w.lines.filter((line) => !line.gone);
    const used = new Set();
    const next = rows.map((row) => {
        const old = live.find((line) => !used.has(line.id) && (line.id === row.id || line.name === row.name));
        if (old) used.add(old.id);
        return { id: old?.id || workItemId('l'), name: row.name, amount: row.amount, gone: false, at: stamp() };
    });
    return { ...w, lines: [...next, ...live.filter((line) => !used.has(line.id)).map((line) => ({ ...line, gone: true, at: stamp() })), ...w.lines.filter((line) => line.gone)] };
});
export const linkItem = (id, itemId, on) => edit(id, (w) => ({ ...w, links: { ...w.links, [itemId]: { on: on ? 1 : 0, at: stamp() } } }));

export async function putEval(one) {
    const row = cleanEval({ ...one, id: one.id || workItemId(EVAL_PREFIX) });
    return { ...(await saveBoxNote(evalToNote(row), { local: true })), id: row.id };
}
export async function setMark(id, sid, value) {
    const row = notes().find((item) => item.id === id);
    const one = row ? evalFromNote(row) : null;
    if (!one) return { ok: false, message: '그 평가를 찾지 못했어요.' };
    return putEval({ ...one, marks: { ...one.marks, [sid]: value } });
}
export const dropEval = (id) => removeItem('notes', id);
