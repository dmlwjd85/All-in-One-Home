import { useEffect, useState } from 'react';
import { isSensitiveText, SENSITIVE_HINT } from '../lib/sensitive.js';
import { joined, saveQuick, saveTextItem } from '../lib/db.js';
import { formatKoDate } from '../lib/date.js';
import { REPEAT_CHOICES, repeatDates } from '../lib/repeat.js';
import { MEET_KINDS } from '../lib/msgParse.js';
import { useUi } from './context.jsx';
import { Area, Btn, SpreadHint, TAGS } from './bits.jsx';
import { ChoiceGrid, DateGrid, NumberGrid, PeriodRow, TimeChips } from './pickers.jsx';
import { chipSave, readEventChips } from '../lib/dateChips.js';
import { allStarts } from '../lib/periodLocal.js';
import { LiveEventChips } from './LiveEventChips.jsx';
import { findStudentNames, linkedSids, whyLabel } from '../lib/nameLink.js';

const EVENT_OPTIONS = [
    { id: '학급', label: '학급' },
    { id: '학교', label: '학교' },
    { id: '휴일', label: '휴일' },
    { id: '내 일정', label: '내 일정' },
];

function stepsFor(flow) {
    if (flow.id === 'minutes') return ['meet', 'date', 'time', 'text'];
    const kind = flow.kind || '메모';
    if (['관찰', '상담', '칭찬', '보호자'].includes(kind)) return flow.no ? ['text'] : ['student', 'text'];
    if (kind === '할 일') return flow.date ? ['text'] : ['date', 'text'];
    if (kind === '일정') return flow.date ? ['eventKind', 'period', 'time', 'text'] : ['eventKind', 'date', 'period', 'time', 'text'];
    if (kind === '알림장') return flow.date ? ['text'] : ['date', 'text'];
    return ['text'];
}

