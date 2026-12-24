import { useEffect, useRef, useState } from 'react';
import { addDaysYmd, formatKoDate } from '../lib/date.js';
import { restInfo } from '../lib/daymark.js';
import { clearAttendDraft, flushCloudNow, joined, markChecked, patchAttendance, setAttendance, writeAttendDraft } from '../lib/db.js';
import { isSensitiveText, MEMO_LOCAL_HINT } from '../lib/sensitive.js';
import { useUi } from './context.jsx';
import { Btn, statusBg, statusColor } from './bits.jsx';
import { ChoiceGrid, PeriodRow } from './pickers.jsx';
import { AttendExport } from './ClassExport.jsx';
import { FoldList } from './PagedList.jsx';
import { schoolYearOf } from '../lib/studentLog.js';

const REASONS = ['질병', '미인정', '출석인정', '기타'];

export function Attend() {
    const { data, clock, route, go, showToast } = useUi();
    const date = route.params.date || clock.ymd;
    const month = route.params.span === 'month';
    function attendHash(ymd, span) {
        return span === 'month' ? `#/attend/${ymd}/month` : `#/attend/${ymd}`;
    }
    const [reasonFor, setReasonFor] = useState(null);
    const [filter, setFilter] = useState('');
    const marks = data.attendance.filter((row) => row.date === date);
    const byId = new Map(marks.map((row) => [row.sid, row]));
    const size = data.students.length || data.profile.classSize || 0;
    const absent = marks.filter((row) => row.status === '결석').length;
    const late = marks.filter((row) => row.status === '지각').length;
    const other = marks.filter((row) => row.status === '조퇴' || row.status === '결과').length;
    const present = Math.max(0, size - new Set(marks.map((row) => row.sid)).size);
    const boxes = [['출석', present, 'var(--st-present)'], ['결석', absent, 'var(--st-absent)'], ['지각', late, 'var(--st-late)'], ['조퇴·결과', other, 'var(--st-out)']];

    useEffect(() => {
        setFilter('');
    }, [date]);

    function shown(student) {
        if (!filter) return true;
        const status = byId.get(student.id)?.status || '출석';
        if (filter === '조퇴·결과') return status === '조퇴' || status === '결과';
        return status === filter;
    }

    function pickBox(label) {
        setFilter((cur) => (cur === label ? '' : label));
    }

    function openRecord(student) {
        if (student?.no >= 1 && student?.no <= 99) {
            go(`#/students/${student.no}`, { state: { appFrom: 'attend' } });
            return;
        }
        go(attendHash(date, ''), { replace: true });
        setReasonFor(student);
    }

    const visibleStudents = data.students.filter(shown);
    /* 지난 명단 학생(전출 등)의 출결도 이름으로 보이게, 아이디로 찾을 때는 지난 명단까지 봅니다. */
    const everyone = data.allStudents || data.students;
    const findStudent = (sid) => everyone.find((item) => item.id === sid);
    const shownMarks = marks.filter((row) => {
        const student = findStudent(row.sid);
        return student && shown(student);
    });
    const ym = date.slice(0, 7);
    const pastStudents = everyone.filter((student) => student.active === false && data.attendance.some((row) => row.sid === student.id && row.date.startsWith(ym)) && shown(student));

    return (
        <div>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                <Btn className="icon-btn" aria-label="이전 날" onClick={() => go(attendHash(addDaysYmd(date, -1), month ? 'month' : ''))}>‹</Btn>
                <strong className={restInfo(date, joined(data, 'events')).off ? 'title-font day-rest-mark' : 'title-font'} style={{ fontSize: 18 }}>{formatKoDate(date, { today: clock.ymd })}{restInfo(date, joined(data, 'events')).off ? ` · 휴일` : ''}</strong>
                <Btn className="icon-btn" aria-label="다음 날" onClick={() => go(attendHash(addDaysYmd(date, 1), month ? 'month' : ''))}>›</Btn>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0,1fr))', gap: 8, margin: '12px 0' }}>
                {boxes.map(([label, value, color]) => (
                    <Btn key={label} block className="solid-card" aria-pressed={filter === label} onClick={() => pickBox(label)} style={{ padding: '8px 4px', textAlign: 'center', minHeight: 64, display: 'grid', alignContent: 'center', justifyItems: 'center' }}>
                        <span className="num title-font font-display" style={{ fontSize: 26, color, lineHeight: '30px' }}>{value}</span>
                        <span style={{ fontSize: 12, fontWeight: 500, lineHeight: '16px' }}>{label}</span>
                    </Btn>
                ))}
            </div>
            <p className="muted" style={{ marginTop: 0 }}>친구를 누르면 출석·결석·지각·조퇴·결과 중에서 바로 고릅니다.</p>
            <div style={{ display: 'flex', gap: 8 }}>
                <Btn className={month ? 'chip' : 'chip on'} onClick={() => go(attendHash(date, ''), { replace: true })}>오늘</Btn>
                <Btn className={month ? 'chip on' : 'chip'} onClick={() => go(attendHash(date, 'month'), { replace: true })}>이번 달</Btn>
            </div>
            {month ? <MonthTable students={visibleStudents} pastStudents={pastStudents} attendance={data.attendance} ym={ym} onOpen={openRecord} emptyHint={data.students.length ? '이 상태인 친구가 없어요.' : '명단이 없으면 월 출결을 만들 수 없어요.'} /> : (
                <div className="attend-layout" style={{ marginTop: 12 }}>
                    <div>
                        <div className="cell-grid wide">
                            {visibleStudents.map((student) => (
                                <Seat key={student.id} student={student} mark={byId.get(student.id)} onOpen={() => setReasonFor(student)} date={date} />
                            ))}
                        </div>
                        {filter && !visibleStudents.length && <p className="muted">이 상태인 친구가 없어요.</p>}
                    </div>
                    <aside className="solid-card" style={{ padding: 12, marginTop: 12 }}>
                        <h3 style={{ marginTop: 0 }}>사유와 서류</h3>
                        {!shownMarks.length && !filter && <p className="muted">표시한 친구가 없어요. 모두 출석으로 보면 돼요.</p>}
                        {filter && !shownMarks.length && filter !== '출석' && <p className="muted">이 상태인 친구가 없어요.</p>}
                        {shownMarks.map((row) => {
                            const student = findStudent(row.sid);
                            return (
                                <Btn key={row.id} block className="chip" style={{ marginBottom: 8, justifyContent: 'flex-start', background: statusBg(row.status), color: 'var(--ink)' }} onClick={() => setReasonFor(student)}>
                                    {student?.no} {student?.name}{student?.active === false ? '(지난 명단)' : ''} {row.status} {row.reason} {row.note}
                                </Btn>
                            );
                        })}
                        <AttendCloseButton closed={data.profile.checkedDates.includes(date)} onToggle={(next) => markChecked(date, next)} />
                    </aside>
                </div>
            )}
            <PaperLeft data={data} findStudent={findStudent} showToast={showToast} go={go} />
            <AttendExport data={data} date={date} showToast={showToast} />
            {reasonFor && <ReasonSheet student={reasonFor} mark={byId.get(reasonFor.id)} date={date} onClose={() => setReasonFor(null)} />}
        </div>
    );
}

