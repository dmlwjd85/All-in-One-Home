/** 업무·예산과 평가 기록: 돈 셈, 한 줄 읽기, 두 기기 합치기, 저장·되돌리기, 1년 흐름, 엑셀. */
import { readFileSync } from 'node:fs';
import {
    belongsTo, cleanWork, isWorkNote, mergeWork, mergeWorkNotes, readAmount, readBudgetLines, readSpendLine, shortWon, sumMoney, workFromNote,
    workItems, workMoney, workSheets, workToNote, worksFromNotes, yearFlow, yearMonths,
} from '../src/lib/work.js';
import { cleanMark, evalFromNote, evalSheets, evalStats, evalToNote, isEvalNote, studentEvals } from '../src/lib/evals.js';
import { isSensitiveText } from '../src/lib/sensitive.js';
import { refreshShared } from '../src/lib/syncMerge.js';
import { isMinutes } from '../src/lib/minutes.js';
import { toCloudRow } from '../src/lib/cloudShape.js';
import { sheetBytes } from '../src/lib/classXlsx.js';
import { joined, resetClockForTest, snapshot, useVaultsForTest } from '../src/lib/db.js';
import { addWork, dropSpend, linkItem, patchWork, putEval, putSpend, setLines, setMark } from '../src/ui/boxStore.js';
import { MENU } from '../src/ui/menu.js';
import { resolveHash } from '../src/lib/routes.js';

const failures = [];
const check = (ok, message) => { if (!ok) failures.push(message); };
const same = (a, b, message) => check(JSON.stringify(a) === JSON.stringify(b), `${message}: ${JSON.stringify(a)} ≠ ${JSON.stringify(b)}`);

/* 금액 읽기 */
for (const [text, want] of [['25만', 250000], ['25만원', 250000], ['1만5천원', 15000], ['38만4천원', 384000], ['250,000', 250000], ['250000원', 250000], ['3.5만', 35000], ['1억2000만', 120000000], ['1억 2,500만원', 125000000], ['5천', 5000], ['', 0], ['없음', 0], ['12개', 0]]) check(readAmount(text) === want, `금액 「${text}」 → ${readAmount(text)} (기대 ${want})`);
for (const [text, title, amount, state] of [
    ['축구공 10개 25만원', '축구공 10개', 250000, ''], ['배구공 12개 38만4천원 품의', '배구공 12개', 384000, 'ask'], ['버스비 1,820,000 집행 완료', '버스비', 1820000, 'done'],
    ['현수막 2장 120000 결제', '현수막 2장', 120000, 'done'], ['6학년 티셔츠 26벌 312,000원 계획', '6학년 티셔츠 26벌', 312000, 'plan'], ['간식 3만원 6학년', '간식 6학년', 30000, ''], ['축구공 10개', '축구공 10개', 0, ''], ['2026 졸업앨범 104만', '2026 졸업앨범', 1040000, ''],
]) { const got = readSpendLine(text); check(got.title === title && got.amount === amount && got.state === state, `지출 한 줄 「${text}」 → ${JSON.stringify(got)}`); }
same(readBudgetLines('체육용품 구입\t800,000\n운동회 운영 120만원\n간식: 20만\n\n용구 정리'), [{ name: '체육용품 구입', amount: 800000 }, { name: '운동회 운영', amount: 1200000 }, { name: '간식', amount: 200000 }, { name: '용구 정리', amount: 0 }], '세부 예산 여러 줄');
check(shortWon(1040000) === '104만' && shortWon(12500) === '1.3만' && shortWon(8000) === '8천' && shortWon(-50000) === '-5만', '짧은 돈 표기가 다릅니다.');