export function FlowSheet({ flow, onClose }) {
    const { data, clock, showToast } = useUi();
    const steps = stepsFor(flow);
    const [step, setStep] = useState(0);
    const [no, setNo] = useState(flow.no || 0);
    const [date, setDate] = useState(flow.date || '');
    const [time, setTime] = useState('');
    const [period, setPeriod] = useState(0);
    const [eventKind, setEventKind] = useState('학급');
    const [repeat, setRepeat] = useState('');
    const [meetKind, setMeetKind] = useState('');
    const [text, setText] = useState('');
    const [chipOff, setChipOff] = useState([]);
    const [ampmFlip, setAmpmFlip] = useState([]);
    const [tags, setTags] = useState(() => (TAGS[flow.kind]?.[0] ? [TAGS[flow.kind][0]] : []));
    const [neis, setNeis] = useState(flow.kind === '관찰' || flow.kind === '칭찬' || !flow.kind);
    /* 본문에 나온 다른 학생 연결. { [학생 id]: true | false }. 이미 고른 학생(no)은 늘 연결돼 있습니다. */
    const [linkChoice, setLinkChoice] = useState({});
    const name = steps[step] || 'text';
    const kind = flow.kind || '메모';
    const student = data.students.find((row) => row.no === Number(no));
    const needsStudent = ['관찰', '상담', '칭찬', '보호자'].includes(kind);
    /* 일정·할 일: 입력 중 날짜·시각 칩을 바로 아래에 보여 줍니다(시안 A). */
    const chipKinds = kind === '일정' || kind === '할 일';
    /* 학생 기록이면 본문에서 다른 학생 이름을 찾아 칩으로 보여 줍니다. 고른 학생은 빼고 봅니다. */
    const linkHits = needsStudent && flow.id !== 'minutes' && text.trim()
        ? findStudentNames(text, data.students).filter((hit) => hit.sid !== student?.id)
        : [];
    const linkOn = (hit) => linkChoice[hit.sid] === true || (linkChoice[hit.sid] !== false && hit.auto);
    const chipRead = chipKinds && flow.id !== 'minutes' ? readEventChips(text, { now: new Date(), periods: allStarts(data.profile?.periodStarts), off: chipOff, ampmFlip, future: true }) : null;

    useEffect(() => {
        if (name === 'text') document.querySelector('[data-flow-text]')?.focus();
    }, [name]);

    function next() {
        setStep((value) => Math.min(steps.length - 1, value + 1));
    }

    async function save() {
        const body = text.trim();
        if (!body) {
            showToast('한 줄만 적어도 남길 수 있어요.');
            return;
        }
        if (flow.id === 'minutes') {
            const line = [meetKind, time, body].filter(Boolean).join(' ');
            const result = await saveTextItem('notes', {
                id: `meet-${Date.now()}`,
                text: line,
                date: date || clock.ymd,
                tags: ['회의', meetKind].filter(Boolean),
                pinned: false,
                source: 'app',
            });
            if (result?.storageFailed) return;
            showToast(result.sensitive ? '이 내용은 이 기기에만 남겨 둘게요. 회의록을 남겼어요.' : '회의록을 남겼어요.', true);
            onClose();
            return;
        }
        /* 칩 = 저장값(평점관 r4 P2-1): 날짜 칩을 뺐으면 고른 날(없으면 오늘)에 넣고 제목은 칩 미리보기 그대로입니다. */
        const saved = chipSave(chipRead, chipOff, date || clock.ymd, ampmFlip);
        /* 회의 흐름은 칩이 곧 파서라, 칩을 건드리지 않았으면 칩이 읽은 값을 그대로 씁니다. */
        const chipped = saved ? { ...saved, title: saved.title || chipRead.title } : (chipRead && chipRead.changed ? chipRead : null);
        /* 함께 연결한 학생이 있으면 nos로 넘겨 학생마다 같은 기록을 하나씩 만듭니다. */
        const others = linkedSids(linkHits, linkChoice)
            .map((sid) => data.students.find((row) => row.id === sid)?.no)
            .filter((value) => value && value !== Number(no));
        const result = await saveQuick({
            kind,
            text: body,
            ...(kind === '일정' ? { title: chipped ? chipped.title : body, raw: chipped ? chipped.raw : '' } : {}),
            ...(kind === '할 일' && chipped ? { title: chipped.title || body, raw: chipped.raw } : {}),
            no,
            ...(needsStudent && others.length ? { nos: others } : {}),
            tags,
            neis: needsStudent ? neis : undefined,
            date: kind === '일정' ? ((chipped && chipped.date) || date || clock.ymd) : (date || undefined),
            due: kind === '할 일' ? ((chipped && chipped.date) || date || undefined) : undefined,
            eventKind,
            ...(kind === '일정' && repeat ? { repeat } : {}),
            time: chipped && chipped.time ? chipped.time : (chipped && chipped.timeOff ? '' : time),
            period: chipped && (chipped.period || chipped.time) ? chipped.period : period,
        }, new Date());
        if (!result.ok) {
            showToast(result.message, false);
            return;
        }
        showToast(result.message, true);
        onClose();
    }

    const titles = {
        meet: '회의 종류',
        student: '누구 이야기예요?',
        eventKind: '일정 종류',
        date: kind === '할 일' ? '기한' : '날짜',
        period: '교시',
        time: '시각',
        text: flow.id === 'minutes' ? '회의록' : kind,
    };
    const sensitive = isSensitiveText(text, tags);

    return (
        <div className="sheet-back" onClick={onClose}>
            <div className="sheet" role="dialog" aria-modal="true" aria-label={titles[name]} data-screen="flow" onClick={(event) => event.stopPropagation()}>
                <div style={{ width: 40, height: 4, borderRadius: 99, background: 'var(--line)', margin: '8px auto 12px' }} />
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    {step > 0 ? <Btn className="icon-btn" aria-label="이전" onClick={() => setStep((value) => value - 1)}>‹</Btn> : null}
                    <h2 className="title-font" style={{ fontSize: 22, margin: '8px 0' }}>{titles[name]}</h2>
                </div>
                {name === 'meet' && (
                    <ChoiceGrid label="회의 종류" options={MEET_KINDS.map((item) => ({ id: item, label: item }))} onPick={(id) => { setMeetKind(id); next(); }} />
                )}
                {name === 'student' && <NumberGrid students={data.students} onPick={(picked) => { setNo(picked); next(); }} />}
                {name === 'eventKind' && (
                    <ChoiceGrid label="일정 종류" options={EVENT_OPTIONS} onPick={(id) => { setEventKind(id); next(); }} />
                )}
                {name === 'date' && (
                    <>
                        {kind === '할 일' && <Btn className="choice-tile" style={{ marginBottom: 8 }} onClick={() => { setDate(''); next(); }}>기한 없음</Btn>}
                        <DateGrid value={date} today={clock.ymd} onPick={(ymd) => { setDate(ymd); next(); }} />
                    </>
                )}
                {name === 'period' && (
                    <>
                        <PeriodRow value={period} onPick={(n) => { setPeriod(n); next(); }} />
                        <Btn className="choice-tile" style={{ marginTop: 8 }} onClick={() => { setPeriod(0); next(); }}>교시 없음</Btn>
                    </>
                )}
                {name === 'time' && <TimeChips value={time} onPick={(hm) => { setTime(hm); next(); }} />}
                {name === 'text' && (
                    <>
                        {student && <p style={{ fontWeight: 800, marginTop: 0 }}>{student.no}번 {student.name}</p>}
                        <SpreadHint />
                        <Area data-flow-text rows={4} aria-label="내용" placeholder="여기에 발라 두세요" value={text} onChange={(event) => { const next = event.target.value; setText(next); if (!next.trim()) { setChipOff([]); setAmpmFlip([]); } }} onKeyDown={(event) => {
                            if (event.key === 'Enter' && !event.shiftKey) {
                                event.preventDefault();
                                save();
                            }
                        }} />
                        <LiveEventChips
                            chipRead={chipRead}
                            chipOff={chipOff}
                            ampmFlip={ampmFlip}
                            onToggleOff={(id) => setChipOff((prev) => (prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]))}
                            onToggleAmpm={(id) => setAmpmFlip((prev) => (prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]))}
                        />
                        {kind === '일정' && flow.id !== 'minutes' && (() => {
                            const from = (chipRead?.date && !chipOff.includes('date') ? chipRead.date : '') || date || clock.ymd;
                            const days = repeat ? repeatDates(from, repeat, { events: joined(data, 'events') }) : [];
                            return (
                                <div className="flow-repeat" data-help="repeat">
                                    <div role="group" aria-label="반복" style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 10 }}>
                                        {REPEAT_CHOICES.map(([id, label]) => <Btn key={label} className={repeat === id ? 'chip on' : 'chip'} aria-pressed={repeat === id ? 'true' : 'false'} data-repeat={id || 'once'} onClick={() => setRepeat(id)}>{label}</Btn>)}
                                    </div>
                                    {repeat && <p className="muted" role="status" style={{ margin: '6px 0 0' }}>{formatKoDate(from)}부터 {formatKoDate(days[days.length - 1])}까지 {days.length}번. 쉬는 날은 빼요.</p>}
                                </div>
                            );
                        })()}
                        {linkHits.length > 0 && (
                            <div className="link-chips" role="group" aria-label="함께 연결할 학생" data-flow-links="1">
                                <span className="muted" style={{ fontSize: 13 }}>함께</span>
                                {linkHits.map((hit) => {
                                    const on = linkOn(hit);
                                    const why = on ? '' : whyLabel(hit.why);
                                    return (
                                        <Btn
                                            key={hit.sid}
                                            className={on ? 'chip on' : 'chip'}
                                            aria-pressed={on ? 'true' : 'false'}
                                            data-link-sid={hit.sid}
                                            onClick={() => setLinkChoice((prev) => ({ ...prev, [hit.sid]: !on }))}
                                        >{on ? '✓ ' : '+ '}{hit.label}{why ? <span className="quick-link-why"> · {why}</span> : null}</Btn>
                                    );
                                })}
                            </div>
                        )}
                        {(TAGS[kind] || []).length > 0 && (
                            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 10 }}>
                                {TAGS[kind].map((tag) => (
                                    <Btn key={tag} className={tags.includes(tag) ? 'chip on' : 'chip'} onClick={() => setTags((prev) => prev.includes(tag) ? prev.filter((item) => item !== tag) : [...prev, tag])}>#{tag}</Btn>
                                ))}
                            </div>
                        )}
                        {needsStudent && <Btn className={neis ? 'chip on' : 'chip'} style={{ marginTop: 8 }} onClick={() => setNeis((value) => !value)}>나이스에 옮길 것</Btn>}
                        {sensitive && <p style={{ fontWeight: 800 }}>🔒 {SENSITIVE_HINT}</p>}
                        <Btn className="primary-btn block" style={{ marginTop: 12 }} onClick={save}>{flow.id === 'minutes' ? '회의록 남기기' : `${kind} 남기기`}</Btn>
                    </>
                )}
            </div>
        </div>
    );
}
