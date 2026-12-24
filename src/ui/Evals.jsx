import { useMemo, useRef, useState } from 'react';
import { formatKoDate } from '../lib/date.js';
import { joined } from '../lib/db.js';
import { EVAL_KINDS, evalSheets, evalStats, evalsFromNotes, levelsOf } from '../lib/evals.js';
import { dropEval, putEval, setMark } from './boxStore.js';
import { deliverFile } from './fileSave.js';
import { useUi } from './context.jsx';
import { Btn } from './bits.jsx';
import { DateGrid } from './pickers.jsx';
import { PagedList } from './PagedList.jsx';
import './evals.css';

/** 평가 기록: 단원평가 점수·수행평가 단계. 이 기기에만 둡니다. */
export function Evals() {
    const { data, clock, route, go, showToast } = useUi();
    const evals = useMemo(() => evalsFromNotes(joined(data, 'notes')), [data]);
    if (route.params.id) {
        const one = evals.find((row) => row.id === route.params.id);
        if (!one) return <div><p>그 평가를 찾지 못했어요.</p><Btn className="chip" onClick={() => go('#/students/eval')}>평가 목록으로</Btn></div>;
        return <EvalEntry key={one.id} one={one} students={data.students} go={go} showToast={showToast} />;
    }
    return <EvalList evals={evals} data={data} clock={clock} go={go} showToast={showToast} />;
}

function EvalList({ evals, data, clock, go, showToast }) {
    const [title, setTitle] = useState('');
    const [subject, setSubject] = useState('');
    const [kind, setKind] = useState('score');
    const [date, setDate] = useState(clock.ymd);
    const [picking, setPicking] = useState(false);
    const [only, setOnly] = useState('');
    /* 과목은 기본 시간표에 있는 것을 많이 나오는 차례로 */
    const subjects = useMemo(() => {
        const count = new Map();
        for (const day of ['mon', 'tue', 'wed', 'thu', 'fri']) for (let n = 1; n <= 8; n += 1) { const name = String(data.timetable?.[day]?.[`p${n}`] || '').trim(); if (name && name !== '창체') count.set(name, (count.get(name) || 0) + 1); }
        const list = [...count.entries()].sort((a, b) => b[1] - a[1]).map(([name]) => name);
        return (list.length ? list : ['국어', '수학', '사회', '과학', '영어', '체육']).slice(0, 12);
    }, [data.timetable]);
    const used = [...new Set(evals.map((one) => one.subject).filter(Boolean))];
    const rows = only ? evals.filter((one) => one.subject === only) : evals;

    async function add() {
        const result = await putEval({ title: title.trim(), subject, kind, max: 100, date, marks: {} });
        if (!result.ok) { showToast(result.message || '만들지 못했어요.'); return; }
        go(`#/students/eval/${result.id}`, { state: { appFrom: 'evals' } });
    }
    async function xlsx() {
        try {
            const mod = await import('../lib/classXlsx.js');
            const name = `평가_${only || '모두'}_${clock.ymd}.xlsx`;
            const how = await deliverFile(new File([mod.sheetBytes(evalSheets(rows, data.students))], name, { type: mod.XLSX_TYPE }));
            if (how) showToast(how === 'shared' ? '엑셀 파일(.xlsx)을 넘겼어요.' : `엑셀 파일(.xlsx)을 내려받았어요. ${name}`);
        } catch { showToast('엑셀 파일을 만들지 못했어요. 잠시 뒤 다시 눌러 주세요.'); }
    }
    return (
        <div className="evals" data-screen="eval-list">
            <form className="solid-card eval-add" onSubmit={(event) => { event.preventDefault(); if (title.trim()) add(); }}>
                <input id="eval-title" className="field" aria-label="평가 이름" placeholder="평가 이름 (예: 4단원 비와 비율)" maxLength={40} value={title} onChange={(event) => setTitle(event.target.value)} />
                <div className="eval-chips" role="group" aria-label="과목">{subjects.map((name) => <Btn key={name} className={subject === name ? 'chip on' : 'chip'} aria-pressed={subject === name ? 'true' : 'false'} onClick={() => setSubject((cur) => (cur === name ? '' : name))}>{name}</Btn>)}</div>
                <div className="eval-chips">
                    <span role="group" aria-label="적는 방법" className="eval-chips" data-help="eval-kind">{EVAL_KINDS.map((row) => <Btn key={row.id} className={kind === row.id ? 'chip on' : 'chip'} aria-pressed={kind === row.id ? 'true' : 'false'} onClick={() => setKind(row.id)}>{row.label}</Btn>)}</span>
                    <Btn className="chip" aria-expanded={picking ? 'true' : 'false'} onClick={() => setPicking((v) => !v)}>{formatKoDate(date, { today: clock.ymd })} {picking ? '▴' : '▾'}</Btn>
                    <Btn className="primary-btn fit-btn" data-role="eval-add" disabled={!title.trim()} onClick={add}>만들고 적기</Btn>
                </div>
                {picking && <DateGrid value={date} today={clock.ymd} onPick={(ymd) => { setDate(ymd); setPicking(false); }} />}
            </form>
            {(used.length > 1 || evals.length > 0) && (
                <div className="eval-chips" role="group" aria-label="과목으로 거르기">
                    {used.length > 1 && used.map((name) => <Btn key={name} className={only === name ? 'chip on' : 'chip'} aria-pressed={only === name ? 'true' : 'false'} onClick={() => setOnly((cur) => (cur === name ? '' : name))}>{name}</Btn>)}
                    <Btn className="chip" onClick={xlsx}>엑셀 받기</Btn>
                </div>
            )}
            <PagedList key={only} label="평가" rows={rows} size={6} render={(one) => {
                const stat = evalStats(one, data.students);
                return (
                    <Btn key={one.id} block className="solid-card eval-card" data-eval={one.id} onClick={() => go(`#/students/eval/${one.id}`, { state: { appFrom: 'evals' } })}>
                        <strong>{one.subject ? `${one.subject} · ` : ''}{one.title}</strong>
                        <span className="num">{one.date ? `${Number(one.date.slice(5, 7))}/${Number(one.date.slice(8))} · ` : ''}{stat.count}/{data.students.length}명{stat.text ? ` · ${stat.text}` : ''}</span>
                    </Btn>
                );
            }} />
            {!evals.length && <p className="muted">단원평가 점수나 수행평가 단계를 적으면 학생 화면에서 모아 볼 수 있어요. 성적은 이 기기에만 둬요.</p>}
        </div>
    );
}

