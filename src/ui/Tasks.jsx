import { useEffect, useRef, useState } from 'react';
import { addDaysYmd, dueLabel, dueTone, eventClock, formatKoDate, startOfWeekMon } from '../lib/date.js';
import { readTodoLine } from '../lib/parse.js';
import { dropInbox, dropInboxMany, dropTextDraft, joined, joinedRecords, keepTextDraft, promoteInbox, receiveOne, removeItem, removeTodos, saveTextItem, storageIssueMessage, takeTextDraft } from '../lib/db.js';
import { startText, textDraftKey } from '../lib/textDraft.js';
import { splitTodos } from '../lib/todoAchieve.js';
import { toggleTodoFx } from './doneFx.js';
import { GoalMeter, PriMark, PriPicks, SortToggle, useTodoSort } from './todoUi.jsx';
import { clearNoticeDay, pickNotice, restoreNoticeDay, saveNotice } from './noticeSave.js';
import { useUi } from './context.jsx';
import { Btn, IconTrash, SpreadHint, TodoTitle } from './bits.jsx';
import { OriginMark } from './OriginMark.jsx';
import { ClayMark } from './ClayMark.jsx';
import { DetailSheet } from './DetailSheet.jsx';
import { TodoEditSheet } from './TodoEditSheet.jsx';
import { LockNote } from './SyncChip.jsx';
import { isClipped } from '../lib/detail.js';
import { isMinutes, minutesList, minutesTitle } from '../lib/minutes.js';
import { isMealNote } from '../lib/mealPaste.js';
import { isHomeworkNote } from '../lib/homework.js';
import { isWorkNote } from '../lib/work.js';
import { isEvalNote } from '../lib/evals.js';
import { FoldList, PagedList } from './PagedList.jsx';
import { minutesOf } from '../lib/minutesExtract.js';
import { chipSave, readEventChips } from '../lib/dateChips.js';
import { allStarts } from '../lib/periodLocal.js';
import { LiveEventChips } from './LiveEventChips.jsx';

