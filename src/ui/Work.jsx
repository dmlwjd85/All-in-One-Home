import { useEffect, useMemo, useState } from 'react';
import { dueLabel, formatKoDate } from '../lib/date.js';
import { joined, saveQuick } from '../lib/db.js';
import { schoolYearOf } from '../lib/studentLog.js';
import { readJjaemPaste } from '../lib/jjaemPaste.js';
import {
    SPEND_STATES, WORK_COLORS, WORK_PRESETS, liveLines, liveSpends, readAmount, readBudgetLines, readSpendLine, shortWon, stateLabel, sumMoney,
    won, workItems, workMoney, workSheets, worksFromNotes, yearFlow, yearSpan,
} from '../lib/work.js';
import { addWork, dropSpend, dropWork, linkItem, patchWork, putSpend, setLines } from './boxStore.js';
import { toggleTodoFx } from './doneFx.js';
import { deliverFile } from './fileSave.js';
import { useUi } from './context.jsx';
import { Btn } from './bits.jsx';
import { DateGrid } from './pickers.jsx';
import { FoldList, PagedList } from './PagedList.jsx';
import './work.css';

const short = (ymd) => (ymd ? `${Number(ymd.slice(5, 7))}/${Number(ymd.slice(8))}` : '날짜 없음');

/** 업무·예산. 주소에 아이디가 없으면 업무판(시안 1), 있으면 그 업무의 장부(시안 2)와 그 아래 1년 흐름(시안 3). */
export function Work() {
    const { data, clock, route, go, showToast } = useUi();
    const all = useMemo(() => worksFromNotes(joined(data, 'notes')), [data]);
    const thisYear = schoolYearOf(clock.ymd);
    const one = route.params.id ? all.find((work) => work.id === route.params.id) : null;
    const [year, setYear] = useState(thisYear);
    if (route.params.id) {
        if (!one) return <div className="work"><p>그 업무를 찾지 못했어요.</p><Btn className="chip" onClick={() => go('#/work')}>업무판으로</Btn></div>;
        return <WorkDetail key={one.id} work={one} works={all.filter((work) => work.year === one.year)} data={data} clock={clock} go={go} showToast={showToast} />;
    }
    return <WorkBoard all={all} year={year} setYear={setYear} thisYear={thisYear} data={data} clock={clock} go={go} showToast={showToast} />;
}

async function giveXlsx(works, name, showToast) {
    try {
        const mod = await import('../lib/classXlsx.js');
        const file = new File([mod.sheetBytes(workSheets(works, mod.dayLabel))], name, { type: mod.XLSX_TYPE });
        const how = await deliverFile(file);
        if (how === 'shared') showToast('엑셀 파일(.xlsx)을 넘겼어요. 「파일에 저장」을 고르면 이 기기에 남아요.');
        else if (how === 'saved') showToast(`엑셀 파일(.xlsx)을 내려받았어요. ${name}`);
    } catch {
        showToast('엑셀 파일을 만들지 못했어요. 잠시 뒤 다시 눌러 주세요.');
    }
}

/** 예산 막대: 채운 부분은 집행, 빗금은 품의 중. */
export function MoneyBar({ money }) {
    const base = Math.max(money.total, money.done + money.ask, 1);
    return (
        <span className="wk-bar" role="img" aria-label={`집행 ${won(money.done)}, 품의 중 ${won(money.ask)}, 남음 ${won(money.left)}`}>
            <i style={{ width: `${(money.done / base) * 100}%` }} />
            <u style={{ width: `${(money.ask / base) * 100}%` }} />
        </span>
    );
}

function leftText(money) {
    if (!money.total) return '예산을 적어 주세요';
    return money.left < 0 ? `${won(-money.left)} 넘음` : `${won(money.left)} 남음`;
}

