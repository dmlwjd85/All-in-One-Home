import { useMemo } from 'react';
import { joined } from '../lib/db.js';
import { schoolYearOf } from '../lib/studentLog.js';
import { shortWon, sumMoney, won, workMoney, worksFromNotes } from '../lib/work.js';
import { useUi } from './context.jsx';
import { Btn } from './bits.jsx';
import { FoldCard } from './Fold.jsx';
import './work.css';

/** 오늘 화면의 업무 카드: 업무마다 막대와 남은 돈 한 줄. 업무를 만든 뒤에만 보입니다. */
export function WorkHomeCard() {
    const { data, clock, go } = useUi();
    const works = useMemo(() => worksFromNotes(joined(data, 'notes'), { year: schoolYearOf(clock.ymd) }), [data, clock.ymd]);
    if (!works.length) return null;
    const sum = sumMoney(works);
    const more = <Btn onClick={() => go('#/work')} style={{ color: 'var(--accent)', fontWeight: 800 }}>모두 보기</Btn>;
    return (
        <FoldCard id="work" className="home-work" title="내 업무" summary={sum.total ? `${works.length}개 · ${won(sum.left)} 남음` : `${works.length}개`} action={more}>
            <div className="fold-hide" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <h3 style={{ margin: 0, fontSize: 16 }}>내 업무</h3>{more}
            </div>
            <div className="home-work-rows">
                {works.slice(0, 5).map((work) => {
                    const money = workMoney(work);
                    const base = Math.max(money.total, money.done + money.ask, 1);
                    return (
                        <Btn key={work.id} className="home-work-row" data-color={work.color} aria-label={`${work.name}, ${money.total ? `${won(money.left)} 남음` : '예산 없음'}`} onClick={() => go(`#/work/${work.id}`)}>
                            <span>{work.name}</span>
                            <span className="wk-bar" aria-hidden="true"><i style={{ width: `${(money.done / base) * 100}%` }} /><u style={{ width: `${(money.ask / base) * 100}%` }} /></span>
                            <span className="num">{money.total ? `${shortWon(money.left)} 남음` : '예산 적기'}</span>
                        </Btn>
                    );
                })}
                {works.length > 5 && <p className="muted" style={{ margin: 0 }}>그 밖에 {works.length - 5}개</p>}
            </div>
        </FoldCard>
    );
}
