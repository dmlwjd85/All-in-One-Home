/** 한 해 쓰기: 할 일·임시보관함이 쌓이지 않게 접기, 반복 일정, 새 학년으로 넘어가기, 학교 메시지 읽기, 기능 설명. */
import { readFileSync } from 'node:fs';
import { splitTodos } from '../src/lib/todoAchieve.js';
import { REPEAT_MAX, repeatDates, repeatUntil, seriesOf } from '../src/lib/repeat.js';
import { manualSchoolYear, nextSchoolYear, trimEdited } from '../src/lib/yearStart.js';
import { parseSchoolMessages } from '../src/lib/msgParse.js';
import { dropInboxMany, removeSeriesFrom, removeTodos, resetClockForTest, saveQuick, snapshot, startSchoolYear, undo, update, useVaultsForTest } from '../src/lib/db.js';
import { HELP_TEXT } from '../src/ui/helpText.js';
import { restInfo } from '../src/lib/daymark.js';

const failures = [];
const check = (ok, message) => { if (!ok) failures.push(message); };
const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

/* 할 일: 끝낸 것은 다음 날부터 지난 할 일로 */
{
    const rows = [
        { id: 'a', title: '밀린 것', due: '2026-09-01', done: false }, { id: 'b', title: '오늘 끝냄', due: '2026-09-03', done: true, doneOn: '2026-09-10' },
        { id: 'c', title: '어제 끝냄', due: '2026-09-09', done: true, doneOn: '2026-09-09' }, { id: 'd', title: '옛 자료(끝낸 날 없음)', due: '2026-05-01', done: true },
        { id: 'e', title: '날짜 없음', due: '', done: false }, { id: 'f', title: '이번 주', due: '2026-09-11', done: false }, { id: 'g', title: '다음 달', due: '2026-10-11', done: false },
    ];
    const got = splitTodos(rows, { today: '2026-09-10', weekEnd: '2026-09-13' });
    const ids = (list) => list.map((row) => row.id).sort().join('');
    check(ids(got.today) === 'abe' && ids(got.week) === 'f' && ids(got.later) === 'g' && ids(got.past) === 'cd', `할 일 나누기가 다릅니다: ${JSON.stringify({ t: ids(got.today), w: ids(got.week), l: ids(got.later), p: ids(got.past) })}`);
    check(got.past[0].id === 'c', '지난 할 일이 최근 것부터가 아닙니다.');
}

/* 반복 일정 */
{
    const week = repeatDates('2026-09-02', 'week');
    check(week[0] === '2026-09-02' && week.length > 10 && week.length <= REPEAT_MAX && week.every((d) => new Date(`${d}T00:00:00Z`).getUTCDay() === 3), `매주 반복이 같은 요일이 아닙니다: ${week.slice(0, 4)}`);
    check(week.slice(1).every((d) => !restInfo(d, []).off) && week.at(-1) <= repeatUntil('2026-09-02'), '반복 일정이 쉬는 날이나 학기 뒤에 들어갑니다.');
    check(repeatDates('2026-09-02', 'two')[1] === '2026-09-16', '격주 반복이 다릅니다.');
    check(repeatDates('2026-08-31', 'month').slice(0, 3).join() === '2026-08-31,2026-09-30,2026-10-30' || repeatDates('2026-08-31', 'month')[1] === '2026-09-30', '매달 반복이 짧은 달에서 틀립니다.');
    check(repeatDates('2026-09-02', '').length === 1 && seriesOf('repabcd12-3') === 'abcd12' && seriesOf('report-1') === '', '한 번짜리나 다른 아이디를 반복으로 봅니다.');
}

/* 새 학년 */
check(nextSchoolYear('2027-03-02', 2026) === 2027 && nextSchoolYear('2027-02-20', 2026) === 2027 && nextSchoolYear('2027-01-20', 2026) === 0 && nextSchoolYear('2026-12-25', 2026) === 0 && nextSchoolYear('2027-03-02', 2027) === 0, '새 학년을 묻는 때가 다릅니다.');
check(manualSchoolYear('2027-01-20', 2026) === 2027 && manualSchoolYear('2026-12-25', 2026) === 0, '설정에서 여는 새 학년이 다릅니다.');
check(trimEdited(['2026-04-01', '2027-03-02'], 2027).join() === '2027-03-02', '고친 시간표 날짜가 해마다 쌓입니다.');