/* ───────── 시안 1: 업무판 ───────── */
function WorkBoard({ all, year, setYear, thisYear, data, clock, go, showToast }) {
    const [adding, setAdding] = useState(false);
    const works = all.filter((work) => work.year === year);
    const before = all.filter((work) => work.year === year - 1);
    const sum = sumMoney(works);
    const todos = joined(data, 'todos');
    const events = joined(data, 'events');
    const daysLeft = Math.round((Date.parse(yearSpan(year).to) - Date.parse(clock.ymd)) / 86400000);

    async function add(name) {
        const result = await addWork({ name, year, color: WORK_COLORS[works.length % WORK_COLORS.length] });
        if (!result.ok) { showToast(result.message || '만들지 못했어요.'); return; }
        showToast(`「${name}」 업무를 만들었어요. 눌러서 예산을 적어 주세요.`);
    }
    async function bringLast() {
        for (const [i, old] of before.entries()) {
            const made = await addWork({ name: old.name, year, color: old.color, words: old.words, memo: old.memo, order: i });
            if (!made.ok) { showToast(made.message || '가져오지 못했어요.'); return; }
            const lines = liveLines(old).map((line) => ({ name: line.name, amount: 0 }));
            if (lines.length) await setLines(made.id, lines);
        }
        showToast(`작년 업무 ${before.length}개의 이름과 세부 항목을 가져왔어요. 예산 금액은 새로 적어 주세요.`);
    }

    return (
        <div className="work" data-screen="work-board">
            <div className="wk-top">
                <div className="wk-year" role="group" aria-label="학년도">
                    <Btn className="icon-btn" aria-label="앞 학년도" onClick={() => setYear(year - 1)}>‹</Btn>
                    <strong className="num">{year}학년도</strong>
                    <Btn className="icon-btn" aria-label="다음 학년도" disabled={year > thisYear} onClick={() => setYear(year + 1)}>›</Btn>
                </div>
                {works.length > 0 && (
                    <dl className="wk-sum" data-help="work-sum">
                        <div><dt>예산</dt><dd className="num">{won(sum.total)}</dd></div>
                        <div><dt>집행</dt><dd className="num">{won(sum.done)}</dd></div>
                        <div><dt>품의 중</dt><dd className="num">{won(sum.ask)}</dd></div>
                        <div className="is-left"><dt>남음</dt><dd className="num">{won(sum.left)}</dd></div>
                    </dl>
                )}
            </div>
            {works.length > 0 && year === thisYear && daysLeft >= 0 && daysLeft <= 90 && sum.left > 0 && (
                <p className="wk-close" role="status">회계연도가 {daysLeft}일 남았어요(2월 말). 품의하지 않은 돈이 {won(sum.left)}이에요.</p>
            )}
            <PagedList className="wk-cards" label="업무" rows={works} size={8} render={(work) => {
                const money = workMoney(work);
                const items = workItems(work, { todos, events, today: clock.ymd });
                const next = items.todos[0];
                return (
                    <Btn key={work.id} block className="solid-card wk-card" data-work={work.id} data-color={work.color} onClick={() => go(`#/work/${work.id}`)}>
                        <span className="wk-card-top"><strong>{work.localOnly ? '🔒 ' : ''}{work.name}</strong>{money.total > 0 && <span className="num">{money.rate}% 집행</span>}</span>
                        <MoneyBar money={money} />
                        <span className={money.over ? 'wk-left num is-over' : 'wk-left num'}>{leftText(money)}</span>
                        <span className="wk-sub num">예산 {won(money.total)}{money.ask ? <span className="wk-sub-ask"> · 품의 중 {won(money.ask)}</span> : null}</span>
                        <span className="wk-next">
                            {next ? <span className="clip-two">☐ {next.title}{next.due ? ` · ${dueLabel(next.due, clock.ymd)}` : ''}</span>
                                : items.nextEvent ? <span className="clip-two">📅 {short(items.nextEvent.date)} {items.nextEvent.title}</span>
                                    : <span className="muted">남은 할 일이 없어요</span>}
                            {items.todos.length > 1 && <span className="num">할 일 {items.todos.length}</span>}
                        </span>
                    </Btn>
                );
            }} />
            {(!works.length || adding) && (
                <section className="glass wk-add" aria-label="업무 더하기">
                    <h3>{works.length ? '업무 더하기' : `${year}학년도에 맡은 업무를 골라 주세요`}</h3>
                    {!works.length && before.length > 0 && <Btn className="primary-btn block" data-role="work-bring" onClick={bringLast}>작년 업무 {before.length}개 가져오기</Btn>}
                    <div className="wk-presets" role="group" aria-label="업무 이름">
                        {WORK_PRESETS.filter((name) => !works.some((work) => work.name === name)).map((name) => <Btn key={name} className="chip" data-work-preset={name} onClick={() => add(name)}>＋ {name}</Btn>)}
                    </div>
                    <OwnName onAdd={add} />
                </section>
            )}
            {works.length > 0 && (
                <div className="wk-foot">
                    <Btn className="chip" aria-expanded={adding ? 'true' : 'false'} data-role="work-add" onClick={() => setAdding((v) => !v)}>{adding ? '더하기 닫기' : '＋ 업무 더하기'}</Btn>
                    <Btn className="chip" data-role="work-xlsx" onClick={() => giveXlsx(works, `업무예산_${year}학년도.xlsx`, showToast)}>엑셀 받기</Btn>
                </div>
            )}
        </div>
    );
}

