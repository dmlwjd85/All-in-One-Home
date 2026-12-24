import { useEffect, useState } from 'react';
import { addDaysYmd, dayKeyFromYmd, dueLabel, eventClock, startOfWeekMon, weekdayKo } from '../lib/date.js';
import { iraParticle, restInfo } from '../lib/daymark.js';
import { periodStatus, workTimer } from '../lib/period.js';
import { joined, joinedRecords } from '../lib/db.js';
import { toggleTodoFx } from './doneFx.js';
import { visibleGoogleEvents } from '../lib/gcalCore.js';
import { useUi } from './context.jsx';
import { useGcal } from './useGcal.js';
import { splitConflict } from '../lib/conflict.js';
import { Btn, Motto, Symbol, TodoTitle, studentName } from './bits.jsx';
import { OriginMark } from './OriginMark.jsx';
import { plainMemo } from '../lib/origin.js';
import { ClayMark } from './ClayMark.jsx';
import { ReasonSheet } from './Attend.jsx';
import { allLengths, allStarts, isLocked, lastPeriod, skipPeriods, withUsedCount, workCardOff } from '../lib/periodLocal.js';
import { DEMO_WORK } from '../lib/demo.js';
import { usePeriodLocal } from './usePeriodLocal.js';
import { WorkSetup, WorkTimer, useLeave, useWorkClock, wantsFast } from './WorkTimer.jsx';
import { DetailSheet } from './DetailSheet.jsx';
import { TodoEditSheet } from './TodoEditSheet.jsx';
import { tableForDateWithLocal } from '../lib/semester.js';
import { recentSummary } from '../lib/foldSummary.js';
import { FoldCard } from './Fold.jsx';
import { MealButton, MealCard } from './MealCard.jsx';
import { AllergyBanner } from './StudentCard.jsx';
import { pickHomeTip } from '../lib/homeTips.js';
import { StorageNotice } from './StorageNotice.jsx';
import { HomeLinks } from './EduLinks.jsx';
import { YearStartNotice } from './YearStart.jsx';
import { WorkHomeCard } from './WorkHome.jsx';
import { splitTodos } from '../lib/todoAchieve.js';