/* 저장소를 거친 흐름 */
const vault = () => { const map = new Map(); return { get: async (k) => map.get(k), set: async (k, v) => { map.set(k, v); }, remove: async (k) => { map.delete(k); } }; };
useVaultsForTest(vault(), vault(), vault());
resetClockForTest({ measured: true });
await update((draft) => {
    draft.profile = { ...draft.profile, schoolYear: 2026, className: '6학년 3반', classSize: 2 };
    draft.students = [{ id: 's1', no: 1, name: '가', active: true }, { id: 's2', no: 2, name: '나', active: true }];
    draft.records = [{ id: 'r1', studentId: 's1', no: 1, text: '기록', at: '2026-05-01' }];
    draft.todos = ['a', 'b', 'c'].map((id) => ({ id, title: id, due: '2026-05-01', done: true, doneOn: '2026-05-01' }));
    draft.inbox = [{ id: 'i1', title: '지난 것', date: '2026-05-01' }, { id: 'i2', title: '남길 것', date: '2026-12-30' }];
    return draft;
});
const before = snapshot();
const kept = JSON.stringify(before);
await update((draft) => { draft.todos[0].title = '고침'; draft.students[0].name = '바꿈'; return draft; });
check(JSON.stringify(before) === kept && snapshot().todos[0].title === '고침', '고치기 전 자료가 같이 바뀝니다(되돌리기가 틀어집니다).');
await undo();
await removeTodos(['a', 'b']);
check(snapshot().todos.map((t) => t.id).join() === 'c', '지난 할 일 비우기가 다른 것까지 지우거나 남깁니다.');
await undo();
check(snapshot().todos.length === 3, '지난 할 일 비우기를 되돌리지 못합니다.');
await dropInboxMany(['i1']);
check(snapshot().inbox.map((r) => r.id).join() === 'i2', '날짜 지난 임시보관함 비우기가 다릅니다.');
await saveQuick({ kind: '일정', text: '동아리', date: '2026-09-02', repeat: 'week' });
const club = snapshot().events.filter((row) => row.title === '동아리');
check(club.length > 10 && new Set(club.map((row) => seriesOf(row.id))).size === 1 && seriesOf(club[0].id), `반복 일정이 저장되지 않습니다: ${club.length}개`);
const fourth = [...club].sort((a, b) => a.date.localeCompare(b.date))[3];
await removeSeriesFrom(fourth);
check(snapshot().events.filter((row) => row.title === '동아리').length === 3, '「이 날부터 뒤로 모두」가 앞의 것까지 지우거나 남깁니다.');
const started = await startSchoolYear({ year: 2027, className: '5학년 1반' });
const after = snapshot();
check(started.ok && after.profile.schoolYear === 2027 && after.profile.className === '5학년 1반' && after.students.length === 2 && after.students.every((s) => s.active === false) && after.records.length === 1, '새 학년으로 넘어갈 때 학생·기록이 지워지거나 명단이 남습니다.');
await undo();
check(snapshot().profile.schoolYear === 2026 && snapshot().students.every((s) => s.active !== false), '새 학년으로 넘어간 것을 되돌리지 못합니다.');
await startSchoolYear({ year: 2027, keepRoster: true });
check(snapshot().students.every((s) => s.active !== false), '「같은 아이들」을 골랐는데 명단이 비었습니다.');