export function Tasks() {
    const { data, clock, showToast, go } = useUi();
    const [title, setTitle] = useState('');
    const [chipOff, setChipOff] = useState([]);
    const [ampmFlip, setAmpmFlip] = useState([]);
    const [detail, setDetail] = useState(null);
    const [editing, setEditing] = useState(null);
    const [pri, setPri] = useState(2);
    const [sort, setSort] = useTodoSort();
    const toggle = (id, event) => toggleTodoFx(id, event, { showToast });
    const todos = joined(data, 'todos');
    const inbox = data.inbox || [];
    const allNotes = joined(data, 'notes');
    const meetingRows = minutesList(allNotes);
    const meetOf = (row) => minutesOf(row.id, meetingRows);
    const notes = allNotes.filter((row) => !isMinutes(row) && !isMealNote(row) && !isHomeworkNote(row) && !isWorkNote(row) && !isEvalNote(row));
    const meetings = allNotes.filter((row) => isMinutes(row) && !isHomeworkNote(row)).length;
    const follows = joinedRecords(data).filter((row) => row.follow);
    const end = addDaysYmd(startOfWeekMon(clock.ymd), 6);
    const split = splitTodos(todos, { today: clock.ymd, weekEnd: end, mode: sort });
    /* 빈 묶음은 '오늘'만 한 줄로 알리고, 이번 주·나중에는 할 일이 있을 때만 보입니다. */
    const groups = [['오늘', split.today], ['이번 주', split.week], ['나중에', split.later]].filter(([label, rows]) => label === '오늘' || rows.length);
    /* 임시보관함: 날짜가 지난 것은 따로 세어 한 번에 비울 수 있게 합니다. */
    const staleInbox = inbox.filter((row) => row.date && row.date < clock.ymd);
    /* 다시 볼 상담: 앞으로 볼 것과 지난 14일까지만 보이고, 더 지난 것은 접습니다. */
    const followLine = addDaysYmd(clock.ymd, -14);
    const soonFollows = follows.filter((row) => row.follow >= followLine).sort((a, b) => a.follow.localeCompare(b.follow));
    const oldFollows = follows.filter((row) => row.follow < followLine).sort((a, b) => b.follow.localeCompare(a.follow));
    const pinned = notes.filter((row) => row.pinned);
    const loose = notes.filter((row) => !row.pinned);
    const todoChipRead = title.trim()
        ? readEventChips(title, { now: new Date(), periods: allStarts(data.profile?.periodStarts), off: chipOff, ampmFlip, future: true })
        : null;
    return (
        <div>
            <form onSubmit={async (event) => {
                event.preventDefault();
                if (!title.trim()) return;
                const now = new Date();
                const periods = allStarts(data.profile?.periodStarts);
                const chip = readEventChips(title.trim(), { now, periods, off: chipOff, ampmFlip, future: true });
                const read = readTodoLine(title.trim(), now, clock.ymd);
                /* 칩 = 저장값(평점관 r4 P2-1): 날짜 칩을 뺐으면 글의 「내일」이 아니라 오늘로 두고, 제목은 칩 미리보기 그대로입니다. */
                const saved = chipSave(chip, chipOff, clock.ymd, ampmFlip);
                /* 할 일 칸은 칩이 곧 파서입니다(readTodoLine은 날짜·시각 낱말을 빼지 않음). 칩을 안 건드렸으면 칩이 읽은 값 그대로. */
                const due = saved?.date || chip.date || read.due;
                const row = { id: `todo-${Date.now()}`, title: saved?.title || (chip.changed && chip.title ? chip.title : read.title), done: false, due, pri, source: 'app' };
                if (chip.time) row.time = chip.time;
                const result = await saveTextItem('todos', row);
                if (result?.storageFailed) return;
                setTitle('');
                setPri(2);
                setChipOff([]);
                setAmpmFlip([]);
                showToast(result.sensitive ? '이 내용은 이 기기에만 남겨 둘게요.' : '할 일에 넣었어요.', true);
            }}>
                <div className="todo-add-row">
                    <input className="field" aria-label="할 일" placeholder="발라 두고 엔터" value={title} onChange={(event) => {
                        const next = event.target.value;
                        setTitle(next);
                        if (!next.trim()) { setChipOff([]); setAmpmFlip([]); }
                    }} />
                    <PriPicks value={pri} onPick={setPri} idBase="todo-add" />
                </div>
                {todoChipRead ? (
                    <LiveEventChips
                        chipRead={todoChipRead}
                        chipOff={chipOff}
                        ampmFlip={ampmFlip}
                        onToggleOff={(id) => setChipOff((prev) => (prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]))}
                        onToggleAmpm={(id) => setAmpmFlip((prev) => (prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]))}
                    />
                ) : null}
            </form>
            <FoldList
                id="inbox"
                title="임시보관함"
                rows={inbox}
                size={4}
                note={staleInbox.length ? `날짜 지난 것 ${staleInbox.length}개` : '넣을지 정해 주세요'}
                open={inbox.length > 0 && inbox.length <= 2 && !staleInbox.length}
                tools={staleInbox.length > 0 ? (
                    <div className="fold-list-tools">
                        <Btn className="chip" data-role="inbox-clear" onClick={async () => {
                            const result = await dropInboxMany(staleInbox.map((row) => row.id));
                            if (result?.storageFailed) return;
                            showToast(`날짜 지난 ${result.count}개를 비웠어요.`, true);
                        }}>날짜 지난 {staleInbox.length}개 비우기</Btn>
                    </div>
                ) : null}
                render={(row) => (
                    <article key={row.id} className="inbox-row todo-block">
                        <div className="todo-main">
                            <span className="todo-title">{row.kind} · {row.title}</span>
                            {row.date || row.time ? <span className="inbox-when num">{[row.date ? dueLabel(row.date, clock.ymd) : '', row.time].filter(Boolean).join(' ')}</span> : <span className="inbox-when">날짜 없음</span>}
                        </div>
                        <Btn className="chip" onClick={async () => {
                            const result = await promoteInbox(row.id);
                            if (result?.storageFailed) return;
                            showToast(result.ok ? '확정했어요.' : (result.message || '확정하지 못했어요.'), Boolean(result.ok));
                        }}>확정하기</Btn>
                        <Btn className="icon-btn" aria-label="임시보관함에서 지우기" onClick={async () => {
                            const failed = await dropInbox(row.id);
                            if (!failed?.storageFailed) showToast('임시보관함에서 지웠어요.', true);
                        }}><IconTrash /></Btn>
                    </article>
                )}
            />
            {!todos.length && !notes.length && !inbox.length && (
                <div>
                    <ClayMark />
                    <SpreadHint center />
                </div>
            )}
            {todos.some((row) => row.localOnly) && <LockNote style={{ marginTop: 16, marginBottom: 0 }} />}
            {todos.length > 0 && (
                <div className="todo-tools">
                    <SortToggle sort={sort} onPick={setSort} />
                    <GoalMeter goals={data.goals} todos={todos} today={clock.ymd} />
                </div>
            )}
            {groups.map(([label, rows]) => (
                <section key={label} style={{ marginTop: 16 }}>
                    <h3 style={{ marginBottom: 8 }}>{label}</h3>
                    {!rows.length && <p className="muted">{split.past.length ? '남은 할 일이 없어요.' : '없어요.'}</p>}
                    <PagedList rows={rows} size={8} label={`${label} 할 일`} render={(row) => (
                        <article key={row.id} className="todo-block">
                            <div className="todo-line">
                                <Btn className="todo-check" data-todo-check={row.id} aria-label={row.done ? `다시 남기기: ${row.title}` : `끝냄 표시: ${row.title}`} aria-pressed={Boolean(row.done)} onClick={(event) => toggle(row.id, event)}>
                                    <span aria-hidden="true">{row.done ? '☑' : '☐'}</span>
                                </Btn>
                                <Btn className="todo-main" data-todo-title="1" onClick={(event) => {
                                    /* 잘린 제목은 자세히 보기, 다 보이는 제목은 예전처럼 끝냄 표시. 체크 칸은 늘 끝냄 표시입니다. */
                                    const title = event.currentTarget.querySelector('.todo-title');
                                    if (isClipped(title)) setDetail(row);
                                    else toggle(row.id, { currentTarget: event.currentTarget.parentElement?.querySelector('.todo-check') || event.currentTarget });
                                }}>
                                    <PriMark row={row} />
                                    <TodoTitle className="todo-title" lead={row.localOnly ? '🔒 ' : ''} mark={<OriginMark row={row} title={meetOf(row) ? minutesTitle(meetOf(row)) : ''} minutesId={meetOf(row)?.id} />} title={row.title} />
                                    {row.due ? <span className="todo-due num" data-tone={dueTone(row.due, clock.ymd, row.done) || undefined}>{dueLabel(row.due, clock.ymd)}{row.time ? ` ${row.time}` : ''}</span> : null}
                                </Btn>
                                <Btn className="icon-btn todo-edit-btn" aria-label="할 일 고치기" data-todo-edit="1" onClick={() => setEditing(row)}><span aria-hidden="true">✎</span></Btn>
                                <Btn className="icon-btn todo-del-btn" aria-label="할 일 지우기" onClick={async () => {
                                    const failed = await removeItem('todos', row.id);
                                    if (!failed?.storageFailed) showToast('할 일을 지웠어요.', true);
                                }}><IconTrash /></Btn>
                            </div>
                            {row.of ? <p className="num" style={{ margin: '4px 0' }}>{row.of}명 중 {row.got}명 · 안 낸 친구 {row.pendingNos?.length || 0}명</p> : null}
                            {(row.pendingNos || []).length > 0 && (
                                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                                    {(row.pendingNos || []).map((no) => {
                                        const student = data.students.find((item) => item.no === no);
                                        return <Btn key={no} className="chip" onClick={() => receiveOne(row.id, no)}>{no} {student?.name || ''} 받음</Btn>;
                                    })}
                                </div>
                            )}
                        </article>
                    )} />
                </section>
            ))}
            <FoldList
                id="todo-past"
                title="지난 할 일"
                rows={split.past}
                size={8}
                note="끝낸 것"
                tools={(
                    <div className="fold-list-tools">
                        <Btn className="chip" data-role="todo-past-clear" onClick={async () => {
                            if (!window.confirm(`끝낸 지난 할 일 ${split.past.length}개를 모두 지울까요? 바로 뒤에는 되돌리기로 살릴 수 있어요.`)) return;
                            const result = await removeTodos(split.past.map((row) => row.id));
                            if (!result?.storageFailed) showToast(`지난 할 일 ${result.count}개를 지웠어요.`, true);
                        }}>모두 지우기</Btn>
                    </div>
                )}
                render={(row) => (
                    <div key={row.id} className="past-todo">
                        <Btn className="todo-check" aria-label={`다시 남기기: ${row.title}`} aria-pressed="true" onClick={(event) => toggle(row.id, event)}><span aria-hidden="true">☑</span></Btn>
                        <Btn className="past-todo-main" onClick={() => setDetail(row)}><span className="clip-two">{row.localOnly ? '🔒 ' : ''}{row.title}</span></Btn>
                        <span className="num muted">{shortDay(row.doneOn || row.due)}</span>
                    </div>
                )}
            />
            {soonFollows.length > 0 && (
                <section className="follow-list" aria-label="다시 볼 상담">
                    <h3>다시 볼 상담</h3>
                    <PagedList rows={soonFollows} size={3} label="다시 볼 상담" render={(row) => <FollowRow key={row.id} row={row} data={data} go={go} />} />
                </section>
            )}
            <FoldList id="follow-past" title="지난 다시 볼 상담" rows={oldFollows} size={4} render={(row) => <FollowRow key={row.id} row={row} data={data} go={go} />} />
            <h3>메모</h3>
            <NoteBox />
            <PagedList rows={pinned} size={4} label="고정한 메모" render={(row) => <NoteRow key={row.id} row={row} showToast={showToast} />} />
            {/* 고정하지 않은 메모: 두 개까지는 바로 보이고, 더 쌓이면 접힙니다. */}
            {loose.length <= 2 ? loose.map((row) => <NoteRow key={row.id} row={row} showToast={showToast} />)
                : <FoldList id="notes" title="지난 메모" rows={loose} size={5} render={(row) => <NoteRow key={row.id} row={row} showToast={showToast} />} />}
            <p className="minutes-link-row">
                <span className="muted">{meetings ? `회의록 ${meetings}개는 회의록 화면에 있어요.` : '여러 줄 회의록은 회의록 화면에서 적어요.'}</span>
                <Btn className="chip" onClick={() => go('#/minutes')}>회의록 열기</Btn>
            </p>
            {!notes.length && <p className="muted">고정해 두고 싶은 메모가 있으면 여기에 남겨요.</p>}
            {detail && <DetailSheet kind="todo" row={todos.find((item) => item.id === detail.id) || detail} onClose={() => setDetail(null)} onToggle={(event) => toggle(detail.id, event)} onEdit={() => { setEditing(todos.find((item) => item.id === detail.id) || detail); setDetail(null); }} />}
            {editing && <TodoEditSheet row={todos.find((item) => item.id === editing.id) || editing} onClose={() => setEditing(null)} />}
        </div>
    );
}