/* 돈 셈 */
const base = cleanWork({ id: 'work-t1', name: '체육', year: 2026, total: 1000000, words: ['체육'], at: 1, spends: [
    { id: 's1', date: '2026-04-01', title: '공', amount: 300000, state: 'done', at: 1 }, { id: 's2', date: '2026-05-01', title: '콘', amount: 200000, state: 'ask', at: 1 },
    { id: 's3', date: '2026-06-01', title: '조끼', amount: 100000, state: 'plan', at: 1 }, { id: 's4', date: '2026-06-01', title: '지운 것', amount: 999999, state: 'done', at: 1, gone: true },
] });
const m = workMoney(base);
check(m.total === 1000000 && m.done === 300000 && m.ask === 200000 && m.plan === 100000 && m.left === 500000 && m.rate === 30 && !m.over, `돈 셈이 다릅니다: ${JSON.stringify(m)}`);
check(workMoney({ ...base, total: 400000 }).over, '예산을 넘었는데 알리지 않습니다.');
const lined = cleanWork({ ...base, lines: [{ id: 'l1', name: '용품', amount: 700000, at: 1 }, { id: 'l2', name: '행사', amount: 500000, at: 1 }], spends: [{ ...base.spends[0], line: 'l1' }] });
check(workMoney(lined).total === 1200000 && workMoney(lined).lines[0].left === 400000 && workMoney(lined).lines[1].left === 500000, '세부 예산 합·남은 돈이 다릅니다.');
check(sumMoney([base, lined]).total === 2200000, '업무 합계가 다릅니다.');

/* 메모 한 장으로 갔다가 돌아오기 */
const note = workToNote(base, 10);
check(isWorkNote(note) && !isMinutes(note) && !isEvalNote(note), '업무 메모가 회의록·평가로 잡힙니다.');
const back = workFromNote(note);
check(back.name === '체육' && back.spends.filter((s) => !s.gone).length === 3 && workMoney(back).left === 500000, '업무를 읽고 쓰면 달라집니다.');
check(workToNote(back, 10).text === note.text, '읽고 다시 쓴 글이 같지 않습니다(기기끼리 서로 다시 올립니다).');
check(workFromNote({ ...note, text: '선생님이 고친 글' }) === null, '모양이 깨진 글을 업무로 읽습니다.');
for (let t = Date.parse('2026-01-01'); t < Date.parse('2030-01-01'); t += 86400000 * 11.37) check(!isSensitiveText(workToNote({ ...base, at: t, spends: base.spends.map((s, i) => ({ ...s, at: t + i })) }, t).text), `고친 시각이 전화번호로 보여 이 기기 전용이 됩니다: ${t}`);
check(isSensitiveText(workToNote({ ...base, spends: [{ ...base.spends[0], title: '건강체력교실 간식' }] }).text), '민감 낱말 검사가 업무에 걸리지 않습니다(규칙이 거절할 글을 올립니다).');
const cloud = toCloudRow('notes', { ...note, editAt: 5 });
check(cloud?.body?.text === note.text && cloud.body.tags[0] === '업무', '업무가 클라우드 모양으로 바뀌지 않습니다.');

/* 두 기기에서 따로 고친 것 합치기 */
const A = { ...base, spends: [...base.spends, { id: 'sa', date: '2026-07-01', title: '휴대폰에서', amount: 10000, state: 'plan', line: '', memo: '', at: 20, gone: false }] };
const B = { ...base, total: 2000000, at: 30, spends: [...base.spends.map((s) => (s.id === 's2' ? { ...s, state: 'done', at: 25 } : s.id === 's1' ? { ...s, gone: true, at: 26 } : s)), { id: 'sb', date: '2026-07-02', title: '컴퓨터에서', amount: 20000, state: 'ask', line: '', memo: '', at: 21, gone: false }] };
for (const [x, y, name] of [[A, B, 'A←B'], [B, A, 'B←A']]) {
    const got = mergeWork(cleanWork(x), cleanWork(y));
    const live = got.spends.filter((s) => !s.gone);
    check(live.some((s) => s.id === 'sa') && live.some((s) => s.id === 'sb') && live.find((s) => s.id === 's2').state === 'done' && !live.some((s) => s.id === 's1') && got.total === 2000000, `두 기기 지출이 합쳐지지 않습니다(${name}): ${JSON.stringify(live.map((s) => s.id))}`);
}
check(mergeWorkNotes(workToNote(A, 40), workToNote(B, 40)).text === mergeWorkNotes(workToNote(B, 40), workToNote(A, 40)).text, '합친 결과가 기기마다 다릅니다(올리기를 되풀이합니다).');
{
    const mine = { ...workToNote(A, 40), editAt: 100 };
    const theirs = { ...workToNote(B, 40), editAt: 200 };
    const [row] = refreshShared([mine], [theirs], 'notes', {}, { 'work-t1': 200 }, {});
    const got = workFromNote(row);
    check(got.spends.some((s) => s.id === 'sa') && got.spends.some((s) => s.id === 'sb') && row.editAt > 200, '받아 올 때 이 기기 지출이 사라지거나, 합친 값을 다시 올리지 않습니다.');
    const [quiet] = refreshShared([{ ...row }], [{ ...row, editAt: undefined }], 'notes', {}, { 'work-t1': row.editAt }, {});
    check(quiet.editAt === row.editAt && quiet.text === row.text, '같은 내용인데 고친 시각이 또 바뀝니다.');
}