/* 1년 모의에서 잘못 읽던 메시지 */
const when = (ymd) => new Date(`${ymd}T09:00:00+09:00`);
const cards = (text, ymd) => parseSchoolMessages(text, { now: when(ymd) }).items.map((item) => `${item.kind}|${item.date}|${item.time || ''}|${item.title}`);
for (const [text, ymd, want] of [
    ['6.8(월) 14:00 교직원 심폐소생술 연수 (강당, 편한 복장)', '2026-06-02', ['일정|2026-06-08|14:00|교직원 심폐소생술 연수']],
    ['생기부 마감 일정: 창체 12/11(금), 교과 12/16(수), 행발 12/18(금)', '2026-12-01', ['할 일|2026-12-11||생기부 창체 마감', '할 일|2026-12-16||생기부 교과 마감', '할 일|2026-12-18||생기부 행발 마감']],
    ['학예회 종목 및 준비물 신청 10/14(수)까지, 리허설 11/4(수) 13:30', '2026-10-05', ['할 일|2026-10-14||학예회 종목 및 준비물 신청', '일정|2026-11-04|13:30|리허설']],
    ['졸업식 2월 10일(수) 10시 30분 강당, 리허설 2/8 월 2교시', '2027-02-01', ['일정|2027-02-10|10:30|졸업식', '일정|2027-02-08|09:40|리허설']],
]) {
    const got = cards(text, ymd);
    check(got.length === want.length && want.every((row, i) => got[i].startsWith(row.split(' ')[0]) && got[i].includes(row.split('|')[1]) && got[i].includes(row.split('|')[3].split(' ')[0])), `메시지 「${text.slice(0, 24)}」 → ${JSON.stringify(got)}`);
    if (text.startsWith('학예회')) check(got[0] === want[0], `신청할 것의 이름이 리허설로 바뀝니다: ${got[0]}`);
    if (text.startsWith('6.8')) check(!/강당 편한/.test(got[0]), `괄호 안내가 제목이 됩니다: ${got[0]}`);
}
check(cards('체험학습 동의서 4/15(수) 수합, 버스 좌석표는 4/20(월)까지 부탁드립니다.', '2026-04-06')[0]?.startsWith('할 일|2026-04-15'), '걷는 날을 일정으로 넣습니다.');

/* 기능 설명: 짧고, 자리마다 하나 */
check(HELP_TEXT.length >= 20 && HELP_TEXT.every((row) => row.length === 3 && row[1].length <= 14 && row[2].length >= 8 && row[2].length <= 90), `설명이 비었거나 너무 깁니다: ${HELP_TEXT.filter((row) => row[2].length > 90 || row[2].length < 8 || row[1].length > 14).map((row) => row[1]).join(', ')}`);
check(new Set(HELP_TEXT.map((row) => row[0])).size === HELP_TEXT.length, '같은 자리에 설명이 두 개 있습니다.');

/* 쌓이는 목록은 쪽으로 넘기거나 접습니다. */
for (const [file, words] of [
    ['src/ui/Tasks.jsx', ['splitTodos(', 'id="inbox"', 'id="todo-past"', '날짜 지난', 'window.confirm(']],
    ['src/ui/Minutes.jsx', ["from './PagedList.jsx'", '<PagedList']],
    ['src/ui/Students.jsx', ['<PagedList', 'id="past-students"']],
    ['src/ui/Homework.jsx', ['<PagedList']],
    ['src/ui/Work.jsx', ['<PagedList']],
    ['src/ui/Evals.jsx', ['<PagedList']],
]) for (const word of words) check(read(file).includes(word), `${file} 에 「${word}」가 없습니다(목록이 끝없이 길어질 수 있습니다).`);
/* 새 기본 배치가 선생님이 저장한 단축키를 덮지 않습니다. */
{
    const { loadHotkeys } = await import('../src/ui/hotkeys.js');
    const storage = (map) => ({ getItem: (key) => (key === 'ssug-gyomu-hotkeys' && map ? JSON.stringify(map) : null), setItem() {} });
    const fresh = loadHotkeys(storage(null));
    check(fresh.work === 'w' && fresh.evals === 'e', `새 화면의 기본 단축키가 없습니다: ${fresh.work}/${fresh.evals}`);
    const mine = loadHotkeys(storage({ _v: 2, students: 'w', neis: 'e' }));
    check(mine.students === 'w' && mine.neis === 'e' && mine.work === '' && mine.evals === '', `선생님이 정한 단축키를 새 기본값이 빼앗습니다: ${JSON.stringify([mine.students, mine.work, mine.neis, mine.evals])}`);
}

if (failures.length) { console.error(`한 해 쓰기 검사 실패 ${failures.length}건`); for (const f of failures) console.error(`- ${f}`); process.exit(1); }
console.log('한 해 쓰기 검사를 통과했습니다.');