function OwnName({ onAdd }) {
    const [name, setName] = useState('');
    return (
        <form className="wk-own" onSubmit={(event) => { event.preventDefault(); if (name.trim()) { onAdd(name.trim()); setName(''); } }}>
            <input id="work-own-name" className="field" aria-label="업무 이름 직접 적기" placeholder="직접 적기 (예: 스포츠클럽)" maxLength={20} value={name} onChange={(event) => setName(event.target.value)} />
            <Btn className="primary-btn fit-btn" disabled={!name.trim()} onClick={(event) => event.currentTarget.form?.requestSubmit()}>더하기</Btn>
        </form>
    );
}

/* ───────── 시안 2: 장부, 그 아래 시안 3: 1년 흐름 ───────── */
const FILTERS = [['done', '집행'], ['ask', '품의 중'], ['plan', '계획']];

function WorkDetail({ work, works, data, clock, go, showToast }) {
    const [filter, setFilter] = useState('');
    const [line, setLine] = useState('');
    const [editing, setEditing] = useState(null);
    const [setup, setSetup] = useState(false);
    const money = workMoney(work);
    const lines = money.lines;
    const spends = liveSpends(work).filter((row) => (!filter || row.state === filter) && (!line || row.line === line))
        .sort((a, b) => String(b.date).localeCompare(String(a.date)) || b.at - a.at);
    const todos = joined(data, 'todos');
    const events = joined(data, 'events');
    const live = (id) => work.spends.find((row) => row.id === id);

    async function step(row) {
        const next = row.state === 'plan' ? 'ask' : row.state === 'ask' ? 'done' : 'plan';
        const result = await putSpend(work.id, { ...row, state: next });
        if (result.ok) showToast(`「${row.title || '지출'}」을 ${stateLabel(next)}으로 바꿨어요.`, false, { label: '되돌리기', onClick: () => putSpend(work.id, { ...row }) });
        else showToast(result.message || '고치지 못했어요.');
    }
    async function drop(row) {
        const result = await dropSpend(work.id, row.id);
        setEditing(null);
        if (result.ok) showToast('지출을 지웠어요.', false, { label: '되돌리기', onClick: () => putSpend(work.id, { ...row }) });
    }

    return (
        <div className="work" data-screen="work-detail" data-color={work.color}>
            {work.localOnly && <p className="wk-close">🔒 민감한 낱말(건강·보건 등)이 들어 있어 이 업무는 이 기기에만 있어요. ‘건강체력평가’는 ‘PAPS’처럼 바꿔 적으면 기기끼리 이어져요.</p>}
            <section className="solid-card wk-ledger" data-color={work.color} aria-label={`${work.name} 장부`}>
                <div className="wk-money">
                    <Btn className="wk-fig" data-role="work-budget" onClick={() => setSetup(true)}><span>예산 ✎</span><strong className="num">{money.total ? won(money.total) : '적기'}</strong></Btn>
                    {FILTERS.map(([id, label]) => (
                        <Btn key={id} className={filter === id ? 'wk-fig is-on' : 'wk-fig'} aria-pressed={filter === id ? 'true' : 'false'} data-work-filter={id} onClick={() => setFilter((cur) => (cur === id ? '' : id))}>
                            <span>{label}</span><strong className="num">{won(money[id])}</strong>
                        </Btn>
                    ))}
                    <div className={money.over ? 'wk-fig is-left is-over' : 'wk-fig is-left'}><span>{money.over ? '예산 넘음' : '남음'}</span><strong className="num">{won(Math.abs(money.left))}</strong></div>
                </div>
                <MoneyBar money={money} />
                <SpendAdd work={work} lines={lines} clock={clock} showToast={showToast} />
                {lines.length > 0 && (
                    <div className="wk-lines" role="group" aria-label="세부 예산으로 거르기">
                        {lines.map((row) => (
                            <Btn key={row.id} className={line === row.id ? 'chip on' : 'chip'} aria-pressed={line === row.id ? 'true' : 'false'} onClick={() => setLine((cur) => (cur === row.id ? '' : row.id))}>{row.name} <span className={row.left < 0 ? 'num is-over' : 'num'}>{shortWon(row.left)} 남음</span></Btn>
                        ))}
                    </div>
                )}
                <PagedList key={`${filter}-${line}`} className="wk-rows" label="지출" rows={spends} size={7} render={(row) => (
                    <div key={row.id} className="wk-row" data-spend={row.id}>
                        <span className="num wk-date">{row.date ? short(row.date) : '–'}</span>
                        <Btn className="wk-title" aria-label={`${row.title || '이름 없음'} ${won(row.amount)}, 누르면 고쳐요`} onClick={() => setEditing(row.id)}><span className="clip-two">{row.title || '이름 없음'}</span>{row.line && <span className="muted clip-two">{lines.find((item) => item.id === row.line)?.name || ''}</span>}</Btn>
                        <strong className="num wk-amount">{won(row.amount)}</strong>
                        <Btn className="wk-state" data-state={row.state} data-help="work-state" aria-label={`${stateLabel(row.state)}, 누르면 다음 단계로`} onClick={() => step(row)}>{stateLabel(row.state)}</Btn>
                    </div>
                )} />
                {!spends.length && <p className="muted wk-empty">{filter || line ? '여기에 맞는 지출이 없어요.' : '위 칸에 한 줄로 적어 보세요. 예: 배구공 12개 38만4천원 품의'}</p>}
            </section>

            <YearFlow work={work} works={works} events={events} todos={todos} clock={clock} onSpend={(id) => (live(id) ? setEditing(id) : null)} />

            <WorkItems work={work} todos={todos} events={events} clock={clock} showToast={showToast} go={go} />

            <div className="wk-foot">
                <Btn className="chip" onClick={() => setSetup(true)}>업무 고치기</Btn>
                <Btn className="chip" onClick={() => giveXlsx([work], `업무예산_${work.name}_${work.year}학년도.xlsx`, showToast)}>엑셀 받기</Btn>
            </div>
            {editing && live(editing) && <SpendSheet work={work} row={live(editing)} lines={lines} clock={clock} showToast={showToast} onDrop={drop} onClose={() => setEditing(null)} />}
            {setup && <WorkSheet work={work} showToast={showToast} go={go} onClose={() => setSetup(false)} />}
        </div>
    );
}