function shortDay(ymd) {
    return /^\d{4}-\d{2}-\d{2}$/.test(ymd || '') ? `${Number(ymd.slice(5, 7))}/${Number(ymd.slice(8))}` : '';
}

/** 다시 볼 상담 한 줄: 날짜·이름·내용 한 줄. 누르면 그 학생 기록으로 갑니다. */
function FollowRow({ row, data, go }) {
    const student = data.students.find((item) => item.id === row.sid);
    return (
        <Btn className="past-todo-main follow-row" onClick={() => (student ? go(`#/students/${student.no}`) : undefined)}>
            <span className="num">{shortDay(row.follow)}</span>
            <strong>{student?.name || '학생 미정'}</strong>
            <span className="clip-two">{row.text}</span>
        </Btn>
    );
}

/** 메모 한 장. 긴 글은 세 줄까지만 보이고, 누르면 다 펼칩니다. */
function NoteRow({ row, showToast }) {
    const [open, setOpen] = useState(false);
    return (
        <article className="solid-card note-row" data-note-pin={row.pinned ? '1' : undefined}>
            <Btn className={open ? 'note-text' : 'note-text is-short'} aria-expanded={open ? 'true' : 'false'} onClick={() => setOpen((v) => !v)}>
                <span>{row.localOnly ? '🔒 ' : ''}{row.pinned ? '📌 ' : ''}{row.text}</span>
            </Btn>
            <Btn className="icon-btn" aria-label="메모 지우기" onClick={async () => {
                // 할 일 지우기와 같이 바로 지우고, 알림의 '되돌리기'로 되살릴 수 있어요.
                const failed = await removeItem('notes', row.id);
                if (!failed?.storageFailed) showToast('메모를 지웠어요.', true);
            }}><IconTrash /></Btn>
        </article>
    );
}

