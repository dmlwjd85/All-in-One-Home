import { useEffect, useMemo, useRef, useState } from 'react';
import { KB_VOICES, KEY_VOICES, KEY_VOLUMES, closeKeyVoiceMoved, keySoundEnabled, keyVibeEnabled, keyVoiceId, keyVoiceMoved, keyVolumeId, previewKeyVoice, setKeySound, setKeyVibe, setKeyVoice, setKeyVolume, subscribeKeyPrefs } from './keyfeel.js';
import { TYPE_SOUND_SHOWN, TYPE_VOICES, previewTypeVoice, setTypeSound, setTypeVoice, typeSoundEnabled, typeVoiceId } from './typesound.js';
import { jamFeelEnabled, previewJam, setJamFeel } from './pressFeel.js';
import { tapHandlers } from './tapGuard.js';
import { HotkeyForm } from './HotkeyForm.jsx';
import { FONT_CHOICES, fontId, setFont } from './fontpick.js';
import { KB_THEMES } from './kbvoices.js';
import { kbThemeId, loadKbThemeCss, setKbTheme } from './kbtheme.js';
import { DEFAULT_MOTTO, MOTTO_MAX, SKIN_CHOICES, setSkin, setSkinMotto, skinId, skinMotto } from './skin.js';
import { RosterSlots, rosterTextFromSlots, slotsFromStudents } from './RosterSlots.jsx';
import { RosterPaste, RosterPreview, quietSave } from './RosterPaste.jsx';
import { MAX_STUDENTS, readRosterText } from '../lib/roster.js';
import titles from '../data/legacyTitles.json';
import { applyLegacy, clearAll, downloadOriginal, exportFile, forgetLegacyImports, importText, loadDemo, patchProfile, previewLegacy, replaceRoster } from '../lib/db.js';
import { planRecordWipe, gcalNeedsDot, GCAL_DOT_LABEL } from '../lib/gcalCore.js';
import { disconnectGcal, forgetGcalLocal, settleGcalQueue } from '../lib/gcalLive.js';
import { useGcal } from './useGcal.js';
import { GcalSettings } from './GcalSettings.jsx';
import { cloudReady, loginHint, signInGoogle, signOutFirebase } from '../firebase.js';
import { lastSyncAt, pullFromCloudNow, restoreKeptLegacy, setAuth } from '../lib/db.js';
import { keptLabel, keptNow, keptValue } from '../lib/keptLabel.js';
import { CONFIRM_PHRASE, deleteLegacyPublic, legacyCloudReady, listLegacyPublic } from '../lib/legacyPublic.js';
import { clearPeriodLocal } from '../lib/periodLocal.js';
import { AcademicSettings } from './AcademicSettings.jsx';
import { mealCodesShown, setMealCodesShown } from '../lib/mealPaste.js';
import { DefaultTimetable } from './DefaultTimetable.jsx';
import { TimetableSettings } from './TimetableSettings.jsx';
import { useUi } from './context.jsx';
import { Btn } from './bits.jsx';
import { YearRow } from './YearStart.jsx';
import { helpOn, setHelpOn } from './HelpTips.jsx';
import { TodoSettings } from './TodoSettings.jsx';
import { GuideSheet, useOnboard } from './StorageNotice.jsx';
import { LinksSheet } from './EduLinks.jsx';
import { setNotice } from '../lib/onboard.js';

/* 업데이트 전 수정 보관함(PR #66): 다른 기기의 나중 수정에 밀린 이 기기 값. */
function KeptLegacy({ data, showToast }) {
    const [asking, setAsking] = useState(-1);
    const list = Array.isArray(data.keptLegacy) ? data.keptLegacy : [];
    const students = data.students || [];
    return (
        <div data-kept-legacy="1">
            <h3>보관함</h3>
            <p className="muted">업데이트 전에 이 기기에서 고친 값이 다른 기기의 더 나중 수정에 밀리면 여기에 남겨 둬요. 되돌리면 지금 고친 것으로 다른 기기에도 올라가요. 백업 파일에도 들어가요.</p>
            {!list.length && <p className="muted" data-kept-empty="1">보관한 값이 없어요.</p>}
            <div style={{ display: 'grid', gap: 8 }}>
                {list.map((k, i) => (
                    <div key={`${k.kind}-${k.id}-${k.at}-${i}`} className="kept-row" style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
                        <span style={{ flex: '1 1 180px', minWidth: 0, overflowWrap: 'anywhere', lineHeight: 1.45 }}>{keptLabel(k, students)}</span>
                        {asking !== i && <Btn className="chip" data-kept-restore={i} aria-label={`보관한 값으로 되돌리기: ${keptLabel(k, students)}`} onClick={() => setAsking(i)}>되돌리기</Btn>}
                        {asking === i && (
                            <div className="glass" role="alertdialog" aria-label="보관한 값으로 되돌리기" data-kept-ask={i} style={{ padding: 12, flex: '1 1 100%', minWidth: 0 }}>
                                <p style={{ marginTop: 0, overflowWrap: 'anywhere' }}><b>지금 값</b> · {keptValue(k.kind, k.id, keptNow(k, data), students)}</p>
                                <p style={{ overflowWrap: 'anywhere' }}><b>보관한 값</b> · {keptValue(k.kind, k.id, k.row, students)}</p>
                                <p className="muted">지금 값을 보관한 값으로 바꿀까요? 다른 기기에도 이 값이 올라가요.</p>
                                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                                    <Btn className="primary-btn" data-kept-confirm={i} onClick={async () => {
                                        setAsking(-1);
                                        const result = await restoreKeptLegacy(i, k);
                                        showToast(result.ok ? '보관한 값으로 되돌렸어요.' : '되돌리지 못했어요. 보관함에 그대로 남아 있어요.');
                                    }}>이 값으로 되돌리기</Btn>
                                    <Btn className="chip" data-kept-cancel={i} onClick={() => setAsking(-1)}>그만두기</Btn>
                                </div>
                            </div>
                        )}
                    </div>
                ))}
            </div>
        </div>
    );
}