/** 서류 아직: 결석(질병·출석인정 등)인데 결석계·보고서를 못 받은 줄을 학년도 안에서 모두 모읍니다. 하루씩 넘겨 찾지 않아도 됩니다. */
export function paperLeft(attendance, today) {
    const from = `${schoolYearOf(today)}-03-01`;
    return (attendance || []).filter((row) => row.status === '결석' && !row.paper && row.reason !== '미인정' && row.date >= from && row.date <= today)
        .sort((a, b) => b.date.localeCompare(a.date));
}
function PaperLeft({ data, findStudent, showToast, go }) {
    const { clock } = useUi();
    const rows = paperLeft(data.attendance, clock.ymd);
    return (
        <div data-help="papers">
            <FoldList id="papers" title="서류 아직" rows={rows} size={6} note="결석계·체험학습 보고서" render={(row) => {
                const student = findStudent(row.sid);
                return (
                    <div key={row.id} className="paper-row">
                        <Btn className="chip" onClick={() => go(`#/attend/${row.date}`)}><span className="num">{Number(row.date.slice(5, 7))}/{Number(row.date.slice(8))}</span></Btn>
                        <span className="clip-two"><strong>{student?.name || '학생 미정'}</strong> {row.reason}{row.status}{row.note ? ` · ${row.note}` : ''}</span>
                        <Btn className="chip" data-paper-got={row.id} onClick={async () => { await patchAttendance(row.date, row.sid, { paper: true }); showToast(`${student?.name || '학생'} 서류를 받은 것으로 표시했어요.`, false, { label: '되돌리기', onClick: () => patchAttendance(row.date, row.sid, { paper: false }) }); }}>받음</Btn>
                    </div>
                );
            }} />
        </div>
    );
}