function EvalEntry({ one, students, go, showToast }) {
    const stat = evalStats(one, students);
    const boxes = useRef({});
    const levels = levelsOf(one.kind);
    async function mark(sid, value) {
        const result = await setMark(one.id, sid, value);
        if (!result.ok) showToast(result.message || '남기지 못했어요.');
    }
    async function remove() {
        if (!window.confirm(`「${one.title}」 평가를 지울까요?`)) return;
        const failed = await dropEval(one.id);
        if (failed?.storageFailed) return;
        go('#/students/eval');
        showToast('평가를 지웠어요.', true);
    }
    return (
        <div className="evals" data-screen="eval-entry">
            <p className="eval-stat" role="status">{one.subject ? `${one.subject} · ` : ''}<span className="num">{stat.count}/{students.length}명</span>{stat.text ? ` · ${stat.text}` : one.kind === 'score' ? ' · 점수를 적고 엔터를 누르면 다음 학생으로 넘어가요' : ' · 이름을 누를 때마다 단계가 바뀌어요'}</p>
            <div className="eval-grid">
                {students.map((student, index) => {
                    const value = one.marks[student.id];
                    if (one.kind !== 'score') {
                        const next = levels[levels.indexOf(value) + 1] || '';
                        return <Btn key={student.id} className="solid-card eval-seat" data-level={value ? levels.indexOf(value) + 1 : 0} aria-label={`${student.no}번 ${student.name} ${value || '아직'}, 누르면 ${next || '비움'}`} onClick={() => mark(student.id, next)}><span className="num">{student.no}</span><strong>{student.name}</strong><span>{value || '–'}</span></Btn>;
                    }
                    return (
                        <label key={student.id} className="solid-card eval-seat">
                            <span className="num">{student.no}</span><strong>{student.name}</strong>
                            <input
                                ref={(node) => { boxes.current[index] = node; }}
                                className="field num" inputMode="decimal" aria-label={`${student.no}번 ${student.name} 점수`} defaultValue={value ?? ''}
                                onBlur={(event) => { if (String(value ?? '') !== event.target.value.trim()) mark(student.id, event.target.value.trim()); }}
                                onKeyDown={(event) => { if (event.key === 'Enter' && !event.nativeEvent.isComposing) { event.preventDefault(); const to = boxes.current[index + 1]; if (to) { to.focus(); to.select?.(); } else event.currentTarget.blur(); } }}
                            />
                        </label>
                    );
                })}
            </div>
            {!students.length && <p className="muted">명단이 없어요. 설정에서 명단을 먼저 넣어 주세요.</p>}
            <div className="eval-chips"><Btn className="chip" onClick={() => go('#/students/eval')}>다 적었어요</Btn><Btn className="chip" onClick={remove}>평가 지우기</Btn></div>
        </div>
    );
}