const PUBLIC_LABELS = {
    ssugeokInbox: '받은 기록',
    studentNotes: '학생 기록',
    counselNotes: '상담 기록',
    teacherPlans: '계획',
    teacherTodos: '할 일',
    teacherAttend: '출결',
    classRoster: '명단',
    ledgerTx: '학급 회계',
    ledgerBudgets: '예산',
    teacherLessons: '수업',
    teacherMeets: '회의',
    teacherContacts: '연락처',
    teacherTimetable: '시간표',
    familyDiary: '일기',
    ddayCards: '디데이',
    submissionSheets: '제출물',
    notebookFields: '쪽 기록',
};

function publicLabel(name) {
    return PUBLIC_LABELS[name] || '기록';
}

/** 글자 소리에서 옮겨 온 누를 때 소리. 적축·갈축·청축처럼 이름이 겹치면 축 이름 뒤에 결을 붙여 어느 축인지 보이게 합니다. 저장 값(id)은 그대로입니다. */
const PRESS_CHIP_NAMES = { red: '적축·매끈', brown: '갈축·톡', blue: '청축·딸깍' };
const PRESS_TYPE_VOICES = TYPE_VOICES.map((voice) => {
    const chip = PRESS_CHIP_NAMES[voice.id] || voice.label;
    return { ...voice, chip, aria: PRESS_CHIP_NAMES[voice.id] ? chip.replace('·', ' ') : `${voice.label} ${voice.hint}` };
});

function movedChipName(id) {
    return PRESS_TYPE_VOICES.find((voice) => voice.id === id)?.chip || '';
}

/** 소리 칩. 누르는 순간에는 그 소리만 미리 들려 주고, 손을 뗄 때 10px 안에서 멈췄을 때만 고릅니다.
    설정을 스크롤하다 손가락이 처음 닿은 칩이 바로 바뀌던 문제를 막습니다(tapGuard.js). */
function KeyPick({ pressed, label, ariaLabel, onPick, onPreview }) {
    const latest = useRef({ onPick, onPreview });
    latest.current = { onPick, onPreview };
    const tap = useMemo(() => tapHandlers({ onDown: () => latest.current.onPreview?.(), onTap: () => latest.current.onPick() }), []);
    return (
        <Btn
            className={pressed ? 'chip on' : 'chip'}
            aria-pressed={pressed}
            aria-label={ariaLabel}
            data-key-preview={onPreview ? '1' : undefined}
            data-tap-guard="1"
            {...tap}
            onKeyDown={(event) => {
                if (event.repeat || (event.key !== 'Enter' && event.key !== ' ')) return;
                event.preventDefault();
                onPreview?.();
                onPick();
            }}
        >{label}</Btn>
    );
}

/* 설정 첫 화면의 항목 버튼(선생님 시안 A, 11/6). 순서가 곧 화면 순서예요. */
const SETTINGS_SECS = [
    { id: 'class', icon: '🏫', label: '학급' },
    { id: 'calendar', icon: '🗓️', label: '시간표·학사 일정' },
    { id: 'screen', icon: '🎨', label: '화면·키보드 테마' },
    { id: 'sound', icon: '🔊', label: '소리·진동' },
    { id: 'todo', icon: '✅', label: '할 일 목표·효과' },
    { id: 'keys', icon: '⌨️', label: '단축키' },
    { id: 'account', icon: '☁️', label: '계정·백업' },
];

function MealCodeSetting() {
    const [on, setOn] = useState(() => mealCodesShown(globalThis.localStorage));
    return (
        <section className="glass" style={{ padding: 14 }} data-meal-codes="1">
            <h2 className="title-font" style={{ marginTop: 0 }}>급식 번호</h2>
            <p className="muted" style={{ marginTop: 0 }}>메뉴 뒤 번호는 기본적으로 숨깁니다. 켜면 오늘 급식과 일정에 작게 보여요.</p>
            <Btn className={on ? 'chip on' : 'chip'} aria-pressed={on} onClick={() => { const next = !on; setOn(next); setMealCodesShown(next, globalThis.localStorage); }}>{on ? '번호 보이는 중' : '번호 보이기'}</Btn>
        </section>
    );
}

/** 기능 설명 말풍선 켜고 끄기(이 기기에만). */
function HelpToggle() {
    const [on, setOn] = useState(() => helpOn());
    return (
        <div className="year-row">
            <span>기능 설명 말풍선 <span className="muted">마우스를 올리거나 길게 누르면 떠요</span></span>
            <Btn className={on ? 'chip on' : 'chip'} aria-pressed={on ? 'true' : 'false'} data-role="help-toggle" onClick={() => { setHelpOn(!on); setOn(!on); }}>{on ? '켬' : '끔'}</Btn>
        </div>
    );
}