/** 출결 마감 단추. 마감하면 눌린 모양(안으로 들어간 그림자, aria-pressed=true, '마감됨'), 풀면 튀어나온 모양('마감하기')입니다.
    색만으로 가르지 않도록 글자와 아래 안내도 같이 바뀝니다. */
export function AttendCloseButton({ closed, onToggle }) {
    return (
        <div className="attend-close-wrap">
            <Btn
                className={closed ? 'attend-close is-closed' : 'attend-close'}
                aria-pressed={closed ? 'true' : 'false'}
                aria-label={closed ? '출결 마감됨, 누르면 마감을 풀어요' : '출결 마감하기'}
                data-attend-close={closed ? 'closed' : 'open'}
                onClick={() => onToggle(!closed)}
            >
                <span className="attend-close-mark" aria-hidden="true">{closed ? '✓' : ''}</span>
                <span>{closed ? '마감됨' : '마감하기'}</span>
            </Btn>
            <p className="muted attend-close-note" aria-live="polite">{closed ? '오늘 출결을 마감했어요. 다시 누르면 마감이 풀려요.' : '다 확인했으면 눌러 마감해요.'}</p>
        </div>
    );
}

const STATUSES = [
    { id: '출석', label: '출석' },
    { id: '결석', label: '결석' },
    { id: '지각', label: '지각' },
    { id: '조퇴', label: '조퇴' },
    { id: '결과', label: '결과' },
];

function Seat({ student, mark, onOpen }) {
    return (
        <Btn block className="solid-card" style={{ minHeight: 64, background: mark ? statusBg(mark.status) : 'var(--solid)', fontWeight: 400 }} onClick={onOpen}>
            <span style={{ display: 'grid', justifyItems: 'center' }}>
                <span className="num muted" style={{ fontSize: 12, fontWeight: 400 }}>{student.no}</span>
                <span style={{ fontWeight: 800 }}>{student.name}</span>
                {mark && <span style={{ color: statusColor(mark.status), fontSize: 12, fontWeight: 400 }}>{mark.status}</span>}
            </span>
        </Btn>
    );
}

export const SAVED_TOAST = '저장됐어요';
export const LATER_TOAST = '기기에 저장됨, 나중에 다시 올려요';
export const LEAVE_ASK = '저장하지 않은 메모·서류가 있어요. 저장하지 않고 닫을까요?';