function NoteBox() {
    const { data, showToast } = useUi();
    const [text, setText] = useState('');
    const [chipOff, setChipOff] = useState([]);
    const [ampmFlip, setAmpmFlip] = useState([]);
    const chipRead = text.trim()
        ? readEventChips(text, { now: new Date(), periods: allStarts(data.profile?.periodStarts), off: chipOff, ampmFlip })
        : null;
    return (
        <form style={{ marginBottom: 12 }} onSubmit={async (event) => {
            event.preventDefault();
            if (!text.trim()) return;
            const chip = chipRead;
            const row = { id: `note-${Date.now()}`, text: text.trim(), date: chip?.date || '', pinned: true, source: 'app' };
            const result = await saveTextItem('notes', row);
            if (result?.storageFailed) return;
            setText('');
            setChipOff([]);
            setAmpmFlip([]);
            showToast(result.sensitive ? '이 내용은 이 기기에만 남겨 둘게요.' : '메모로 남겼어요.', true);
        }}>
            <textarea className="field" rows={3} aria-label="메모" placeholder="여기에 발라 둘 말" value={text} onChange={(event) => {
                const next = event.target.value;
                setText(next);
                if (!next.trim()) { setChipOff([]); setAmpmFlip([]); }
            }} />
            {chipRead ? (
                <LiveEventChips
                    chipRead={chipRead}
                    /* 메모는 글 전체와 날짜만 저장합니다(시각은 저장하지 않음). */
                    saved={[{ title: text.trim(), date: chipRead.date || '' }]}
                    dateOnly
                    chipOff={chipOff}
                    ampmFlip={ampmFlip}
                    onToggleOff={(id) => setChipOff((prev) => (prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]))}
                    onToggleAmpm={(id) => setAmpmFlip((prev) => (prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]))}
                />
            ) : null}
            <Btn className="primary-btn block" style={{ marginTop: 8 }} onClick={(event) => event.currentTarget.form?.requestSubmit()}>메모 남기기</Btn>
        </form>
    );
}