/* 할 일·일정 모으기, 1년 흐름 */
const todos = [{ id: 't1', title: '체육 대회 상품', due: '2026-09-10', done: false }, { id: 't2', title: '국어 학습지', due: '2026-09-11', done: false }, { id: 't3', title: '체육 정산', due: '2026-09-01', done: true }];
const events = [{ id: 'e1', title: '소체육대회', date: '2026-05-01' }, { id: 'e2', title: '작년 체육대회', date: '2025-05-01' }, { id: 'e3', title: '체육 연수', date: '2027-02-20' }];
const items = workItems(base, { todos, events, today: '2026-09-01' });
check(items.todos.length === 1 && items.events.length === 2 && items.nextEvent.id === 'e3', `업무에 모인 할 일·일정이 다릅니다: ${JSON.stringify([items.todos.map((t) => t.id), items.events.map((e) => e.id)])}`);
check(belongsTo({ ...base, links: { t2: { on: 1, at: 1 }, t1: { on: 0, at: 1 } } }, todos[1]) && !belongsTo({ ...base, links: { t1: { on: 0, at: 1 } } }, todos[0]), '직접 넣기·빼기가 낱말보다 먼저가 아닙니다.');
same([yearMonths(2026)[0], yearMonths(2026)[11], yearMonths(2026).length], ['2026-03', '2027-02', 12], '학년도 열두 달');
const flow = yearFlow([base], { events, todos, year: 2026 });
check(flow[2].items.some((i) => i.id === 'e1') && flow[2].ask === 200000 && flow[11].items.length === 1 && flow[6].items.length === 2, '1년 흐름에 행사·지출이 제 달에 없습니다.');
check(sheetBytes(workSheets([base, lined])).length > 1000, '업무 엑셀을 만들지 못합니다.');

/* 저장소를 거친 실제 흐름 */
const vault = () => { const map = new Map(); return { get: async (k) => map.get(k), set: async (k, v) => { map.set(k, v); }, remove: async (k) => { map.delete(k); } }; };
useVaultsForTest(vault(), vault(), vault());
resetClockForTest({ measured: true });
const made = await addWork({ name: '졸업', year: 2026, color: 'rose' });
const now = () => worksFromNotes(joined(snapshot(), 'notes')).find((w) => w.id === made.id);
check(made.ok && now().words[0] === '졸업', '업무를 만들지 못합니다.');
await patchWork(made.id, { total: 1800000 });
const spent = await putSpend(made.id, { title: '앨범', amount: 1040000, state: 'ask', date: '2026-12-18', line: '', memo: '' });
await putSpend(made.id, { ...spent.row, state: 'done' });
check(workMoney(now()).done === 1040000 && workMoney(now()).left === 760000 && now().spends.length === 1, '지출 단계를 바꾸면 돈 셈이 틀립니다.');
await dropSpend(made.id, spent.row.id);
check(workMoney(now()).done === 0, '지출을 지워도 셈에 남습니다.');
await putSpend(made.id, spent.row);
check(workMoney(now()).ask === 1040000, '지운 지출을 되돌리지 못합니다.');
await setLines(made.id, [{ name: '앨범', amount: 1300000 }, { name: '졸업식', amount: 500000 }]);
const lineId = now().lines.find((l) => l.name === '앨범').id;
await setLines(made.id, [{ name: '앨범', amount: 1400000 }]);
check(now().lines.find((l) => l.name === '앨범' && !l.gone).id === lineId && workMoney(now()).total === 1400000, '세부 예산을 고치면 지출 연결이 끊깁니다.');
await linkItem(made.id, 'todo-x', true);
check(now().links['todo-x'].on === 1, '할 일을 업무에 잇지 못합니다.');
const secret = await putSpend(made.id, { title: '보건실 구급함', amount: 30000, state: 'plan', date: '2026-12-01', line: '', memo: '' });
check(secret.ok && secret.moved && snapshot().local.notes.some((n) => n.id === made.id) && !snapshot().notes.some((n) => n.id === made.id), '민감 낱말이 든 업무가 이 기기 전용으로 옮겨지지 않습니다.');
await dropSpend(made.id, secret.row.id);
check(snapshot().notes.some((n) => n.id === made.id) && !snapshot().local.notes.some((n) => n.id === made.id), '민감 낱말을 지워도 업무가 다시 이어지지 않습니다.');