export function Settings() {
    const { data, showToast, go, openHotkeyHelp, route } = useUi();
    const sec = route?.params?.sec || '';
    const [className, setClassName] = useState(data.profile.className || '');
    const [font, setFontId] = useState(() => fontId());
    const [skin, setSkinId] = useState(() => skinId());
    const [motto, setMotto] = useState(() => { const now = skinMotto(); return now === DEFAULT_MOTTO ? '' : now; });
    const [kbTheme, setKbThemeId] = useState(() => kbThemeId());
    /* 테마 견본 키캡을 그리려고 설정을 열 때 테마 스타일을 받아 둡니다. 첫 화면에는 들어가지 않습니다. */
    useEffect(() => { loadKbThemeCss(); }, []);
    const [oldOpen, setOldOpen] = useState(false);
    const [publicOpen, setPublicOpen] = useState(false);
    const [phrase, setPhrase] = useState('');
    const [wipe, setWipe] = useState('');
    const [gcalWipe, setGcalWipe] = useState('keep');
    const gcal = useGcal();
    const [includeLocal, setIncludeLocal] = useState(false);
    /* 공용 컴퓨터 모드를 켜기 전 확인창. 기본은 학급 자료를 남깁니다. */
    const [sharedAsk, setSharedAsk] = useState(false);
    const [publicInfo, setPublicInfo] = useState(null);
    const [importMode, setImportMode] = useState('merge');
    const [soundOn, setSoundOn] = useState(() => keySoundEnabled());
    const [vibeOn, setVibeOn] = useState(() => keyVibeEnabled());
    const [voiceId, setVoiceId] = useState(() => keyVoiceId());
    const [volumeId, setVolumeId] = useState(() => keyVolumeId());
    const [movedId, setMovedId] = useState(() => keyVoiceMoved());
    const [typeOn, setTypeOn] = useState(() => typeSoundEnabled());
    const [typeId, setTypeId] = useState(() => typeVoiceId());
    const [jamOn, setJamOn] = useState(() => jamFeelEnabled());
    useEffect(() => subscribeKeyPrefs(() => {
        setSoundOn(keySoundEnabled());
        setVibeOn(keyVibeEnabled());
        setVoiceId(keyVoiceId());
        setVolumeId(keyVolumeId());
        setMovedId(keyVoiceMoved());
    }), []);

    return (
        <div style={{ display: 'grid', gap: 12 }}>
            {/* 설정 단추의 점을 보고 들어온 사람이 길을 잃지 않게, 점의 까닭과 가는 길을 맨 위에 적습니다. */}
            {!sec && gcalNeedsDot(gcal) && (
                <div className="settings-why" role="status" data-role="settings-why">
                    <p><b>설정에 점이 뜬 까닭</b><br />구글 캘린더 연결이 쉬고 있어요. 다시 연결하면 점이 사라져요. 적어 둔 일정은 그대로예요.</p>
                    <Btn className="primary-btn block" data-role="settings-why-go" onClick={() => go('#/settings/calendar', { state: { appFrom: 'settings' } })}>다시 연결하러 가기</Btn>
                </div>
            )}
            {!sec && (
                <nav className="settings-menu" aria-label="설정 항목">
                    {SETTINGS_SECS.map((row) => (
                        <Btn key={row.id} className="key-btn settings-key" data-sec={row.id} aria-label={row.id === 'calendar' && gcalNeedsDot(gcal) ? `${row.label}, ${GCAL_DOT_LABEL}` : undefined} onClick={() => go(`#/settings/${row.id}`, { state: { appFrom: 'settings' } })}><span aria-hidden="true">{row.icon}</span> {row.label}{row.id === 'calendar' && gcalNeedsDot(gcal) ? <span className="dot-badge" aria-hidden="true" data-gcal-dot="menu" /> : null}</Btn>
                    ))}
                    <Btn className="key-btn settings-key" data-sec="roster" onClick={() => go('#/settings/roster', { state: { rosterFrom: 'settings' } })}><span aria-hidden="true">👥</span> 학생 명단</Btn>
                </nav>
            )}
            {sec === 'class' && (<>
            <section className="glass" style={{ padding: 14 }}>
                <h2 className="title-font" style={{ marginTop: 0 }}>학급</h2>
                <input className="field" aria-label="학급 이름" value={className} onChange={(event) => setClassName(event.target.value)} />
                <YearRow />
                <p className="muted">{data.students.filter((row) => row.name).length}명이 명단에 있어요. 이름은 명단 화면에서 고쳐요.</p>
                <label className="skin-motto-set" style={{ display: 'block', margin: '10px 0' }}>
                    <span className="muted" style={{ display: 'block', margin: '0 0 6px' }}>학급 급훈 · 교실 테마 앞벽 액자에 걸려요</span>
                    <input
                        className="field"
                        data-role="skin-motto"
                        value={motto}
                        maxLength={MOTTO_MAX}
                        placeholder={DEFAULT_MOTTO}
                        aria-label="학급 급훈"
                        onChange={(event) => { setMotto(event.target.value); setSkinMotto(event.target.value); }}
                    />
                    <span className="muted" style={{ display: 'block', margin: '6px 0 0', fontSize: 12 }}>{MOTTO_MAX}자까지, 바로 걸려요. 비우면 기본 급훈. 이 기기에만 저장돼요.</span>
                </label>
                <Btn className="chip block" onClick={() => go('#/settings/roster', { state: { rosterFrom: 'settings' } })}>명단 고치기</Btn>
                <Btn className="primary-btn block" style={{ marginTop: 8 }} onClick={async () => {
                    const saved = await patchProfile({ className: className.trim() });
                    if (saved?.storageFailed) return;
                    showToast('학급 이름을 저장했어요.');
                }}>학급 저장</Btn>
            </section>
            </>)}

            {sec === 'calendar' && (<>
            <TimetableSettings data={data} showToast={showToast} />

            <DefaultTimetable data={data} />

            <AcademicSettings data={data} showToast={showToast} />
            <MealCodeSetting />
            </>)}

            {sec === 'screen' && (<>
            <section className="glass" style={{ padding: 14 }}>
                <h2 className="title-font" style={{ marginTop: 0 }}>화면</h2>
                <p className="muted" style={{ marginTop: 0 }}>작은 글자는 쨈 본문 글꼴이고, 큰 제목은 쨈 제목 글꼴이에요. 아주 작은 글씨는 보통 굵기로 둡니다.</p>
                <p className="muted">글꼴을 어떻게 써도 되는지는 아래 안내를 눌러 보세요.</p>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    <a className="chip" style={{ display: 'inline-flex', alignItems: 'center', textDecoration: 'none' }} href="./fonts/LICENSE-JJAEM-TitleFlat.txt">제목 글꼴 안내</a>
                    <a className="chip" style={{ display: 'inline-flex', alignItems: 'center', textDecoration: 'none' }} href="./fonts/OFL-JJAEMBody.txt">본문 글꼴 안내</a>
                    <a className="chip" style={{ display: 'inline-flex', alignItems: 'center', textDecoration: 'none' }} href="./fonts/OFL-extra-fonts.txt">다른 글꼴 안내</a>
                </div>
                <HelpToggle />
                <div className="font-grid" role="group" aria-label="글꼴">
                    {FONT_CHOICES.map((item) => (
                        <Btn key={item.id} className={font === item.id ? 'choice-tile on' : 'choice-tile'} data-font-sample={item.id} aria-pressed={font === item.id} onClick={() => { setFont(item.id); setFontId(item.id); }}>
                            <span>{item.label}</span>
                            <span style={{ fontWeight: 500, fontSize: 12 }}>{item.hint}</span>
                        </Btn>
                    ))}
                </div>
                <p className="muted" style={{ margin: '14px 0 0' }}>화면 꾸미기</p>
                <div className="kb-grid" role="group" aria-label="화면 꾸미기">
                    {SKIN_CHOICES.map((item) => (
                        <Btn key={item.id} className={skin === item.id ? 'choice-tile on' : 'choice-tile'} data-skin-pick={item.id} aria-pressed={skin === item.id} onClick={() => { setSkin(item.id); setSkinId(item.id); }}>
                            <span className="skin-swatch" data-skin-sample={item.id} aria-hidden="true" />
                            <span>{item.label}</span>
                            <span style={{ fontWeight: 500, fontSize: 12 }}>{item.hint}</span>
                        </Btn>
                    ))}
                </div>
                <p className="muted">이 기기에만 저장돼요. 밝기와 키보드 테마는 그대로예요.</p>
                <p className="muted" style={{ margin: '14px 0 0' }}>키보드 테마</p>
                <div className="kb-grid" role="group" aria-label="키보드 테마">
                    {KB_THEMES.map((item) => (
                        <Btn key={item.id} className={kbTheme === item.id ? 'choice-tile on' : 'choice-tile'} data-kb-pick={item.id} aria-pressed={kbTheme === item.id} onClick={(event) => {
                            setKbThemeId(item.id);
                            const box = event.currentTarget.getBoundingClientRect();
                            setKbTheme(item.id, { x: box.left + box.width / 2, y: box.top + box.height / 2 });
                        }}>
                            <span className="kb-swatch" data-kb-sample={item.id} aria-hidden="true"><i /><i /><i /></span>
                            <span>{item.label}</span>
                            <span style={{ fontWeight: 500, fontSize: 12 }}>{item.hint}</span>
                        </Btn>
                    ))}
                </div>
                <p className="muted">버튼·탭·칸의 키캡 모양이 바뀌어요. 이 기기에만 저장돼요. 글꼴은 그대로예요. 테마 소리는 아래 소리에서 고를 수 있어요.</p>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 8 }}>
                    {[['system', '기기 설정'], ['light', '밝게'], ['dark', '어둡게']].map(([id, label]) => (
                        <Btn key={id} className={data.profile.theme === id ? 'chip on' : 'chip'} onClick={() => patchProfile({ theme: id })}>{label}</Btn>
                    ))}
                </div>
                <p>아이폰 홈 화면에 예전에 꺼내 둔 이름은 자동으로 바뀌지 않아요. 아이콘을 지우고 다시 추가하면 ‘쨈 교무수첩’으로 보여요.</p>
                <Btn className="chip" onClick={() => import('../lib/db.js').then(({ saveTip }) => saveTip({ hidden: [], seen: [], closes: {}, snooze: '' }).then((saved) => { if (!saved?.storageFailed) showToast('팁을 다시 보여 드릴게요.'); }))}>팁 다시 보기</Btn>
            </section>
            </>)}

            {sec === 'todo' && <TodoSettings data={data} showToast={showToast} />}

            {sec === 'sound' && (<>
            <section className="glass" style={{ padding: 14 }}>
                <h2 className="title-font" style={{ marginTop: 0 }}>소리</h2>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    <Btn className={soundOn ? 'chip on' : 'chip'} aria-pressed={soundOn} onClick={() => {
                        const next = !soundOn;
                        setKeySound(next);
                        setSoundOn(next);
                    }}>{soundOn ? '누를 때 소리 켜짐' : '누를 때 소리 꺼짐'}</Btn>
                    <Btn className={vibeOn ? 'chip on' : 'chip'} aria-pressed={vibeOn} onClick={() => {
                        const next = !vibeOn;
                        setKeyVibe(next);
                        setVibeOn(next);
                    }}>{vibeOn ? '진동 켜짐' : '진동 꺼짐'}</Btn>
                </div>
                <p className="muted">누를 때 소리가 나요. 버튼이나 탭, 켜고 끄는 단추처럼 손으로 누르는 곳에서 짧게 들리고, 글자를 적거나 말로 적는 동안에는 조용해요.</p>
                {movedId && voiceId === movedId && (
                    <div className="moved-note" data-type-moved={movedId}>
                        <p className="muted">
                            글자를 적을 때 나던 ‘{movedChipName(movedId)}’ 소리를 버튼을 누를 때로 옮겨 두었어요.
                            {soundOn ? ' 이제 버튼이나 탭을 누르면 이 소리가 나요.' : ' 지금은 누를 때 소리가 꺼져 있어요. 켜면 이 소리로 들려요.'}
                        </p>
                        <Btn className="chip" aria-label="옮긴 소리 안내 닫기" onClick={() => {
                            closeKeyVoiceMoved();
                            setMovedId(null);
                        }}>닫기</Btn>
                    </div>
                )}
                <p className="muted" style={{ margin: '10px 0 0' }}>소리 종류</p>
                <div className="key-picks" role="group" aria-label="누를 때 소리 종류">
                    {KEY_VOICES.map((voice) => (
                        <KeyPick
                            key={voice.id}
                            pressed={voiceId === voice.id}
                            label={voice.label}
                            ariaLabel={`${voice.label} ${voice.hint}`}
                            onPreview={() => previewKeyVoice(voice.id)}
                            onPick={() => setKeyVoice(voice.id)}
                        />
                    ))}
                    {PRESS_TYPE_VOICES.filter((voice) => !voice.playful).map((voice) => (
                        <KeyPick
                            key={voice.id}
                            pressed={voiceId === voice.id}
                            label={voice.chip}
                            ariaLabel={voice.aria}
                            onPreview={() => previewKeyVoice(voice.id)}
                            onPick={() => setKeyVoice(voice.id)}
                        />
                    ))}
                </div>
                {/* 키보드 테마 소리. 제목 줄 없이 'MX 테마'처럼 칩 이름으로 알려서, 360×844에서도 소리 칩이 탭바에 가리지 않게 합니다. */}
                <div className="key-picks" role="group" aria-label="키보드 테마 소리">
                    {KB_VOICES.map((voice) => (
                        <KeyPick
                            key={voice.id}
                            pressed={voiceId === voice.id}
                            label={voice.chip}
                            ariaLabel={`${voice.label} ${voice.hint}`}
                            onPreview={() => previewKeyVoice(voice.id)}
                            onPick={() => setKeyVoice(voice.id)}
                        />
                    ))}
                </div>
                <p className="muted" style={{ margin: '10px 0 0' }}>장난 소리</p>
                <div className="key-picks" role="group" aria-label="누를 때 장난 소리">
                    {PRESS_TYPE_VOICES.filter((voice) => voice.playful).map((voice) => (
                        <KeyPick
                            key={voice.id}
                            pressed={voiceId === voice.id}
                            label={voice.chip}
                            ariaLabel={voice.aria}
                            onPreview={() => previewKeyVoice(voice.id)}
                            onPick={() => setKeyVoice(voice.id)}
                        />
                    ))}
                </div>
                <p className="muted" style={{ margin: '10px 0 0' }}>소리 크기</p>
                <div className="key-picks" role="group" aria-label="누를 때 소리 크기">
                    {KEY_VOLUMES.map((volume) => (
                        <KeyPick
                            key={volume.id}
                            pressed={volumeId === volume.id}
                            label={volume.label}
                            ariaLabel={volume.label}
                            onPick={() => {
                                setKeyVolume(volume.id);
                                previewKeyVoice();
                            }}
                        />
                    ))}
                </div>
                <p className="muted">꺼 두어도 여기서는 미리 들어 볼 수 있어요. 몽글·청축처럼 누를 때와 뗄 때 소리가 따로 있으면 두 번, 뽁·띵처럼 한 번 나는 소리는 누를 때만 들려요. 되는 기기에서는 살짝 떨리기도 해요. 처음에는 몽글, 작게로 두었어요.</p>
                <p className="muted" style={{ margin: '14px 0 0' }}>하단 쨈</p>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    <Btn className={jamOn ? 'chip on' : 'chip'} aria-pressed={jamOn} onClick={() => {
                        const next = !jamOn;
                        setJamFeel(next);
                        setJamOn(next);
                        if (next) previewJam();
                    }}>{jamOn ? '쨈 손맛 켜짐' : '쨈 손맛 꺼짐'}</Btn>
                    <Btn className="chip" data-key-preview="press" onClick={() => previewJam()}>뽁톡 들어 보기</Btn>
                </div>
                <p className="muted">기본은 꺼져 있어요. 켜 두면 하단 쨈이 살짝 눌렸다가 통 튀면서 뽁, 톡 소리가 나요. 진동은 안드로이드 크롬처럼 되는 기기에서만 12밀리초로 울려요. 아이폰 Safari는 웹에서 진동을 주지 않고, 무음이면 소리도 나지 않아요. 소리를 끄면 진동도 같이 꺼져요.</p>
                {TYPE_SOUND_SHOWN && (<>
                <p className="muted" style={{ margin: '14px 0 0' }}>글자를 적을 때</p>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    <Btn className={typeOn ? 'chip on' : 'chip'} aria-pressed={typeOn} onClick={() => {
                        const next = !typeOn;
                        setTypeSound(next);
                        setTypeOn(next);
                    }}>{typeOn ? '글자 소리 켜짐' : '글자 소리 꺼짐'}</Btn>
                </div>
                <p className="muted">기본은 꺼져 있어요. 켜 두면 글을 적을 때마다 작은 소리가 따라옵니다. 스페이스, 엔터, 지우기는 조금 다르게 들려요. 비밀번호나 인증 번호 칸에서는 내지 않아요. 처음 소리는 뽁이고, 크기는 작게 고정해 두었어요.</p>
                <div className="type-picks" role="group" aria-label="글자 소리">
                    {TYPE_VOICES.filter((voice) => !voice.playful).map((voice) => (
                        <KeyPick
                            key={voice.id}
                            pressed={typeId === voice.id}
                            label={voice.label}
                            ariaLabel={`${voice.label} ${voice.hint}`}
                            onPreview={() => previewTypeVoice(voice.id)}
                            onPick={() => {
                                setTypeVoice(voice.id);
                                setTypeId(voice.id);
                            }}
                        />
                    ))}
                </div>
                <p className="muted" style={{ margin: '12px 0 0' }}>장난 소리</p>
                <div className="type-picks" role="group" aria-label="장난 소리">
                    {TYPE_VOICES.filter((voice) => voice.playful).map((voice) => (
                        <KeyPick
                            key={voice.id}
                            pressed={typeId === voice.id}
                            label={voice.label}
                            ariaLabel={`${voice.label} ${voice.hint}`}
                            onPreview={() => previewTypeVoice(voice.id)}
                            onPick={() => {
                                setTypeVoice(voice.id);
                                setTypeId(voice.id);
                            }}
                        />
                    ))}
                </div>
                <p className="muted">칸을 누르면 미리 들려 드려요. 소리를 꺼 두어도 여기서는 들을 수 있고, 고른 소리는 이 기기에 남아요.</p>
                </>)}
            </section>
            </>)}

            {sec === 'keys' && (<>
            <section className="glass" style={{ padding: 14 }} data-screen="hotkeys">
                <h2 className="title-font" style={{ marginTop: 0 }}>단축키</h2>
                <HotkeyForm onShowList={openHotkeyHelp} />
            </section>

            <section className="glass" style={{ padding: 14 }} data-screen="quick-help">
                <h2 className="title-font" style={{ marginTop: 0 }}>홈 화면에서 바로 적기</h2>
                <p>안드로이드에서는 홈 화면의 쨈 아이콘을 길게 누르면 빠른 입력이 나옵니다.</p>
                <p>아이폰은 아이콘을 길게 눌러도 빠른 입력이 나오지 않아요. 단축어 앱에서 새 단축어를 만들고, 동작은 URL 열기를 고르세요. 주소는 아래를 붙여 넣습니다. 공유에서 홈 화면에 추가하면 아이콘이 생깁니다. 잠금 화면, 제어 센터, 뒷면 탭에도 같은 단축어를 넣을 수 있어요.</p>
                <p className="muted" style={{ wordBreak: 'break-all' }}>{typeof location === 'undefined' ? '' : `${location.origin}${location.pathname}?quick=1`}</p>
                <p>이 주소는 Safari로 열립니다. 홈 화면에 넣어 둔 쨈 교무수첩 안의 기록과는 따로일 수 있어요. 그 앱에서 적으려면 아이콘을 연 다음 하단 쨈을 누르세요.</p>
            </section>
            </>)}

            {sec === 'account' && (<>
            <section className="glass" style={{ padding: 14 }}>
                <h2 className="title-font" style={{ marginTop: 0 }}>계정</h2>
                <h3 style={{ marginBottom: 8 }}>공용 컴퓨터</h3>
                <p>교실 컴퓨터라면 켜 두세요. 30분 동안 가만히 있으면 화면을 잠그고, 클라우드가 연결되면 창을 닫을 때 임시 저장만 남깁니다.</p>
                <Btn className={data.profile.sharedPc ? 'chip on' : 'chip'} aria-pressed={data.profile.sharedPc} data-shared="toggle" onClick={() => { if (data.profile.sharedPc) patchProfile({ sharedPc: false }); else setSharedAsk(true); }}>{data.profile.sharedPc ? '공용 컴퓨터 모드 켜짐' : '공용 컴퓨터 모드 꺼짐'}</Btn>
                {sharedAsk && !data.profile.sharedPc ? (
                    <div className="glass" role="alertdialog" aria-label="공용 컴퓨터 모드 켜기" data-shared="ask" style={{ padding: 12, marginTop: 8 }}>
                        <p style={{ marginTop: 0 }}>공용 컴퓨터 모드를 켭니다. 이 컴퓨터에 있는 학급 자료는 그대로 남겨 둘까요?</p>
                        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                            <Btn className="primary-btn" data-shared="keep" onClick={async () => { setSharedAsk(false); await patchProfile({ sharedPc: true }); }}>자료 남기고 켜기</Btn>
                            <Btn className="chip" data-shared="wipe" onClick={async () => { setSharedAsk(false); await patchProfile({ sharedPc: true }, { wipe: true }); }}>이 컴퓨터 자료 지우고 켜기</Btn>
                            <Btn className="chip" data-shared="cancel" onClick={() => setSharedAsk(false)}>취소</Btn>
                        </div>
                        <p className="muted" style={{ marginBottom: 0 }}>지우기를 고르면 이 컴퓨터의 학급 자료가 지워지고, 클라우드에 올린 자료만 남아요.</p>
                    </div>
                ) : null}
                <h3>백업</h3>
                <p className="muted">파일은 이 기기 밖으로 나가지 않아요. 민감한 기록을 넣을지는 직접 고릅니다.</p>
                <Btn className={includeLocal ? 'chip on' : 'chip'} onClick={() => setIncludeLocal((value) => !value)}>이 기기 전용 기록도 넣기</Btn>
                <Btn className="primary-btn block" style={{ marginTop: 8 }} onClick={() => { exportFile(includeLocal); showToast('백업 파일을 내려받았어요.'); }}>기록 내려받기</Btn>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 8 }}>
                    <Btn className={importMode === 'merge' ? 'chip on' : 'chip'} onClick={() => setImportMode('merge')}>합치기</Btn>
                    <Btn className={importMode === 'replace' ? 'chip on' : 'chip'} onClick={() => setImportMode('replace')}>바꾸기</Btn>
                </div>
                <Btn className="chip block" style={{ marginTop: 8 }} onClick={() => document.getElementById('backup-file')?.click()}>백업 파일 고르기</Btn>
                <input id="backup-file" type="file" accept="application/json,.json" style={{ display: 'none' }} onChange={async (event) => {
                    const file = event.target.files?.[0];
                    if (!file) return;
                    const text = await file.text();
                    const result = await importText(text, importMode);
                    showToast(result.ok ? (result.message ? `기록을 가져왔어요. ${result.message}` : '기록을 가져왔어요.') : (result.errors || []).join(' '));
                }} />
                <KeptLegacy data={data} showToast={showToast} />
                <h3>로그인</h3>
                {!cloudReady() && <p>아직 클라우드 연결 전이에요. 이 기기에는 저장돼요.</p>}
                {cloudReady() && !data.auth?.uid && <Btn className="chip" onClick={async () => {
                    try {
                        const cred = await signInGoogle();
                        if (!cred?.user) return;
                        await setAuth({ uid: cred.user.uid, name: cred.user.displayName || '', email: cred.user.email || '' });
                        showToast('구글 계정으로 연결했어요. 기록은 선생님 자리에만 올라가요.');
                    } catch (error) {
                        showToast(loginHint(error));
                    }
                }}>구글 로그인</Btn>}
                {data.auth?.uid && <p>{data.auth.name ? `${data.auth.name} 선생님으로 연결됐어요.` : '구글 계정으로 연결됐어요.'}</p>}
                {data.auth?.uid && <CloudPull showToast={showToast} />}
                {data.auth?.uid && <Btn className="chip" onClick={() => signOutFirebase().then(() => showToast('로그아웃했어요. 이 기기 기록은 남아 있어요.'))}>로그아웃</Btn>}
                <Btn className="chip" onClick={() => loadDemo().then((saved) => { if (!saved?.storageFailed) showToast('예시 학급을 불러왔어요. 설정에서 지울 수 있어요.'); })}>예시 학급 불러오기</Btn>
                <p>기록을 모두 지우려면 아래 칸에 삭제 라고 적어 주세요. 예전 교무수첩 원본 키는 건드리지 않아요.</p>
                {gcal.enabled && gcal.mode === 'write' && (
                    <>
                        <p className="muted">구글에 올려 둔 일정을 지울지 골라 주세요.</p>
                        <div className="gcal-modes" role="group" aria-label="구글에 올려 둔 일정">
                            <Btn
                                className={gcalWipe === 'keep' ? 'choice-tile on' : 'choice-tile'}
                                aria-pressed={gcalWipe === 'keep'}
                                onClick={() => setGcalWipe('keep')}
                            >구글 일정은 남기기</Btn>
                            <Btn
                                className={gcalWipe === 'drop' ? 'choice-tile on' : 'choice-tile'}
                                aria-pressed={gcalWipe === 'drop'}
                                onClick={() => setGcalWipe('drop')}
                            >구글에서도 지우기</Btn>
                        </div>
                    </>
                )}
                <input className="field" aria-label="삭제 확인" value={wipe} onChange={(event) => setWipe(event.target.value)} placeholder="삭제" />
                <Btn className="primary-btn block" style={{ marginTop: 8 }} disabled={wipe !== '삭제'} onClick={() => {
                    const plan = planRecordWipe(gcal, gcalWipe);
                    (async () => {
                        await settleGcalQueue();
                        if (plan.releaseBeforeClear) await disconnectGcal();
                        const saved = await clearAll();
                        if (saved?.storageFailed) return;
                        await settleGcalQueue();
                        if (plan.dropRemote) await disconnectGcal();
                        await forgetGcalLocal();
                        clearPeriodLocal();
                        showToast('이 앱의 기록을 지웠어요.');
                    })();
                }}>계정과 기록 삭제</Btn>
                <Btn className="chip block" style={{ marginTop: 12 }} aria-expanded={oldOpen} onClick={() => setOldOpen((open) => !open)}>{oldOpen ? '예전 교무수첩 접기' : '예전 교무수첩 펼치기'}</Btn>
                {oldOpen && (
                    <div>
                        {data.profile.migration ? (
                            <p>원본 칸 {data.profile.migration.counts.original} = 옮긴 {data.profile.migration.counts.moved} + 보관한 {data.profile.migration.counts.archived} + 이 기기에 둔 {data.profile.migration.counts.localOnly}</p>
                        ) : <p>아직 옮기지 않았어요. 원본은 이 기기에 그대로 있습니다.</p>}
                        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                            <Btn className="chip" onClick={() => { if (!downloadOriginal()) showToast('저장된 원본 백업이 없어요. 옮길 때 만들어져요.'); }}>원본 백업 다시 받기</Btn>
                            <Btn className="chip" onClick={() => {
                                const plan = previewLegacy(titles);
                                if (!plan || !plan.counts.original) { showToast('이 기기에서 예전 기록을 찾지 못했어요.'); return; }
                                applyLegacy(plan).then((saved) => { if (!saved?.storageFailed) showToast('예전 기록을 옮겼어요.'); });
                            }}>이 기기 기록 옮기기</Btn>
                        </div>
                        <Btn className="chip block" style={{ marginTop: 8 }} onClick={() => go('#/settings/legacy', { state: { appFrom: 'settings' } })}>보관함 보기</Btn>
                        <Btn className="chip block" style={{ marginTop: 8 }} onClick={() => forgetLegacyImports().then((saved) => { if (!saved?.storageFailed) showToast('옮긴 것만 지웠어요. 원본은 그대로예요.'); })}>옮긴 것 지우기</Btn>
                    </div>
                )}
                <div data-screen="public-path">
                    <Btn className="chip block" style={{ marginTop: 8 }} aria-expanded={publicOpen} onClick={() => setPublicOpen((open) => !open)}>{publicOpen ? '예전 공개 경로 접기' : '예전 공개 경로 펼치기'}</Btn>
                    {publicOpen && (
                        <div>
                            <p>예전 앱이 기록을 올려 둔 곳이 있어요. 로그인하지 않아도 열릴 수 있어서, 새 앱은 그곳에 쓰지 않아요.</p>
                            <p>옮긴 뒤에, 선생님이 확인하면 그 기록을 지울 수 있어요. 확인 전에는 아무것도 지우지 않아요.</p>
                            {!legacyCloudReady() && <p className="muted">지금 연결 설정이 없어서 목록을 열 수는 없어요. 설정이 오면 이 자리에서 개수를 보고, ‘지우기’라고 적은 뒤에만 지웁니다.</p>}
                            {legacyCloudReady() && (
                                <>
                                    <Btn className="chip" onClick={async () => {
                                        try { setPublicInfo(await listLegacyPublic()); }
                                        catch { showToast('목록을 열지 못했어요. 로그인 상태를 봐 주세요.'); }
                                    }}>목록 불러오기</Btn>
                                    {publicInfo?.groups && (
                                        <ul>
                                            {publicInfo.groups.map((group) => <li key={group.name}>{publicLabel(group.name)} {group.count}개</li>)}
                                        </ul>
                                    )}
                                    <input className="field" aria-label="확인 문장" placeholder="지우기" value={phrase} onChange={(event) => setPhrase(event.target.value)} />
                                    <Btn className="primary-btn block" style={{ marginTop: 8 }} disabled={phrase !== CONFIRM_PHRASE} onClick={async () => {
                                        try {
                                            const result = await deleteLegacyPublic(phrase);
                                            showToast(`${result.removed}개를 지웠어요.`);
                                            setPhrase('');
                                        } catch (error) {
                                            showToast(error.message || '지우지 않았어요.');
                                        }
                                    }}>공개 경로 기록 지우기</Btn>
                                </>
                            )}
                        </div>
                    )}
                </div>
            </section>
            <StoreGuideSection />
            </>)}

            {sec === 'calendar' && <GcalSettings />}
        </div>
    );
}