export function ReasonSheet({ student, mark, date, onClose }) {
    const ui = useUi();
    const [step, setStep] = useState('status');
    const [status, setStatus] = useState(mark?.status || '');
    const [note, setNote] = useState(mark?.note || '');
    const [paper, setPaper] = useState(Boolean(mark?.paper));
    const [period, setPeriod] = useState(Number(mark?.period) || 0);
    const [saving, setSaving] = useState(false);
    const extra = () => ({ note, paper, period });
    /* 상태·교시·사유는 누르는 즉시 저장됩니다. 메모와 서류는 사유나 '저장'을 눌러야 저장되므로 따로 봅니다. */
    /* 확인창은 '저장'이나 사유를 누르기 전 처음 열었을 때 값과 비교합니다(입력은 0.3초마다 기기에 남지만, 아직 확정 전). */
    const base = useRef({ note: mark?.note || '', paper: Boolean(mark?.paper) });
    const dirty = Boolean(status && status !== '출석') && (note !== base.current.note || paper !== base.current.paper);
    const live = useRef({});
    live.current = { dirty, status, note, paper, period };
    const typed = useRef(false);

    /* 입력할 때마다 0.3초 뒤 이 기기에 바로 남깁니다(회의록 임시본처럼). */
    useEffect(() => {
        if (!typed.current) { typed.current = true; return undefined; }
        if (!status || status === '출석') return undefined;
        const timer = setTimeout(() => {
            writeAttendDraft({ date, sid: student.id, status, note, paper, period });
            setAttendance(date, student.id, status, { note, paper, period }).catch(() => {});
        }, 300);
        return () => clearTimeout(timer);
    }, [note, paper]);

    function tryClose() {
        if (live.current.dirty) {
            if (!window.confirm(LEAVE_ASK)) return;
            /* 저장하지 않고 닫으면 처음 값으로 되돌립니다. */
            setAttendance(date, student.id, status, { ...base.current, period }).catch(() => {});
        }
        clearAttendDraft();
        onClose();
    }

    useEffect(() => {
        const onKey = (event) => {
            if (event.key === 'Escape') tryClose();
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    });

    /* 앱을 닫거나 다른 앱으로 넘어가면 적던 메모·서류를 이 기기에 먼저 남기고 올립니다. */
    useEffect(() => {
        /* 앱 전체 올리기(App)보다 먼저 돌도록 capture로 걸고, 임시본은 동기로 남깁니다. */
        const keep = () => {
            const now = live.current;
            if (!now.dirty) return;
            writeAttendDraft({ date, sid: student.id, status: now.status, note: now.note, paper: now.paper, period: now.period });
            setAttendance(date, student.id, now.status, { note: now.note, paper: now.paper, period: now.period }).catch(() => {});
        };
        const onHide = () => { if (document.visibilityState === 'hidden') keep(); };
        document.addEventListener('visibilitychange', onHide, true);
        window.addEventListener('pagehide', keep, true);
        return () => {
            document.removeEventListener('visibilitychange', onHide, true);
            window.removeEventListener('pagehide', keep, true);
        };
    }, [date, student.id]);

    async function chooseStatus(next) {
        setStatus(next);
        if (next === '출석') {
            await setAttendance(date, student.id, '');
            clearAttendDraft();
            onClose();
            return;
        }
        await setAttendance(date, student.id, next, extra());
        setStep(next === '조퇴' || next === '결과' ? 'period' : 'reason');
    }

    async function choosePeriod(n) {
        setPeriod(n);
        await setAttendance(date, student.id, status, { ...extra(), period: n });
        setStep('reason');
    }

    async function chooseReason(next) {
        await setAttendance(date, student.id, status, { ...extra(), reason: next });
        clearAttendDraft();
        onClose();
    }

    async function saveNow() {
        if (saving) return;
        setSaving(true);
        try {
            if (status && status !== '출석') {
                const failed = await setAttendance(date, student.id, status, extra());
                if (failed?.storageFailed) return;
            }
            clearAttendDraft();
            base.current = { note, paper };
            const where = await flushCloudNow();
            ui?.showToast?.(where === 'later' ? LATER_TOAST : SAVED_TOAST);
            onClose();
        } finally {
            setSaving(false);
        }
    }

    return (
        <div className="sheet-back" onClick={tryClose}>
            <div className="sheet" role="dialog" aria-modal="true" aria-label="출결" data-screen="attend-status" onClick={(event) => event.stopPropagation()}>
                <div style={{ width: 40, height: 4, borderRadius: 99, background: 'var(--line)', margin: '8px auto 12px' }} />
                <h2 className="title-font" style={{ fontSize: 22, margin: '8px 0' }}>{student.no}번 {student.name}{status ? ` · ${status}` : ''}</h2>
                {step === 'status' && <ChoiceGrid label="출결 상태" value={status} options={STATUSES} onPick={chooseStatus} />}
                {step === 'period' && (
                    <>
                        <p style={{ fontWeight: 800, marginTop: 0 }}>몇 교시에 나갔나요?</p>
                        <PeriodRow value={period} onPick={choosePeriod} />
                        <Btn className="choice-tile" style={{ marginTop: 8 }} onClick={() => choosePeriod(0)}>교시 없음</Btn>
                    </>
                )}
                {step === 'reason' && (
                    <>
                        <input className="field" aria-label="메모" placeholder="메모가 있으면 먼저 적고 사유를 누르세요" value={note} onChange={(event) => setNote(event.target.value)} />
                        {/* 민감한 메모(건강·연락처 등)는 출결만 올리고 메모는 이 기기에 둡니다(cloudShape toAttendance). */}
                        {isSensitiveText(note) && <p className="muted" style={{ margin: '6px 0 0' }}>🔒 {MEMO_LOCAL_HINT}</p>}
                        <Btn className={paper ? 'chip on' : 'chip'} style={{ margin: '8px 0' }} onClick={() => setPaper((value) => !value)}>{paper ? '서류 받음' : '서류 아직'}</Btn>
                        <ChoiceGrid label="사유" options={REASONS.map((item) => ({ id: item, label: item }))} onPick={chooseReason} />
                    </>
                )}
                {status && status !== '출석' && (
                    <Btn className="primary-btn block attend-save" style={{ marginTop: 12, minHeight: 52 }} aria-label="출결 저장" data-dirty={dirty ? '1' : '0'} disabled={saving} onClick={saveNow}>
                        {saving ? '저장하는 중…' : '저장'}
                    </Btn>
                )}
            </div>
        </div>
    );
}

/**
 * 이번 달 출결. 지금 반 학생 모두, 그리고 이 달에 출결이 있는 지난 명단 학생(전출 등)을 '(지난 명단)'을 붙여 뒤에 둡니다.
 * 지난 명단 학생은 같은 번호의 지금 학생 화면으로 잘못 가지 않도록 누르지 않는 줄로 둡니다.
 */
function MonthTable({ students, pastStudents = [], attendance, ym, onOpen, emptyHint }) {
    const marksOf = (student) => attendance.filter((row) => row.sid === student.id && row.date.startsWith(ym));
    const summary = (marks) => (marks.length ? marks.map((row) => `${Number(row.date.slice(8))}일 ${row.status}`).join(', ') : '결석·지각 없음');
    const line = { display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, padding: '10px 12px', minHeight: 44, textAlign: 'left' };
    return (
        <div style={{ display: 'grid', gap: 8, marginTop: 12, minWidth: 0 }}>
            {students.map((student) => (
                <Btn key={student.id} block className="solid-card" onClick={() => onOpen(student)} style={line}>
                    <strong style={{ flex: '0 0 auto' }}>{student.no} {student.name}</strong>
                    <span className="muted" style={{ minWidth: 0, textAlign: 'right' }}>{summary(marksOf(student))}</span>
                </Btn>
            ))}
            {pastStudents.map((student) => (
                <div key={student.id} className="solid-card" data-past-student="1" style={line}>
                    <strong style={{ flex: '0 0 auto' }}>{student.no} {student.name}(지난 명단)</strong>
                    <span className="muted" style={{ minWidth: 0, textAlign: 'right' }}>{summary(marksOf(student))}</span>
                </div>
            ))}
            {!students.length && !pastStudents.length && <p style={{ margin: 0 }}>{emptyHint}</p>}
        </div>
    );
}