// 알림장 저장이 막혔을 때 띄울 안내. 공용 안내("원래대로 돌려 두었어요")는 입력칸 글까지 되돌린 것처럼 읽혀서, 알림장 화면에서는 무엇을 못 했고 무엇이 그대로인지 말해 줍니다.
function noticeFailMessage(result, what, kept) {
    const full = result?.message === storageIssueMessage({ name: 'QuotaExceededError' });
    return `${full ? '저장 공간이 가득 차서 ' : ''}알림장을 ${what} 못했어요. ${kept}`;
}

// 열려 있는 알림장 화면의 날짜·입력칸 글·DB 글과 되돌린 글을 보여 줄 함수. 화면을 떠나면 비웁니다.
const liveNotice = { current: null };

export function Notice() {
    const { data, clock, route, showToast, go } = useUi();
    const date = route.params.date || addDaysYmd(clock.ymd, 1);
    const notices = joined(data, 'notices');
    // 그 날 행이 둘(비운 클라우드 행 + 이 기기 민감 행)이면 글이 있는 행을 먼저 보여 줍니다. 저장 위치 고르기와 같은 함수예요.
    const current = pickNotice(notices, date);
    const dbText = current?.text || '';
    // 저장하지 않고 다른 날로 갔다가 돌아오면, 이 기기에 남겨 둔 쓰던 글을 되살립니다.
    const draftKey = textDraftKey('notice', date);
    const [opened] = useState(() => startText(takeTextDraft(draftKey), dbText));
    const [text, setText] = useState(opened.text);
    const [synced, setSynced] = useState(dbText);
    const [saving, setSaving] = useState(false);
    // 쓰던 글을 남긴 채 되돌렸을 때 입력칸 위에 보여 줄 되돌린 글
    const [restored, setRestored] = useState('');
    const busy = useRef(false);
    const others = notices.filter((row) => row.date !== date && String(row.text || '').trim()).sort((a, b) => String(b.date).localeCompare(String(a.date)));
    const events = joined(data, 'events').filter((row) => row.date === date);

    useEffect(() => {
        // 되돌리기 안내가 지금 입력칸에 쓰던 글이 있는지 알 수 있게, 열려 있는 알림장 화면의 상태를 적어 둡니다.
        liveNotice.current = { date, text, synced, showRestored: setRestored };
    });
    useEffect(() => () => { liveNotice.current = null; }, []);

    // 쓰던 글 임시 저장(출결 사유 시트와 같은 방식): 입력하면 0.3초 뒤, 앱을 숨기거나 화면을 떠날 때는 바로 이 기기에 남깁니다.
    // 저장한 글과 같아지면 임시본은 지웁니다. '저장'을 눌러야 알림장이 됩니다.
    const draftLive = useRef({ text, dbText });
    draftLive.current = { text, dbText };
    function keepDraft() {
        keepTextDraft(draftKey, draftLive.current.text, draftLive.current.dbText);
    }
    useEffect(() => {
        const timer = setTimeout(keepDraft, 300);
        return () => clearTimeout(timer);
    }, [text, dbText]); // eslint-disable-line react-hooks/exhaustive-deps
    useEffect(() => {
        // 앱 전체 처리보다 먼저 돌도록 capture로 겁니다. localStorage라 앱이 닫히는 순간에도 바로 남습니다.
        const onHide = () => { if (document.visibilityState === 'hidden') keepDraft(); };
        document.addEventListener('visibilitychange', onHide, true);
        window.addEventListener('pagehide', keepDraft, true);
        return () => {
            document.removeEventListener('visibilitychange', onHide, true);
            window.removeEventListener('pagehide', keepDraft, true);
            keepDraft();
        };
    }, []); // eslint-disable-line react-hooks/exhaustive-deps
    useEffect(() => {
        if (opened.restored) showToast('저장하지 않은 알림장 글을 불러왔어요. 저장을 눌러야 남아요.');
    }, []); // eslint-disable-line react-hooks/exhaustive-deps

    const unsaved = Boolean(text.trim()) && text !== dbText;
    // 다른 날로 갈 때: 쓰던 글은 지우지 않고 이 기기에 임시로 남긴 뒤 옮깁니다.
    function moveTo(hash) {
        const kept = unsaved;
        keepDraft();
        go(hash);
        if (kept) showToast('쓰던 알림장은 이 기기에 임시로 남겨 두었어요. 그 날로 돌아오면 다시 보여요.');
    }

    useEffect(() => {
        // DB 글이 바뀌면(되돌리기·다른 기기) 입력칸이 예전 DB 글 그대로이거나 비어 있을(공백만 포함) 때만 새 글로 채웁니다.
        // 저장하는 동안에는 입력칸을 그대로 두고, 저장이 끝난 뒤 한 번만 맞춥니다. 저장에 실패해 DB가 원래대로 돌아가도 쓰던 글이 사라지지 않아요.
        if (saving || dbText === synced) return;
        setText((prev) => prev === synced || !prev.trim() ? dbText : prev);
        setSynced(dbText);
    }, [dbText, saving]);

    async function save(next) {
        if (busy.current) return;
        busy.current = true;
        setSaving(true);
        try {
            await saveOnce(next);
        } finally {
            busy.current = false;
            setSaving(false);
        }
    }

    async function saveOnce(next) {
        if (!next.trim()) {
            if (!current?.text?.trim()) { showToast('적은 내용이 없어서 저장하지 않았어요.'); return; }
            // 그 날 글이 여러 줄(클라우드 옛 글 + 이 기기 민감 글)이어도 함께 비우고 함께 되돌립니다.
            const cleared = await clearNoticeDay(date);
            if (cleared?.storageFailed) { showToast(noticeFailMessage(cleared, '비우지', '저장해 둔 글은 그대로 있어요.')); return; }
            showToast('이 날 알림장을 비웠어요.', false, {
                label: '되돌리기',
                onClick: async () => {
                    const live = liveNotice.current;
                    const typing = Boolean(live && live.date === date && live.text.trim() && live.text !== live.synced);
                    const result = await restoreNoticeDay(cleared.before);
                    if (result?.storageFailed) { showToast(noticeFailMessage(result, '되돌리지', typing ? '쓰던 글은 그대로 있어요.' : '지금은 비어 있어요.')); return; }
                    if (typing) live.showRestored(pickNotice(cleared.before, date)?.text || '');
                    showToast(typing ? '알림장을 되돌렸어요. 쓰던 글은 그대로 두었어요.' : '알림장을 되돌렸어요.');
                },
            });
            return;
        }
        const result = await saveNotice(date, next);
        if (result?.storageFailed) { showToast(noticeFailMessage(result, '저장하지', '쓰던 글은 그대로 있어요.')); return; }
        // 저장한 글 기준으로 임시본을 다시 봅니다. 저장하는 동안 더 쓴 글이 없으면 임시본은 지워집니다.
        keepTextDraft(draftKey, draftLive.current.text, next);
        showToast(result.sensitive ? '이 내용은 이 기기에만 남겨 둘게요.' : '알림장을 저장했어요.', true);
    }

    return (
        <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <Btn className="icon-btn" aria-label="이전 날" onClick={() => moveTo(`#/notice/${addDaysYmd(date, -1)}`)}>‹</Btn>
                <strong>{date === addDaysYmd(clock.ymd, 1) ? '내일' : date}</strong>
                <Btn className="icon-btn" aria-label="다음 날" onClick={() => moveTo(`#/notice/${addDaysYmd(date, 1)}`)}>›</Btn>
            </div>
            {restored && restored === dbText && text.trim() && text !== dbText && (
                <div className="glass" role="group" aria-label="되돌린 글" style={{ marginTop: 12, padding: 12, display: 'flex', gap: 10, alignItems: 'center' }}>
                    <div style={{ flex: 1, minWidth: 0 }}>
                        <span className="muted" style={{ display: 'block', fontSize: 13 }}>되돌린 글이에요. 저장하면 지금 쓰는 글로 바뀌어요.</span>
                        <span className="restored-note" style={{ display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden', fontSize: 14, wordBreak: 'break-all' }}>{restored}</span>
                    </div>
                    <Btn className="chip" style={{ flexShrink: 0 }} onClick={() => { setText(dbText); setRestored(''); }}>되돌린 글 불러오기</Btn>
                </div>
            )}
            <textarea className="field" rows={8} aria-label="알림장" style={{ marginTop: 12 }} value={text} onChange={(event) => setText(event.target.value)} placeholder="내일 알림장을 적어 주세요" />
            {unsaved && (
                <p className="muted" data-role="notice-unsaved" style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', margin: '6px 0 0', fontSize: 13 }}>
                    <span style={{ flex: 1, minWidth: 0 }}>아직 저장하지 않은 글이에요. 다른 날로 가도 이 기기에 임시로 남아요.</span>
                    <Btn className="chip" onClick={() => {
                        if (!window.confirm('쓰던 글을 버리고 저장해 둔 글로 되돌릴까요?')) return;
                        dropTextDraft(draftKey);
                        setText(dbText);
                        setRestored('');
                    }}>쓰던 글 버리기</Btn>
                </p>
            )}
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 8 }}>
                <Btn className="chip" onClick={() => {
                    if (!events.length) { showToast('그 날 일정이 없어요.'); return; }
                    const block = events.map((row) => `· ${row.endTime ? `${eventClock(row)} ` : ''}${row.title}${row.memo ? ` (${row.memo})` : ''}`).join('\n');
                    setText((prev) => prev ? `${prev}\n${block}` : block);
                }}>그날 일정 넣기</Btn>
                <Btn className="chip" onClick={async () => {
                    try {
                        await navigator.clipboard.writeText(text);
                        showToast('복사했어요. 다른 앱에 붙여 넣으면 돼요.');
                    } catch {
                        showToast('복사하지 못했어요. 글을 선택해 주세요.');
                    }
                }}>복사</Btn>
                <Btn className="primary-btn fit-btn" style={{ marginLeft: 'auto' }} disabled={saving} aria-busy={saving} onClick={() => save(text)}>저장</Btn>
            </div>
            <h3>지난 알림장</h3>
            <PagedList rows={others} size={4} label="지난 알림장" render={(row) => (
                <Btn key={row.id} block className="glass notice-past" onClick={() => moveTo(`#/notice/${row.date}`)}>
                    <strong className="num">{formatKoDate(row.date, { today: clock.ymd })}</strong>
                    <span className="muted clip-two">{String(row.text || '').replace(/\n+/g, ' · ')}</span>
                </Btn>
            )} />
            {!others.length && <p className="muted">{current?.text?.trim() ? '이 날 알림장은 저장해 두었어요. 다른 날 알림장을 저장하면 여기에 모여요.' : '아직 지난 알림장이 없어요. 저장하면 여기에 모여요.'}</p>}
        </div>
    );
}