/* G1: 오늘 화면의 자료 저장·보호 안내를 숨긴 뒤 다시 여는 곳, 5분 시작 가이드, 교육 사이트 바로가기 고치기. */
function StoreGuideSection() {
    const { go } = useUi();
    const onboard = useOnboard();
    const [guide, setGuide] = useState(false);
    const [links, setLinks] = useState(false);
    const shown = onboard.notice !== 'hidden';
    return (
        <section className="glass" style={{ padding: 14 }} data-screen="store-guide">
            <h2 className="title-font" style={{ marginTop: 0 }}>자료 저장·보호</h2>
            <p>기록은 먼저 이 기기에 남고, 민감한 낱말이 든 기록은 이 기기에만 둬요. 구글로 로그인하면 나머지가 내 계정 칸에 올라가요.</p>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <Btn className={shown ? 'chip on' : 'chip'} aria-pressed={shown} data-store-reopen="1" onClick={() => { if (!shown) { setNotice('open'); go('#/today'); } else setNotice('hidden'); }}>{shown ? '오늘 화면에 안내 보이는 중' : '오늘 화면에 안내 다시 보이기'}</Btn>
                <Btn className="chip" data-guide="settings" onClick={() => setGuide(true)}>5분 시작 가이드</Btn>
                <Btn className="chip" data-edu-edit="settings" onClick={() => setLinks(true)}>교육 사이트 바로가기 고치기</Btn>
            </div>
            {guide && <GuideSheet onClose={() => setGuide(false)} />}
            {links && <LinksSheet onClose={() => setLinks(false)} />}
        </section>
    );
}

