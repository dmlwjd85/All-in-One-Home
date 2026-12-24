/** 반복 일정: 매주·격주·매달 같은 일정을 학기 끝까지 한 번에 만듭니다. 쉬는 날(주말·공휴일·방학·재량휴업)은 뺍니다. */
import { addDaysYmd, isValidYmd } from './date.js';
import { restInfo } from './daymark.js';
import { termRange } from './semester.js';
import { schoolYearOf } from './studentLog.js';

export const REPEAT_CHOICES = [['', '한 번'], ['week', '매주'], ['two', '격주'], ['month', '매달']];
export const REPEAT_MAX = 40;
const SERIES = /^rep([a-z0-9]{4,20})-\d{1,2}$/;
export const seriesOf = (id) => String(id || '').match(SERIES)?.[1] || '';

/** 그 날짜가 든 학기의 끝날(학사일정을 넣었으면 그 날짜). 학기 밖이면 학년도 끝까지. */
export function repeatUntil(date, events = []) {
    const year = schoolYearOf(date);
    for (const id of ['first', 'second']) {
        const range = termRange(id, year, events);
        if (date <= range.to) return range.to;
    }
    return `${year + 1}-02-28`;
}
function monthStep(ymd, n) {
    const [y, m, d] = ymd.split('-').map(Number);
    const total = y * 12 + (m - 1) + n;
    const year = Math.floor(total / 12);
    const month = (total % 12) + 1;
    const last = new Date(Date.UTC(year, month, 0)).getUTCDate();
    return `${year}-${String(month).padStart(2, '0')}-${String(Math.min(d, last)).padStart(2, '0')}`;
}
/** 첫날부터 until 까지의 날짜들. 첫날은 쉬는 날이어도 넣습니다(직접 고른 날). */
export function repeatDates(date, mode, { until = '', events = [] } = {}) {
    if (!isValidYmd(date) || !REPEAT_CHOICES.some(([id]) => id && id === mode)) return [date];
    const end = isValidYmd(until) ? until : repeatUntil(date, events);
    const out = [date];
    for (let i = 1; i <= 80 && out.length < REPEAT_MAX; i += 1) {
        const next = mode === 'month' ? monthStep(date, i) : addDaysYmd(date, i * (mode === 'two' ? 14 : 7));
        if (next > end) break;
        if (!restInfo(next, events).off) out.push(next);
    }
    return out;
}