/** 지출 한 줄 적기. 금액·단계·날짜를 글에서 읽고, 읽은 대로 바로 보여 줍니다. */
function SpendAdd({ work, lines, clock, showToast }) {
    const [text, setText] = useState('');
    const [state, setState] = useState('');
    const [line, setLine] = useState('');
    const dated = readJjaemPaste(text, { now: new Date(), stripTime: false });
    const hasDate = Boolean(dated.date) && dated.body !== text.trim();
    const read = readSpendLine(hasDate ? dated.body : text);
    const now = state || read.state || 'plan';
    async function save() {
        if (!text.trim()) return;
        if (!read.amount) { showToast('금액을 읽지 못했어요. ‘25만원’이나 ‘250,000’처럼 적어 주세요.'); return; }
        const result = await putSpend(work.id, { title: read.title, amount: read.amount, state: now, line, date: hasDate ? dated.date : clock.ymd, memo: '' });
        if (!result.ok) { showToast(result.message || '남기지 못했어요.'); return; }
        setText(''); setState('');
        showToast(`${stateLabel(now)} ${won(read.amount)}을 적었어요.${result.moved ? ' 민감한 낱말이 있어 이 업무는 이 기기에만 둬요.' : ''}`, false, { label: '되돌리기', onClick: () => dropSpend(work.id, result.row.id) });
    }
    return (
        <form className="wk-spend" onSubmit={(event) => { event.preventDefault(); save(); }}>
            <input id="work-spend" className="field" aria-label="지출 한 줄 적기" placeholder="예: 배구공 12개 38만4천원 품의" maxLength={90} value={text} onChange={(event) => setText(event.target.value)} />
            <div className="wk-spend-opts">
                {SPEND_STATES.map((row) => <Btn key={row.id} className={now === row.id ? 'chip on' : 'chip'} aria-pressed={now === row.id ? 'true' : 'false'} data-help={`work-${row.id}`} onClick={() => setState(row.id)}>{row.label}</Btn>)}
                <Btn className="primary-btn fit-btn" data-role="work-spend-save" disabled={!text.trim()} onClick={save}>적기</Btn>
            </div>
            {text.trim() && lines.length > 0 && (
                <div className="wk-lines" role="group" aria-label="세부 예산">
                    {lines.map((row) => <Btn key={row.id} className={line === row.id ? 'chip on' : 'chip'} aria-pressed={line === row.id ? 'true' : 'false'} onClick={() => setLine((cur) => (cur === row.id ? '' : row.id))}>{row.name}</Btn>)}
                </div>
            )}
            {text.trim() && <p className="wk-read" role="status">{read.amount ? `${short(hasDate ? dated.date : clock.ymd)} · ${read.title || '이름 없음'} · ${won(read.amount)} · ${stateLabel(now)}` : '금액을 적으면 읽은 내용을 보여 드려요.'}</p>}
        </form>
    );
}