export function RosterSettings() {
    const { data, showToast } = useUi();
    const [names, setNames] = useState(() => slotsFromStudents(data.students));
    const [slotRead, setSlotRead] = useState(null);
    const [slotKey, setSlotKey] = useState(0);
    function leave() {
        if (history.state?.rosterFrom === 'settings') history.back();
        else location.replace('#/settings');
    }
    return (
        <section className="glass" style={{ padding: 14 }}>
            <h2 className="title-font" style={{ marginTop: 0 }}>명단</h2>
            <h3 style={{ margin: '0 0 4px' }}>명렬 붙여넣기</h3>
            <p className="muted" style={{ marginTop: 0 }}>엑셀·한글 표·나이스 화면에서 복사한 명단을 그대로 붙여 넣으세요. 번호가 없으면 차례로 매기고, 남학생 1번·여학생 51번처럼 띄운 번호도 그대로 써요. {MAX_STUDENTS}명까지 받아요.</p>
            <RosterPaste data={data} showToast={showToast} onSaved={leave} />
            <h3 style={{ margin: '16px 0 4px' }}>칸에서 고치기</h3>
            <p className="muted" style={{ marginTop: 0 }}>1번부터 32번까지 칸이 열려 있어요. 있는 이름은 그 번호에 채워 두었습니다.</p>
            <RosterSlots names={names} onChange={(next) => { setNames(next); setSlotRead(null); }} />
            <Btn className="primary-btn block" style={{ marginTop: 8 }} onClick={async () => {
                const read = readRosterText(rosterTextFromSlots(names));
                /* 이름이 바뀌거나 빠지는 학생이 있으면 '이렇게 넣을게요'를 먼저 보여 줍니다. 그대로이거나 새로 넣기만 하면 바로 저장합니다. */
                if (!quietSave(data, read)) {
                    setSlotKey((n) => n + 1);
                    setSlotRead(read);
                    return;
                }
                const parsed = await replaceRoster(read.rows.map(({ no, name, sex }) => ({ no, name, sex })));
                if (parsed?.storageFailed) return;
                showToast('명단을 저장했어요.');
                leave();
            }}>명단 저장</Btn>
            {slotRead && <RosterPreview key={slotKey} data={data} read={slotRead} showToast={showToast} onCancel={() => setSlotRead(null)} onSaved={leave} />}
        </section>
    );
}