/* 평가 기록: 늘 이 기기에만 */
const ev = await putEval({ title: '4단원', subject: '수학', kind: 'score', max: 100, date: '2026-10-20', marks: {} });
await setMark(ev.id, 's1', '85'); await setMark(ev.id, 's2', '95'); await setMark(ev.id, 's3', '120');
check(snapshot().local.notes.some((n) => n.id === ev.id) && !snapshot().notes.some((n) => isEvalNote(n)), '성적이 클라우드에 올라가는 자리에 있습니다.');
const one = evalFromNote(snapshot().local.notes.find((n) => n.id === ev.id));
check(evalStats(one).avg === 93.3 && one.marks.s3 === 100, `평균이나 최고점 막기가 다릅니다: ${JSON.stringify(evalStats(one))}`);
await setMark(ev.id, 's1', '');
check(studentEvals([evalFromNote(snapshot().local.notes.find((n) => n.id === ev.id))], 's1').length === 0, '점수를 비워도 남습니다.');
check(cleanMark('three', '잘함') === '잘함' && cleanMark('three', '매우잘함') === '' && cleanMark('score', '결시') === '', '단계·점수 다듬기가 다릅니다.');
check(evalFromNote(evalToNote(one)).marks.s2 === 95 && evalSheets([one], [{ id: 's2', no: 2, name: '가' }])[0].rows[1][2] === 95, '평가를 읽고 쓰거나 엑셀로 만들면 달라집니다.');

/* 화면 약속 */
check(MENU.some(([label, href]) => label === '업무·예산' && href === '#/work') && resolveHash('#/work/work-abc', '2026-12-25').params.id === 'work-abc' && resolveHash('#/students/eval', '2026-12-25').name === 'evals', '업무·예산이나 평가 기록 주소가 열리지 않습니다.');
const ui = readFileSync(new URL('../src/ui/Work.jsx', import.meta.url), 'utf8');
const detail = ui.slice(ui.indexOf('function WorkDetail'), ui.indexOf('function SpendAdd'));
check(detail.indexOf('wk-ledger') > 0 && detail.indexOf('<YearFlow') > detail.indexOf('wk-ledger'), '업무 안쪽은 장부가 먼저, 그 아래가 1년 흐름이어야 합니다.');
check(/window\.confirm\(`「\$\{work\.name\}」 업무를 지울까요/.test(ui), '업무 지우기 전에 묻지 않습니다.');
check(readFileSync(new URL('../src/ui/Tasks.jsx', import.meta.url), 'utf8').includes('!isWorkNote(row) && !isEvalNote(row)'), '업무·평가가 메모 목록에 섞입니다.');

if (failures.length) { console.error(`업무·예산 검사 실패 ${failures.length}건`); for (const f of failures) console.error(`- ${f}`); process.exit(1); }
console.log('업무·예산과 평가 기록 검사를 통과했습니다.');