export function Home() {
    const { data, go, showToast } = useUi();
    const [attendStudent, setAttendStudent] = useState(null);
    /* 홈 문구와 퇴근 타이머가 같은 시계를 씁니다. */
    const [fast, setFast] = useState(false);
    const clock = useWorkClock(fast);
    const day = dayKeyFromYmd(clock.ymd);
    const saved = withUsedCount(data.timetable, usePeriodLocal());
    /* 데모에서는 출퇴근 시각을 채워 타이머를 보여 줍니다. 이 기기 설정에는 쓰지 않습니다. */
    const local = data.profile.demo && !saved.workStart && !saved.workEnd ? { ...saved, ...DEMO_WORK } : saved;
    const leave = useLeave(clock.ymd);
    const table = tableForDateWithLocal(data, clock.ymd, local);
    const labels = Array.from({ length: local.count }, (_, index) => table[`p${index + 1}`] || '');
    const period = periodStatus(clock.hm, allStarts(data.profile.periodStarts, local), labels, {
        last: lastPeriod(table, local, day),
        skip: skipPeriods(table, local, day),
        lengths: allLengths(local),
        workStart: local.workStart,
        workEnd: leave || local.workEnd,
        endLabel: leave ? '조퇴' : '퇴근',
    });
    const [detail, setDetail] = useState(null);
    const [editTodo, setEditTodo] = useState(null);
    const marks = data.attendance.filter((row) => row.date === clock.ymd);
    const checked = data.profile.checkedDates.includes(clock.ymd);
    /* 지금 명단 인원이 먼저입니다(클라우드 프로필의 반 인원은 50명까지만 올라감). */
    const count = data.students.length || data.profile.classSize;
    const todos = joined(data, 'todos');
    const left = todos.filter((row) => !row.done).length;
    /* 오늘 할 일 카드: 골라 주셔야 하는 충돌 사본이 맨 앞, 그다음 못 끝낸 것부터 마감이 가까운 차례로, 그다음 오늘 끝낸 것. 지난 것은 넣지 않습니다. */
    const split = splitTodos(todos, { today: clock.ymd, weekEnd: '9999-12-31' });
    const waiting = [...split.today, ...split.week].filter((row) => !row.done);
    const clash = (row) => splitConflict(row.title).conflict;
    const todoShow = [...waiting.filter(clash), ...waiting.filter((row) => !clash(row)), ...split.today.filter((row) => row.done)];
    /* 홈 안내 한 줄(PR #60): 날짜마다 돌고, 출결 전·할 일·시간대·요일에 맞춰 고릅니다. */
    const weekday = new Date(`${clock.ymd}T00:00:00Z`).getUTCDay();
    const tip = pickHomeTip({ ymd: clock.ymd, hm: clock.hm, checked, left, weekday });
    const restTip = pickHomeTip({ ymd: clock.ymd, hm: clock.hm, checked, left, weekday, off: true });
    const weekStart = startOfWeekMon(clock.ymd);
    const weekEnd = addDaysYmd(weekStart, 6);
    const gcal = useGcal();
    const events = joined(data, 'events').filter((row) => {
        const end = row.end && row.end >= row.date ? row.end : row.date;
        return row.date <= weekEnd && end >= weekStart;
    });
    const googleWeek = visibleGoogleEvents(gcal, data.auth?.uid).filter((row) => {
        const end = row.end && row.end >= row.date ? row.end : row.date;
        return row.date <= weekEnd && end >= weekStart;
    }).slice(0, 2);
    const feed = [
        ...joinedRecords(data).map((row) => ({ id: row.id, at: row.at || row.date, title: `${data.students.find((item) => item.id === row.sid)?.no || ''} ${studentName(data.students, row.sid)} · ${row.kind}`.trim(), text: row.text, emoji: '👀' })),
        ...joined(data, 'notices').filter((row) => String(row.text || '').trim()).map((row) => ({ id: row.id, at: row.at || row.date, title: row.date === addDaysYmd(clock.ymd, 1) ? '내일 알림장' : '알림장', text: row.text, emoji: '📢' })),
    ].sort((a, b) => String(b.at).localeCompare(String(a.at))).slice(0, 2);
    const birthdays = data.students.filter((row) => row.birthday && row.birthday === clock.ymd.slice(5));
    const follows = joinedRecords(data).filter((row) => row.follow === clock.ymd);
    const todayRest = restInfo(clock.ymd, joined(data, 'events'));
    const timer = !todayRest.off && (local.workEnd || leave) ? <WorkTimer ymd={clock.ymd} local={local} leave={leave} showToast={showToast} now={clock} /> : null;
    const timerNow = workTimer(clock.sec, { workStart: local.workStart, workEnd: local.workEnd, leave });
    /* 출퇴근 시각이 없으면 타이머 자리에 한 줄 안내 띠를 둡니다. 타이머가 실제로 보이는 날(출근만 정하고 조퇴한 날), 쉬는 날, '다음에'를 누른 뒤에는 숨깁니다. */
    const setup = !(timer && timerNow.show) && !todayRest.off && !(local.workStart && local.workEnd) && !workCardOff() ? <WorkSetup local={local} showToast={showToast} now={clock} /> : null;
    const wantFast = Boolean(timer) && wantsFast(timerNow);
    useEffect(() => { if (wantFast !== fast) setFast(wantFast); }, [wantFast, fast]);
    /* 빈 교시는 빼고, 잠긴 교시는 잠김으로 보여 줍니다. 과목이 하나도 없으면 교시 칸만 보여 줍니다. */
    const slots = labels.map((label, index) => ({ index, label, locked: isLocked(local, day, index + 1) }));
    const strip = slots.some((slot) => slot.label) ? slots.filter((slot) => slot.label) : slots;

    /* 접힌 카드에 보일 한 줄 요약 */
    const sumTime = todayRest.off ? '오늘은 수업이 없어요' : (strip.filter((slot) => slot.label).map((slot) => slot.label).join(' · ') || `${local.count}교시`);
    const sumTodo = todos.length ? <TodoTitle className="fold-sum-todo" lead={`${left}개 남음 · `} title={todoShow[0]?.title || '모두 끝냈어요'} /> : '오늘 발라 둔 할 일이 없어요';
    const sumEvent = events.length || googleWeek.length
        ? `${events[0] ? `${weekdayKo(events[0].date)} ${Number(events[0].date.slice(5, 7))}/${Number(events[0].date.slice(8))} ${events[0].title}` : googleWeek[0].title}${events.length + googleWeek.length > 1 ? ` 외 ${events.length + googleWeek.length - 1}` : ''}`
        : '이번 주 일정은 아직 없어요';
    const sumRecent = recentSummary(feed[0]);

    /* 오늘 시간표 카드. 타이머·안내 띠가 있으면 폰에서 그 위로 올립니다. */
    const timeCard = (
        <FoldCard id="time" className="home-time" title="오늘 시간표" summary={sumTime} action={<Btn onClick={() => go(`#/schedule/week/${clock.ymd}`)} style={{ color: 'var(--accent)', fontWeight: 800 }}>일정 보기</Btn>}>
            <div className="fold-hide" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <h3 style={{ margin: 0, fontSize: 16 }}>오늘 시간표</h3>
                <Btn onClick={() => go(`#/schedule/week/${clock.ymd}`)} style={{ color: 'var(--accent)', fontWeight: 800 }}>일정 보기</Btn>
            </div>
            {todayRest.off ? (
                <div className="day-rest rest-banner" style={{ marginTop: 10 }}>
                    <strong className="day-rest-mark">휴일</strong>
                    <span>{todayRest.label === '휴일' ? '오늘은 수업이 없어요.' : '시간표는 오늘 없어요.'}</span>
                </div>
            ) : (
                <div className="period-row" style={{ marginTop: 10, gridTemplateColumns: `repeat(${strip.length > 6 ? Math.ceil(strip.length / 2) : strip.length}, minmax(0, 1fr))` }}>
                    {strip.map(({ index, label, locked }) => {
                        const on = period.index === index;
                        const specialist = table[`s${index + 1}`];
                        return (
                            <Btn key={index} className={on ? 'block neo-in' : 'block neo'} aria-label={locked ? `${index + 1}교시 ${label} 잠김`.replace(/\s+/g, ' ') : undefined} onClick={() => go('#/schedule')} style={{ minHeight: 64, fontWeight: 500, fontSize: 13 }}>
                                <span style={{ display: 'grid' }}>
                                    <span style={{ color: on ? 'var(--accent)' : (locked ? 'var(--ink-sub)' : 'var(--ink)') }}>{locked ? `🔒 ${label || '잠김'}` : (label || `${index + 1}교시`)}</span>
                                    {(label || locked) && <span style={{ fontWeight: 500, fontSize: 11, color: 'var(--ink-sub)' }}>{index + 1}교시{locked ? ' 잠김' : (specialist ? ` ${specialist}` : '')}</span>}
                                </span>
                            </Btn>
                        );
                    })}
                </div>
            )}
        </FoldCard>
    );
    const lead = Boolean(timer || setup);
    return (
        <>
        {/* G1 시안 B: 자료 저장·보호 안내는 오늘 화면 맨 위 접는 카드입니다(칸 배치 grid 밖). */}
        <StorageNotice />
        <YearStartNotice />
        <AllergyBanner />
        <div className={timer || setup ? 'home-grid has-leave' : 'home-grid'}>
            <section className="hero home-hero">
                {todayRest.off ? (
                    <>
                        <div className="hero-head">
                            <span className="hero-kicker">오늘은 수업이 없어요</span>
                            <div className="hero-actions">
                                <Btn className="hero-action" onClick={() => go(`#/attend/${clock.ymd}`)}>출결 보기</Btn>
                                <Btn className="hero-action" onClick={() => go('#/homework')}>과제 체크</Btn>
                                <MealButton className="hero-action" notes={joined(data, 'notes')} today={clock.ymd} />
                            </div>
                        </div>
                        <h2 className="title-font font-display" style={{ fontSize: 26, lineHeight: '34px', margin: '14px 0 8px' }}>{todayRest.label === '휴일' ? '휴일' : todayRest.label}</h2>
                        {/* 주말·휴일에는 설명 대신 쉬는 날 팁을 같은 자리에 보여 줍니다(카드 높이는 예전과 같게). */}
                        {todayRest.label === '휴일' ? null : <p style={{ margin: '0 0 8px', fontWeight: 700 }}>{`${todayRest.label}${iraParticle(todayRest.label)} 수업과 출결 대신 쉽니다.`}</p>}
                        <div className="home-tip-row">
                            <span className="home-tip" data-home-tip={restTip.group}>{todayRest.label === '휴일' ? restTip.text : ''}</span>
                            <Btn className="hero-pill home-todo-link" data-todo-link="1" aria-label={`할 일 ${left}개 남음, 할 일 목록 열기`} onClick={() => go('#/todo')}>할 일 {left}개 남음 ›</Btn>
                        </div>
                    </>
                ) : (
                    <>
                        <div className="hero-head">
                            <span className="hero-kicker">⏰ {period.text}</span>
                            <div className="hero-actions">
                                <Btn className="hero-action" onClick={() => go(`#/attend/${clock.ymd}`)}>{checked ? '출결 고치기' : '출결 하기'}</Btn>
                                <Btn className="hero-action" onClick={() => go('#/homework')}>과제 체크</Btn>
                                <MealButton className="hero-action" notes={joined(data, 'notes')} today={clock.ymd} />
                            </div>
                        </div>
                        <h2 className="title-font font-display" style={{ fontSize: 26, lineHeight: '34px', margin: '14px 0 8px' }}>{count ? `오늘 우리 반 ${count}명` : '우리 반 이름을 적어 주세요'}</h2>
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                            {marks.map((row) => {
                                const student = data.students.find((item) => item.id === row.sid);
                                if (!student) return null;
                                return (
                                    <Btn key={row.id} className="hero-pill" onClick={() => setAttendStudent(student)}>
                                        {student.no} {student.name} {row.status}{row.note ? `·${row.note}` : ''}
                                    </Btn>
                                );
                            })}
                            {!marks.length && checked && <span className="hero-pill">오늘은 모두 출석이에요</span>}
                        </div>
                        {birthdays.length > 0 && <p style={{ marginBottom: 0 }}>🎂 {birthdays.map((row) => row.name).join(', ')} 생일이에요</p>}
                        <div className="home-tip-row">
                            <span className="home-tip" data-home-tip={tip.group}>{tip.text}</span>
                            <Btn className="hero-pill home-todo-link" data-todo-link="1" aria-label={`할 일 ${left}개 남음, 할 일 목록 열기`} onClick={() => go('#/todo')}>할 일 {left}개 남음 ›</Btn>
                        </div>
                    </>
                )}
            </section>
            {/* 폰 첫 화면: 타이머나 안내 띠가 있으면 시간표를 그 위로 올려 6교시까지 보이게 합니다. 넓은 화면은 칸 자리가 정해져 있어 그대로입니다. */}
            {lead && timeCard}
            {timer}
            {setup}

            <section className="glass home-quick" style={{ padding: 14 }}>
                <div className="home-brand">
                    <Symbol />
                    <p className="title-font home-brand-name">쨈 교무수첩</p>
                    <Motto />
                </div>
                <h3 className="home-quick-title" style={{ margin: '0 0 6px', fontSize: 16 }}>생각나면 발라 두기</h3>
                <p className="muted" style={{ margin: 0 }}>생각난 한 줄을 가운데 쨈 버튼에 발라 두면 일정, 할 일, 학생 기록으로 나눠 드려요. 메시지·회의록은 쨈 버튼을 누른 뒤 붙여넣기로 넣어요.</p>
            </section>

            {!lead && timeCard}
            <MealCard notes={joined(data, 'notes')} today={clock.ymd} hidden={todayRest.off} />

            <FoldCard id="todo" className="home-todo" title={`오늘 할 일${left ? ` ${left}` : ``}`} summary={sumTodo} action={<Btn onClick={() => go('#/todo')} style={{ color: 'var(--accent)', fontWeight: 800 }}>모두 보기</Btn>}>
                <div className="fold-hide" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <h3 style={{ margin: 0, fontSize: 16 }}>오늘 할 일</h3>
                    <Btn onClick={() => go('#/todo')} style={{ color: 'var(--accent)', fontWeight: 800 }}>모두 보기</Btn>
                </div>
                <div style={{ display: 'grid', gap: 8, marginTop: 8 }}>
                    {todoShow.slice(0, 3).map((row) => (
                        <Btn key={row.id} className="home-line" data-home-todo="1" aria-label={`할 일 자세히: ${splitConflict(row.title).conflict ? `충돌 사본, ${splitConflict(row.title).title}` : row.title}`} onClick={() => setDetail({ kind: 'todo', id: row.id })}>
                            <TodoTitle className="home-line-text" lead={`${row.done ? '☑' : '☐'} `} mark={<OriginMark row={row} />} title={row.title} />
                            {row.of ? <span className="muted num" style={{ flex: 'none' }}>{row.of}명 중 {row.got}명</span> : <span className={`num${row.due ? ' todo-due' : ' muted'}`} style={{ flex: 'none' }}>{row.due ? dueLabel(row.due, clock.ymd) : ''}</span>}
                        </Btn>
                    ))}
                    {follows.map((row) => <p key={row.id} style={{ margin: 0 }}>다시 보기 · {studentName(data.students, row.sid) || '상담'}</p>)}
                    {!todoShow.length && <p className="muted" style={{ margin: 0 }}>{todos.length ? '남은 할 일이 없어요.' : '오늘 발라 둔 할 일이 없어요.'}</p>}
                    {(data.inbox || []).length > 0 && (
                        <Btn onClick={() => go('#/todo')} style={{ justifyContent: 'flex-start', minHeight: 44, fontWeight: 800 }}>임시보관함 {(data.inbox || []).length}개</Btn>
                    )}
                </div>
            </FoldCard>

            <FoldCard id="event" className="home-event" title="이번 주 학급 일정" summary={sumEvent} action={<Btn onClick={() => go(`#/schedule/week/${clock.ymd}`)} style={{ color: 'var(--accent)', fontWeight: 800 }}>한 주</Btn>}>
                <div className="fold-hide" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <h3 style={{ margin: 0, fontSize: 16 }}>이번 주 학급 일정</h3>
                    <Btn onClick={() => go(`#/schedule/week/${clock.ymd}`)} style={{ color: 'var(--accent)', fontWeight: 800 }}>한 주</Btn>
                </div>
                <div style={{ display: 'grid', gap: 10, marginTop: 8 }}>
                    {events.slice(0, 3).map((row) => (
                        <Btn key={row.id} className="home-event-line" data-home-event="1" aria-label={`일정 자세히: ${row.title}`} onClick={() => setDetail({ kind: 'event', id: row.id })}>
                            <strong className="clip2">{row.end && row.end > row.date ? `${Number(row.date.slice(5, 7))}/${Number(row.date.slice(8))}~${Number(row.end.slice(5, 7))}/${Number(row.end.slice(8))}` : `${weekdayKo(row.date)} ${Number(row.date.slice(5, 7))}/${Number(row.date.slice(8))}`} · {row.endTime ? `${eventClock(row)} ` : ''}{row.title}</strong>
                            {plainMemo(row.memo, row) && <p className="muted clip2" style={{ margin: '2px 0 0' }}>{plainMemo(row.memo, row)}</p>}
                        </Btn>
                    ))}
                    {googleWeek.map((row) => (
                        <div key={row.id} className="gcal-line">
                            <strong><span className="gcal-badge">구글</span>{weekdayKo(row.date)} {Number(row.date.slice(5, 7))}/{Number(row.date.slice(8))} · {row.title}</strong>
                            <p className="muted" style={{ margin: '2px 0 0' }}>보기만</p>
                        </div>
                    ))}
                    {!events.length && !googleWeek.length && <p className="muted" style={{ margin: 0 }}>이번 주 일정은 아직 없어요.</p>}
                </div>
            </FoldCard>

            <WorkHomeCard />

            <FoldCard id="recent" className="home-recent" title="최근에 발라 둔 것" summary={sumRecent}>
                <h3 className="fold-hide" style={{ margin: '0 0 8px', fontSize: 16 }}>최근에 발라 둔 것</h3>
                <div style={{ display: 'grid', gap: 10 }}>
                    {feed.map((row) => (
                        <div key={row.id} style={{ display: 'flex', gap: 10 }}>
                            <span aria-hidden="true">{row.emoji}</span>
                            <div>
                                <strong>{row.title}</strong>
                                <p className="muted" style={{ margin: 0 }}>{row.text}</p>
                            </div>
                        </div>
                    ))}
                    {!feed.length && (
                        <div>
                            <ClayMark />
                            <p className="muted" style={{ margin: 0, textAlign: 'center' }}>아직 기록이 없어요. 생각나면 발라 두면 누가기록에 쌓여요.</p>
                        </div>
                    )}
                </div>
            </FoldCard>
            {attendStudent && (
                <ReasonSheet
                    student={attendStudent}
                    mark={marks.find((row) => row.sid === attendStudent.id)}
                    date={clock.ymd}
                    onClose={() => setAttendStudent(null)}
                />
            )}
            {detail && (() => {
                const row = (detail.kind === 'todo' ? todos : events).find((item) => item.id === detail.id);
                if (!row) return null;
                return <DetailSheet kind={detail.kind} row={row} onClose={() => setDetail(null)} onToggle={detail.kind === 'todo' ? (event) => toggleTodoFx(row.id, event, { showToast }) : null} onEdit={detail.kind === 'todo' ? () => { setEditTodo(row); setDetail(null); } : null} />;
            })()}
            {editTodo && <TodoEditSheet row={todos.find((item) => item.id === editTodo.id) || editTodo} onClose={() => setEditTodo(null)} />}
        </div>
        {/* G1 시안 C: 좁은 화면에서만 보이는 교육 사이트 접는 블록. 넓은 화면은 왼쪽 메뉴 아래 묶음입니다. */}
        <StorageNotice place="end" />
        <HomeLinks />
        </>
    );
}