export function Legacy() {
    const { data, route, go } = useUi();
    const pages = [...data.legacyPages, ...data.local.pages];
    const current = pages.find((row) => row.id === `p${route.params.page}` || row.id === route.params.page);
    if (!route.params.page) {
        return (
            <div style={{ display: 'grid', gap: 8 }}>
                <p>새 화면으로 옮기지 못한 쪽이에요. 읽기만 되고, 고치지는 않아요.</p>
                {pages.map((row) => (
                    <Btn key={row.id} block className="glass" style={{ padding: 12, textAlign: 'left' }} onClick={() => go(row.id.startsWith('p') ? `#/legacy/${row.id.slice(1)}` : '#/settings/legacy', { state: { appFrom: 'legacy' } })}>
                        {titles[row.id.replace('p', '')] || row.title || row.id}
                    </Btn>
                ))}
                {!pages.length && <p className="muted">보관함에 넣은 쪽이 없어요.</p>}
            </div>
        );
    }
    return (
        <div>
            <h2 className="title-font">{current?.title || titles[route.params.page] || `${route.params.page}쪽`}</h2>
            {!current && <p>이 쪽은 보관함에 없어요. 비어 있었거나, 새 화면으로 이미 옮겨졌어요.</p>}
            {current && Object.entries(current.raw || {}).map(([key, value]) => (
                <p key={key}><strong>{key}</strong> {typeof value === 'string' ? value : JSON.stringify(value)}</p>
            ))}
        </div>
    );
}

