/** 새 학년으로 넘어가기: 언제 물을지, 무엇을 바꿀지. 지우는 것은 없습니다. */
import { schoolYearOf } from './studentLog.js';

export const YEAR_LATER_KEY = 'ssug-gyomu-year-later';

/** 지금 권할 학년도. 0이면 아직 권하지 않습니다. 3월 1일부터는 새 학년도, 2월 15일부터는 다가오는 학년도를 권합니다. */
export function nextSchoolYear(ymd, schoolYear) {
    const now = schoolYearOf(ymd);
    const mine = Number(schoolYear) || now;
    if (now > mine) return now;
    if (now === mine && ymd.slice(5) >= '02-15' && ymd.slice(5) < '03-01') return now + 1;
    return 0;
}
/** 설정에서 직접 누를 때의 학년도: 권할 것이 없으면 바로 다음 학년도(1~2월에만 엽니다). */
export function manualSchoolYear(ymd, schoolYear) {
    const asked = nextSchoolYear(ymd, schoolYear);
    if (asked) return asked;
    const month = Number(ymd.slice(5, 7));
    return month <= 2 && schoolYearOf(ymd) === Number(schoolYear) ? Number(schoolYear) + 1 : 0;
}
/** 새 학년도 첫날(3월 1일) 앞의 '그날 고친 시간표' 표시를 정리합니다(해마다 쌓여 동기화 한도에 걸리지 않게). */
export function trimEdited(list, year) {
    return (Array.isArray(list) ? list : []).filter((day) => day >= `${year}-03-01`);
}