function Sheet({ label, onClose, children, screen }) {
    useEffect(() => {
        const onKey = (event) => { if (event.key === 'Escape') onClose(); };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [onClose]);
    return (
        <div className="sheet-back" onClick={onClose}>
            <div className="sheet wk-sheet" role="dialog" aria-modal="true" aria-label={label} data-screen={screen} onClick={(event) => event.stopPropagation()}>
                <h2 className="title-font">{label}</h2>
                {children}
            </div>
        </div>
    );
}

function SpendSheet({ work, row, lines, clock, showToast, onDrop, onClose }) {
    const [form, setForm] = useState({ title: row.title, amount: String(row.amount || ''), date: row.date, state: row.state, line: row.line, memo: row.memo });
    const [picking, setPicking] = useState(false);
    const patch = (next) => setForm((prev) => ({ ...prev, ...next }));
    const amount = readAmount(form.amount);
    async function save() {
        const result = await putSpend(work.id, { ...row, ...form, amount });
        if (!result.ok) { showToast(result.message || '고치지 못했어요.'); return; }
        showToast('지출을 고쳤어요.', false, { label: '되돌리기', onClick: () => putSpend(work.id, { ...row }) });
        onClose();
    }
    return (
        <Sheet label="지출 고치기" screen="work-spend" onClose={onClose}>
            <label className="wk-label" htmlFor="ws-title">내용</label>
            <input id="ws-title" className="field" maxLength={60} value={form.title} onChange={(event) => patch({ title: event.target.value })} />
            <label className="wk-label" htmlFor="ws-amount">금액 <strong className="num">{won(amount)}</strong></label>
            <input id="ws-amount" className="field num" inputMode="numeric" value={form.amount} onChange={(event) => patch({ amount: event.target.value })} />
            <div className="wk-label">단계</div>
            <div className="wk-lines" role="group" aria-label="단계">{SPEND_STATES.map((item) => <Btn key={item.id} className={form.state === item.id ? 'chip on' : 'chip'} aria-pressed={form.state === item.id ? 'true' : 'false'} onClick={() => patch({ state: item.id })}>{item.label}</Btn>)}</div>
            {lines.length > 0 && (<>
                <div className="wk-label">세부 예산</div>
                <div className="wk-lines" role="group" aria-label="세부 예산">{lines.map((item) => <Btn key={item.id} className={form.line === item.id ? 'chip on' : 'chip'} aria-pressed={form.line === item.id ? 'true' : 'false'} onClick={() => patch({ line: form.line === item.id ? '' : item.id })}>{item.name}</Btn>)}</div>
            </>)}
            <div className="wk-label">날짜</div>
            <Btn className="chip" aria-expanded={picking ? 'true' : 'false'} onClick={() => setPicking((v) => !v)}>{form.date ? formatKoDate(form.date, { today: clock.ymd }) : '날짜 없음'} {picking ? '▴' : '▾'}</Btn>
            {picking && <DateGrid value={form.date} today={clock.ymd} onPick={(ymd) => { patch({ date: ymd }); setPicking(false); }} />}
            <label className="wk-label" htmlFor="ws-memo">메모</label>
            <input id="ws-memo" className="field" maxLength={100} placeholder="거래처, 품의 번호, 영수증 위치" value={form.memo} onChange={(event) => patch({ memo: event.target.value })} />
            <div className="detail-actions">
                <Btn className="choice-tile on" data-role="work-spend-update" onClick={save}>저장</Btn>
                <Btn className="choice-tile" onClick={() => onDrop(row)}>지우기</Btn>
                <Btn className="choice-tile" onClick={onClose}>닫기</Btn>
            </div>
        </Sheet>
    );
}

/** 업무 고치기: 이름·예산(한 금액 또는 세부 항목 여러 줄)·찾는 낱말·색. */
function WorkSheet({ work, showToast, go, onClose }) {
    const own = liveLines(work);
    const [name, setName] = useState(work.name);
    const [split, setSplit] = useState(own.length > 0);
    const [total, setTotal] = useState(work.total ? String(work.total) : '');
    const [text, setText] = useState(own.map((row) => `${row.name} ${row.amount.toLocaleString('ko-KR')}`).join('\n'));
    const [words, setWords] = useState(work.words.join(', '));
    const [color, setColor] = useState(work.color);
    const rows = readBudgetLines(text);
    /* 세부 항목을 아직 안 적었으면 전에 적은 한 금액이 그대로입니다. */
    const lump = readAmount(total);
    const sum = split && rows.length ? rows.reduce((n, row) => n + row.amount, 0) : lump;
    const gap = split && rows.length && !own.length && lump ? lump - sum : 0;
    const bad = split ? rows.filter((row) => !row.amount || !row.name) : [];
    async function save() {
        if (!name.trim()) { showToast('업무 이름을 적어 주세요.'); return; }
        const list = [...new Set(words.split(/[,\n]/).map((word) => word.trim()).filter(Boolean))];
        const head = await patchWork(work.id, { name: name.trim(), color, total: lump, words: list.length ? list : [name.trim()] });
        if (!head.ok) { showToast(head.message || '저장하지 못했어요.'); return; }
        const next = split ? rows : [];
        if (split || own.length) {
            const result = await setLines(work.id, next);
            if (!result.ok) { showToast(result.message || '저장하지 못했어요.'); return; }
        }
        showToast('업무를 저장했어요.');
        onClose();
    }
    async function remove() {
        const count = liveSpends(work).length;
        if (!window.confirm(`「${work.name}」 업무를 지울까요?${count ? ` 적어 둔 지출 ${count}건도 함께 지워져요.` : ''} 할 일·일정은 그대로 남아요.`)) return;
        const failed = await dropWork(work.id);
        if (failed?.storageFailed) return;
        go('#/work');
        showToast('업무를 지웠어요.', true);
    }
    return (
        <Sheet label="업무 고치기" screen="work-setup" onClose={onClose}>
            <label className="wk-label" htmlFor="wk-name">이름</label>
            <input id="wk-name" className="field" maxLength={20} value={name} onChange={(event) => setName(event.target.value)} />
            <div className="wk-label">예산 <strong className="num">{won(sum)}</strong></div>
            <div className="wk-lines" role="group" aria-label="예산 적는 방법">
                <Btn className={split ? 'chip' : 'chip on'} aria-pressed={split ? 'false' : 'true'} onClick={() => setSplit(false)}>한 금액</Btn>
                <Btn className={split ? 'chip on' : 'chip'} aria-pressed={split ? 'true' : 'false'} data-role="work-split" onClick={() => setSplit(true)}>세부 항목으로</Btn>
            </div>
            {split ? (<>
                <textarea id="wk-lines" className="field" rows={5} aria-label="세부 예산 여러 줄" placeholder={'한 줄에 하나씩. 엑셀에서 붙여도 돼요.\n체육용품 구입 80만원\n운동회 운영 1,200,000'} value={text} onChange={(event) => setText(event.target.value)} />
                {bad.length > 0 && <p className="wk-read is-over" role="status">이름이나 금액을 못 읽은 줄이 {bad.length}개 있어요: {bad.slice(0, 2).map((row) => row.name || '이름 없음').join(', ')}</p>}
                {gap !== 0 && !bad.length && <p className="wk-read" role="status">{gap > 0 ? `적어 둔 ${won(lump)} 가운데 ${won(gap)}을 아직 안 나눴어요. 저장하면 예산은 세부 항목의 합이 돼요.` : `적어 둔 ${won(lump)}보다 ${won(-gap)} 많아요.`}</p>}
            </>) : <input id="wk-total" className="field num" inputMode="text" aria-label="예산 금액" placeholder="예: 240만원" value={total} onChange={(event) => setTotal(event.target.value)} />}
            <label className="wk-label" htmlFor="wk-words">모아 볼 낱말</label>
            <input id="wk-words" className="field" placeholder="체육, 운동회, 배구" value={words} onChange={(event) => setWords(event.target.value)} />
            <p className="muted wk-hint">제목에 이 낱말이 든 할 일·일정을 이 업무에 모아요. 쉼표로 나눠 적어요.</p>
            <div className="wk-lines" role="group" aria-label="색">
                {WORK_COLORS.map((id) => <Btn key={id} className={color === id ? 'wk-color is-on' : 'wk-color'} data-color={id} aria-label={`색 ${WORK_COLORS.indexOf(id) + 1}`} aria-pressed={color === id ? 'true' : 'false'} onClick={() => setColor(id)}><span aria-hidden="true">{color === id ? '✓' : ''}</span></Btn>)}
            </div>
            <div className="detail-actions">
                <Btn className="choice-tile on" data-role="work-save" onClick={save}>저장</Btn>
                <Btn className="choice-tile" onClick={remove}>업무 지우기</Btn>
                <Btn className="choice-tile" onClick={onClose}>닫기</Btn>
            </div>
        </Sheet>
    );
}

/* ───────── 시안 3: 1년 흐름 ───────── */
const KIND = { event: '📅', todo: '☐', spend: '₩' };
function YearFlow({ work, works, events, todos, clock, onSpend }) {
    const [every, setEvery] = useState(false);
    const months = yearFlow(every ? works : [work], { events, todos, year: work.year });
    const thisYm = clock.ymd.slice(0, 7);
    const [ym, setYm] = useState(() => (months.some((row) => row.ym === thisYm) ? thisYm : months[0].ym));
    const top = Math.max(1, ...months.map((row) => row.done + row.ask));
    const cell = months.find((row) => row.ym === ym) || months[0];
    return (
        <section className="glass wk-flow" data-screen="work-flow" aria-label="1년 흐름">
            <div className="wk-flow-top">
                <h3>1년 흐름</h3>
                {works.length > 1 && <Btn className={every ? 'chip on' : 'chip'} aria-pressed={every ? 'true' : 'false'} data-role="work-every" onClick={() => setEvery((v) => !v)}>{every ? '이 업무만 보기' : '내 업무 모두 보기'}</Btn>}
            </div>
            <div className="wk-months" role="group" aria-label="달 고르기">
                {months.map((row) => {
                    const plans = row.items.filter((item) => item.kind !== 'spend');
                    /* 같은 이름이 되풀이되면(수업 준비 등) 한 줄로 묶어 ×2 로 보입니다. */
                    const pins = [];
                    for (const item of plans) {
                        const key = `${item.title}|${item.work.id}`;
                        const old = pins.find((pin) => pin.key === key);
                        if (old) old.count += 1; else pins.push({ key, item, count: 1 });
                    }
                    const spent = row.done + row.ask;
                    const name = `${Number(row.ym.slice(5))}월`;
                    return (
                        <Btn key={row.ym} className={`wk-month${row.ym === ym ? ' is-on' : ''}${row.ym === thisYm ? ' is-now' : ''}`} aria-pressed={row.ym === ym ? 'true' : 'false'} data-month={row.ym} aria-label={`${name}, 행사·할 일 ${plans.length}개, 쓴 돈 ${won(spent)}`} onClick={() => setYm(row.ym)}>
                            <span className="num wk-month-name">{name}</span>
                            <span className="wk-month-items">{pins.slice(0, 2).map((pin) => <span key={pin.key} className="wk-pin" data-color={pin.item.work.color}><span className="clip-one">{pin.count > 1 ? `×${pin.count} ` : ''}{pin.item.title}</span></span>)}{pins.length > 2 && <span className="num wk-more">+{pins.length - 2}</span>}</span>
                            <span className="wk-month-money num">{spent ? shortWon(spent) : ''}</span>
                            <span className="wk-month-bar" aria-hidden="true"><i style={{ width: `${(spent / top) * 100}%` }} /></span>
                        </Btn>
                    );
                })}
            </div>
            <div className="wk-month-detail">
                <h4>{Number(cell.ym.slice(5))}월 <span className="num">{cell.items.length}건{cell.done + cell.ask ? ` · ${won(cell.done + cell.ask)}` : ''}</span></h4>
                {cell.items.length ? (
                    <PagedList key={`${cell.ym}-${every}`} label={`${Number(cell.ym.slice(5))}월`} rows={cell.items} size={5} render={(item) => (
                        <div key={`${item.kind}-${item.id}-${item.work.id}`} className="wk-flow-row">
                            <span className="num">{short(item.date)}</span>
                            <span aria-hidden="true">{item.kind === 'todo' && item.done ? '☑' : KIND[item.kind]}</span>
                            {item.kind === 'spend' && item.work.id === work.id ? <Btn className="wk-title" onClick={() => onSpend(item.id)}><span className="clip-two">{item.title || '지출'}</span></Btn> : <span className="clip-two">{item.title}</span>}
                            {item.kind === 'spend' ? <span className="num">{won(item.amount)}</span> : <span>{every ? item.work.name : ''}</span>}
                        </div>
                    )} />
                ) : <p className="muted wk-empty">이 달에는 적어 둔 것이 없어요.</p>}
            </div>
        </section>
    );
}

/** 이 업무의 할 일·일정. 제목에 낱말이 든 것이 저절로 모이고, 아닌 것은 뺄 수 있습니다. */
function WorkItems({ work, todos, events, clock, showToast, go }) {
    const [text, setText] = useState('');
    const items = workItems(work, { todos, events, today: clock.ymd });
    const coming = items.events.filter((row) => (row.end || row.date) >= clock.ymd);
    async function add() {
        const title = text.trim();
        if (!title) return;
        const before = new Set(todos.map((row) => row.id));
        const result = await saveQuick({ kind: '할 일', text: title });
        if (!result.ok) { showToast(result.message || '남기지 못했어요.'); return; }
        setText('');
        /* 제목에 낱말이 없으면 이 업무에 직접 이어 둡니다. */
        const { snapshot } = await import('../lib/db.js');
        const made = joined(snapshot(), 'todos').find((row) => !before.has(row.id));
        if (made && !work.words.some((word) => made.title.includes(word))) await linkItem(work.id, made.id, true);
        showToast(result.message, true);
    }
    const out = async (row) => {
        await linkItem(work.id, row.id, false);
        showToast(`「${row.title}」을 이 업무에서 뺐어요. 할 일·일정은 그대로 있어요.`, false, { label: '되돌리기', onClick: () => linkItem(work.id, row.id, true) });
    };
    return (
        <section className="glass wk-items" aria-label="이 업무의 할 일과 일정">
            <h3>할 일 <span className="num">{items.todos.length}</span> · 다가오는 일정 <span className="num">{coming.length}</span></h3>
            <form className="wk-own" onSubmit={(event) => { event.preventDefault(); add(); }}>
                <input id="work-todo" className="field" aria-label="이 업무 할 일 적기" placeholder={`${work.name} 할 일 (예: 다음 주 금요일까지 정산서)`} value={text} onChange={(event) => setText(event.target.value)} />
                <Btn className="primary-btn fit-btn" disabled={!text.trim()} onClick={add}>더하기</Btn>
            </form>
            <PagedList label="할 일과 일정" size={6} rows={[...items.todos.map((row) => ({ kind: 'todo', row })), ...coming.map((row) => ({ kind: 'event', row }))]} render={({ kind, row }) => (
                <div key={`${kind}-${row.id}`} className="wk-item">
                    {kind === 'todo' ? <Btn className="todo-check" aria-label={`끝냄 표시: ${row.title}`} onClick={(event) => toggleTodoFx(row.id, event, { showToast })}><span aria-hidden="true">☐</span></Btn> : <span className="wk-item-mark" aria-hidden="true">📅</span>}
                    <span className="clip-two">{row.title}</span>
                    <span className="num muted">{kind === 'todo' ? (row.due ? dueLabel(row.due, clock.ymd) : '') : `${short(row.date)}${row.time ? ` ${row.time}` : ''}`}</span>
                    <Btn className="icon-btn" aria-label={`이 업무에서 빼기: ${row.title}`} data-help="work-out" onClick={() => out(row)}>－</Btn>
                </div>
            )} />
            {!items.todos.length && !coming.length && <p className="muted wk-empty">제목에 이 낱말이 있으면 여기에 모여요: {work.words.join(', ')}</p>}
            <FoldList id="work-events-past" title="지난 일정" rows={items.events.filter((row) => (row.end || row.date) < clock.ymd).reverse()} size={6} render={(row) => (
                <Btn key={row.id} className="past-todo-main follow-row" onClick={() => go(`#/day/${row.date}`)}><span className="num">{short(row.date)}</span><strong className="clip-two">{row.title}</strong><span /></Btn>
            )} />
        </section>
    );
}

/** 오늘 화면의 업무 한 줄 요약(업무를 만든 선생님에게만 보입니다). */
export function useWorkSummary(data, ymd) {
    return useMemo(() => worksFromNotes(joined(data, 'notes'), { year: schoolYearOf(ymd) }).map((work) => ({ work, money: workMoney(work) })), [data, ymd]);
}
