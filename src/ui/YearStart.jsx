import { useEffect, useState } from 'react';
import { exportFile, startSchoolYear } from '../lib/db.js';
import { YEAR_LATER_KEY, manualSchoolYear, nextSchoolYear } from '../lib/yearStart.js';
import { addDaysYmd } from '../lib/date.js';
import { useUi } from './context.jsx';
import { Btn } from './bits.jsx';

function readLater() { try { return localStorage.getItem(YEAR_LATER_KEY) || ''; } catch { return ''; } }

/** 오늘 화면 위 안내: 새 학년도가 되면(또는 2월 15일부터) 한 번 권합니다. '나중에'를 누르면 사흘 쉽니다. */
export function YearStartNotice() {
    const { data, clock } = useUi();
    const [later, setLater] = useState(readLater);
    const [open, setOpen] = useState(false);
    const year = data.profile.demo ? 0 : nextSchoolYear(clock.ymd, data.profile.schoolYear);
    if (!open && (!year || (later && clock.ymd < later))) return null;
    return (
        <>
            {year > 0 && (
                <section className="glass year-start-note" data-screen="year-start-note">
                    <p><strong>{year}학년도를 시작할까요?</strong><br />지난 반 기록은 지우지 않고 따로 모아 두고, 새 반으로 넘어가요.</p>
                    <div className="year-start-actions">
                        <Btn className="primary-btn fit-btn" data-role="year-start-open" onClick={() => setOpen(true)}>새 학년 시작하기</Btn>
                        <Btn className="chip" onClick={() => { const day = addDaysYmd(clock.ymd, 3); try { localStorage.setItem(YEAR_LATER_KEY, day); } catch { /* 이번에만 */ } setLater(day); }}>나중에</Btn>
                    </div>
                </section>
            )}
            {open && <YearStart year={year} onClose={() => setOpen(false)} />}
        </>
    );
}

/** 설정 › 학급의 학년도 줄. 1~2월과 새 학년도에만 시작 단추가 열립니다. */
export function YearRow() {
    const { data, clock } = useUi();
    const [open, setOpen] = useState(false);
    const year = manualSchoolYear(clock.ymd, data.profile.schoolYear);
    return (
        <div className="year-row" data-role="year-row">
            <span>학년도 <strong className="num">{data.profile.schoolYear}학년도</strong></span>
            {year ? <Btn className="chip" onClick={() => setOpen(true)}>{year}학년도 시작하기</Btn> : <span className="muted">새 학년 시작은 1월부터 열려요</span>}
            {open && <YearStart year={year} onClose={() => setOpen(false)} />}
        </div>
    );
}

export function YearStart({ year, onClose }) {
    const { data, go, showToast } = useUi();
    const [name, setName] = useState(data.profile.className || '');
    const [keep, setKeep] = useState(false);
    const [saved, setSaved] = useState(false);
    const [busy, setBusy] = useState(false);
    useEffect(() => {
        const onKey = (event) => { if (event.key === 'Escape') onClose(); };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [onClose]);
    async function start() {
        if (busy) return;
        setBusy(true);
        const result = await startSchoolYear({ year, className: name.trim(), keepRoster: keep });
        setBusy(false);
        if (result?.storageFailed) return;
        onClose();
        if (!keep) go('#/settings/roster');
        showToast(keep ? `${year}학년도로 바꿨어요. 학사일정을 새로 넣어 주세요.` : `${year}학년도를 시작했어요. 새 명단을 붙여 넣어 주세요.`, true);
    }
    return (
        <div className="sheet-back" onClick={onClose}>
            <div className="sheet year-start" role="dialog" aria-modal="true" aria-label={`${year}학년도 시작하기`} data-screen="year-start" onClick={(event) => event.stopPropagation()}>
                <h2 className="title-font">{year}학년도 시작하기</h2>
                <ol className="year-steps">
                    <li>
                        <strong>지금까지 적은 것을 파일로 받아 두기</strong>
                        <Btn className={saved ? 'chip on' : 'chip'} data-role="year-backup" onClick={() => { exportFile(true); setSaved(true); showToast('백업 파일을 받았어요. 학생 정보가 들어 있으니 안전한 곳에 두세요.'); }}>{saved ? '✓ 받았어요' : '백업 받기'}</Btn>
                    </li>
                    <li>
                        <label htmlFor="year-class"><strong>새 학급 이름</strong></label>
                        <input id="year-class" className="field" maxLength={30} value={name} onChange={(event) => setName(event.target.value)} />
                    </li>
                    <li>
                        <strong>학생</strong>
                        <div className="year-start-actions" role="group" aria-label="학생 명단">
                            <Btn className={keep ? 'chip' : 'chip on'} aria-pressed={keep ? 'false' : 'true'} data-role="year-new" onClick={() => setKeep(false)}>새 반을 맡아요</Btn>
                            <Btn className={keep ? 'chip on' : 'chip'} aria-pressed={keep ? 'true' : 'false'} data-role="year-keep" onClick={() => setKeep(true)}>같은 아이들과 올라가요</Btn>
                        </div>
                    </li>
                </ol>
                <p className="muted">{keep ? '명단과 기록이 그대로 이어져요.' : '지금 명단은 「지난 명단」으로 옮겨요. 기록·출결은 학생 기록 화면 맨 아래에서 계속 볼 수 있어요.'} 기본 시간표는 그대로 두니 새 시간표로 고쳐 주세요.</p>
                <div className="detail-actions">
                    <Btn className="choice-tile on" data-role="year-start-go" disabled={busy || !name.trim()} onClick={start}>{year}학년도 시작</Btn>
                    <Btn className="choice-tile" onClick={onClose}>닫기</Btn>
                </div>
            </div>
        </div>
    );
}