const PULL_FAIL = {
    login: '로그인한 뒤에 받을 수 있어요.',
    push: '이 기기에서 아직 못 올린 변경이 있어 멈췄어요. 인터넷을 확인하고 다시 눌러 주세요. 이 기기 자료는 그대로예요.',
    pull: '클라우드에서 받지 못했어요. 이 기기 자료는 그대로예요.',
    backup: '보관할 공간이 없어 멈췄어요. 이 기기 자료는 그대로예요.',
    save: '이 기기에 저장하지 못했어요. 공간을 비운 뒤 다시 해 주세요.',
};

function syncLabel(at) {
    if (!at) return '아직 받아 온 적 없어요';
    const d = new Date(at);
    const parts = new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false }).format(d);
    return `마지막 동기화 ${parts}`;
}

/** 설정 › 로그인: 클라우드 최신 상태로 이 기기를 맞춥니다. 안 올린 변경은 먼저 올리고, 지금 자료는 보관해 둡니다. */
function CloudPull({ showToast }) {
    const [busy, setBusy] = useState(false);
    const at = lastSyncAt();
    return (
        <div className="cloud-pull" data-screen="cloud-pull">
            <Btn className="choice-tile" data-cloud-pull disabled={busy} aria-busy={busy} onClick={async () => {
                if (busy) return;
                if (!window.confirm('클라우드에 있는 최신 자료로 이 기기를 맞출까요?\n아직 안 올린 변경은 먼저 올리고, 지금 이 기기 자료는 따로 보관해 둬요.')) return;
                setBusy(true);
                try {
                    const result = await pullFromCloudNow();
                    showToast(result.ok ? (result.dropped ? `클라우드 최신 상태로 맞췄어요. 다른 기기에서 지운 ${result.dropped}개는 뺐고, 이전 자료는 보관해 뒀어요.` : '클라우드 최신 상태로 맞췄어요.') : PULL_FAIL[result.reason] || PULL_FAIL.pull);
                } finally {
                    setBusy(false);
                }
            }}>
                <span>{busy ? '받는 중…' : '클라우드에서 다시 받기'}</span>
            </Btn>
            <p className="muted" data-last-sync>{syncLabel(at)}</p>
        </div>
    );
}
