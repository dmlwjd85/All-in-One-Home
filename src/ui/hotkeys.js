/** 단축키. / 키는 쨈 버튼과 같은 빠른 입력창을 엽니다. ? 는 목록입니다.
    새로 설치한 기기에는 t·a·s·d·m·n·f 같은 기본 이동 키를 둡니다(fallback).
    이 버전 전부터 쓰던 기기는 예전처럼 / 와 ? 만 두고(legacy), 고르거나 비워 둔 값은 그대로 지킵니다.
    값은 이 기기에만 둡니다. Ctrl·Command·Alt 조합은 브라우저 몫이라 받지 않습니다. */

const STORAGE_KEY = 'ssug-gyomu-hotkeys';
/** 기본 키를 어느 쪽으로 볼지: 'fresh'(새 기본) 또는 'legacy'(예전 기본, / 와 ? 만). 새로 더한 키입니다. */
export const HOTKEY_SEED_KEY = 'ssug-gyomu-hotkeys-seed';
/** 저장 모양 판. 2부터는 빠진 칸을 새 기본으로 채웁니다. */
const STORE_VERSION = 2;

export const HOTKEY_ACTIONS = [
    { id: 'plus', label: '쨈 빠른 입력', group: '동작', fallback: '/', legacy: '/' },
    { id: 'help', label: '단축키 목록', group: '동작', fallback: '?', legacy: '?' },
    { id: 'search', label: '찾기', group: '동작', fallback: 'f' },
    { id: 'brief', label: '오늘 브리핑', group: '동작', fallback: 'b' },
    { id: 'today', label: '오늘', group: '이동', fallback: 't', href: '#/today' },
    { id: 'attend', label: '출결', group: '이동', fallback: 'a', href: '#/attend' },
    { id: 'homework', label: '과제 체크', group: '이동', fallback: '', href: '#/homework' },
    { id: 'schedule', label: '일정', group: '이동', fallback: 's', href: '#/schedule' },
    { id: 'todo', label: '할 일·메모', group: '이동', fallback: 'd', href: '#/todo' },
    { id: 'work', label: '업무·예산', group: '이동', fallback: 'w', href: '#/work' },
    { id: 'minutesList', label: '회의록', group: '이동', fallback: 'm', href: '#/minutes' },
    { id: 'notice', label: '알림장', group: '이동', fallback: '', href: '#/notice' },
    { id: 'students', label: '학생 기록', group: '이동', fallback: '', href: '#/students' },
    { id: 'neis', label: '나이스 모아 보기', group: '이동', fallback: '', href: '#/students/neis' },
    { id: 'tools', label: '수업 도구', group: '이동', fallback: 'c', href: '#/tools' },
    { id: 'settings', label: '설정', group: '이동', fallback: '', href: '#/settings' },
    { id: 'quick:상담', label: '상담 적기', group: '자주 쓰는 일', fallback: '' },
    { id: 'quick:할 일', label: '할 일 적기', group: '자주 쓰는 일', fallback: '' },
    { id: 'quick:일정', label: '일정 적기', group: '자주 쓰는 일', fallback: '' },
    { id: 'memo', label: '메모 적기', group: '자주 쓰는 일', fallback: 'n' },
    { id: 'message', label: '메시지 붙여넣기', group: '자주 쓰는 일', fallback: '' },
    { id: 'minutes', label: '회의록 적기', group: '자주 쓰는 일', fallback: '' },
    { id: 'evals', label: '평가 기록', group: '자주 쓰는 일', fallback: 'e', href: '#/students/eval' },
    { id: 'tool:timer', label: '타이머', group: '수업 도구', fallback: '1', href: '#/tools/timer' },
    { id: 'tool:lottery', label: '제비뽑기', group: '수업 도구', fallback: '2', href: '#/tools/lottery' },
    { id: 'tool:wheel', label: '돌림판', group: '수업 도구', fallback: '3', href: '#/tools/wheel' },
    { id: 'tool:vote', label: '학급투표', group: '수업 도구', fallback: '4', href: '#/tools/vote' },
    { id: 'tool:board', label: '판서', group: '수업 도구', fallback: '5', href: '#/tools/board' },
];

/* 규칙: 메뉴(ui/menu.js MENU)에 화면을 하나 더하면 여기 '이동' 묶음에도 같은 이름·주소로 하나 더합니다.
   하단 탭에 고를 수 있는 화면(ui/tabSlots.js TAB_POOL)도 모두 단축키가 있어야 합니다. 검사(check:quality)가 지킵니다.
   기본 키(fallback)는 새로 설치했거나 「기본값으로 되돌리기」를 누른 기기에 쓰입니다. 선생님이 저장해 둔 키는 바꾸지 않습니다:
   저장값에 있는 칸(비워 둔 칸 포함)은 그대로이고, 저장값에 없는 새 칸에만 기본 키가 들어가며, 그 키가 선생님 키와 겹치면 비워 둡니다.
   수업 도구 기본 키: C 수업 도구, 1 타이머 · 2 제비뽑기 · 3 돌림판 · 4 학급투표 · 5 판서. */

const LABELS = {
    ArrowUp: '위',
    ArrowDown: '아래',
    ArrowLeft: '왼쪽',
    ArrowRight: '오른쪽',
};

function liveStorage() {
    try {
        if (typeof localStorage === 'undefined') return null;
        return localStorage;
    } catch {
        return null;
    }
}

function readStore(storage) {
    return storage || liveStorage();
}

function dedupeHotkeys(map, explicit) {
    const next = {};
    const owner = new Map();
    for (const action of HOTKEY_ACTIONS) {
        const key = typeof map?.[action.id] === 'string' ? map[action.id] : '';
        next[action.id] = key;
        if (!key) continue;
        if (!owner.has(key)) {
            owner.set(key, action.id);
            continue;
        }
        const prev = owner.get(key);
        if (explicit?.has(action.id) && !explicit?.has(prev)) {
            next[prev] = '';
            owner.set(key, action.id);
        } else {
            next[action.id] = '';
        }
    }
    return next;
}

function readSeed(storage) {
    try {
        const value = readStore(storage)?.getItem?.(HOTKEY_SEED_KEY);
        return value === 'legacy' || value === 'fresh' ? value : '';
    } catch {
        return '';
    }
}

function writeSeed(value, storage) {
    try { readStore(storage)?.setItem?.(HOTKEY_SEED_KEY, value); } catch { /* 못 남겨도 지금 화면은 그대로 씁니다. */ }
}

/** 새 기본 키(새로 설치한 기기). legacy가 true면 예전 기본(/ 와 ? 만)입니다. */
export function defaultHotkeys({ legacy = false } = {}) {
    const map = {};
    for (const action of HOTKEY_ACTIONS) map[action.id] = legacy ? (action.legacy || '') : action.fallback;
    return dedupeHotkeys(map);
}

/** 예전 기본. 이 버전 전부터 쓰던 기기에서 저장해 둔 값이 없을 때 씁니다. */
export function legacyHotkeys() {
    return defaultHotkeys({ legacy: true });
}

/**
 * 이 기기를 새 설치로 볼지 정합니다. 앱이 자료를 처음 읽은 뒤 한 번 부릅니다.
 * 저장한 단축키가 없고 표시도 없을 때만 정합니다: 이미 시작한 기기(started)는 예전 기본을 지키고, 아니면 새 기본입니다.
 * 이미 저장한 값이나 표시가 있으면 아무것도 바꾸지 않습니다. 돌려준 값이 'legacy'·'fresh'면 새로 정한 것입니다.
 */
export function seedHotkeys(started, storage) {
    if (readSeed(storage)) return '';
    let saved = null;
    try { saved = readStore(storage)?.getItem?.(STORAGE_KEY); } catch { saved = null; }
    const seed = started || saved ? 'legacy' : 'fresh';
    writeSeed(seed, storage);
    if (seed === 'legacy' && !saved) notifyHotkeys();
    return seed;
}

export function isStoredHotkey(value) {
    if (value === '') return true;
    if (typeof value !== 'string') return false;
    if (value.length === 1) return value !== ' ' && value !== '\n' && value !== '\t';
    if (/^Arrow(Up|Down|Left|Right)$/.test(value)) return true;
    if (/^F(?:2|4|8|9)$/.test(value)) return true;
    return false;
}

export function loadHotkeys(storage) {
    let saved = null;
    try {
        const raw = readStore(storage)?.getItem?.(STORAGE_KEY);
        if (raw) saved = JSON.parse(raw);
    } catch {
        saved = null;
    }
    const seed = readSeed(storage);
    if (!saved || typeof saved !== 'object') return defaultHotkeys({ legacy: seed === 'legacy' });
    /* 판 2 전의 저장값은 그때의 기본(/ 와 ? 만)에 덮어 봅니다. 그래야 비워 둔 칸에 새 글자 키가 끼어들지 않습니다. */
    const base = defaultHotkeys({ legacy: saved._v !== STORE_VERSION });
    const explicit = new Set();
    for (const action of HOTKEY_ACTIONS) {
        if (Object.prototype.hasOwnProperty.call(saved, action.id) && isStoredHotkey(saved[action.id])) {
            base[action.id] = saved[action.id];
            explicit.add(action.id);
        }
    }
    return dedupeHotkeys(base, explicit);
}

function notifyHotkeys() {
    try {
        if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
            window.dispatchEvent(new Event('ssug-gyomu-hotkeys-changed'));
        }
    } catch { /* 창이 없는 시험에서는 저장만 확인합니다. */ }
}

export function saveHotkeys(map, storage) {
    const out = { _v: STORE_VERSION };
    for (const action of HOTKEY_ACTIONS) {
        const value = map?.[action.id];
        out[action.id] = isStoredHotkey(value) ? value : '';
    }
    try {
        readStore(storage)?.setItem?.(STORAGE_KEY, JSON.stringify(out));
        notifyHotkeys();
        return true;
    } catch {
        return false;
    }
}

/** 기본 단축키로 되돌립니다. 예전부터 쓰던 기기도 새 기본(t·a·s·d·m·n·f)으로 바뀝니다. */
export function resetHotkeys(storage) {
    try { readStore(storage)?.removeItem?.(STORAGE_KEY); } catch { /* 지워지지 않아도 화면은 기본으로 돌립니다. */ }
    writeSeed('fresh', storage);
    notifyHotkeys();
    return defaultHotkeys();
}

/** 목록 화면에 보일 기본 키 한 줄씩. 예: [{ label: '오늘', key: 'T' }] */
export function defaultHotkeyRows() {
    const map = defaultHotkeys();
    return HOTKEY_ACTIONS.filter((action) => map[action.id]).map((action) => ({ id: action.id, label: action.label, key: hotkeyLabel(map[action.id]) }));
}

/** 사이드바 안내. 저장된 쨈 빠른 입력 키를 따르고, 키가 없으면 기본 빗금을 말하지 않습니다. */
export function kokHotkeyHint(map = loadHotkeys()) {
    const key = map?.plus || '';
    if (!key) return '쨈 빠른 입력 키는 아직 없어요. 설정에서 정해 주시면 돼요.';
    if (key === '/') return '기본으로 / 키를 누르면 쨈 빠른 입력이 열려요. 설정에서 바꿀 수 있어요.';
    return `${hotkeyLabel(key)} 키를 누르면 쨈 빠른 입력이 열려요. 설정에서 바꿀 수 있어요.`;
}

/** 단축키 설정 아래 안내. 목록 키와 발라 두기 키 모두 지금 저장된 값을 말합니다. */
export function hotkeyFootnote(map = loadHotkeys()) {
    const help = map?.help || '';
    const plus = map?.plus || '';
    const helpText = help ? `${hotkeyLabel(help)} 키` : '';
    const plusText = plus ? `${hotkeyLabel(plus)} 키` : '';
    if (!plus && !help) return '쨈 빠른 입력과 목록 키는 아직 없어요. 위에서 정해 주시면 돼요.';
    if (!plus) return `목록은 ${helpText}로도 볼 수 있어요. 쨈 빠른 입력 키는 아직 없어요.`;
    if (!help) return `쨈 빠른 입력은 ${plusText}로 열려요. 목록 키는 아직 없어요.`;
    if (plus === '/' && help === '?') return '목록은 ? 키로도 볼 수 있어요. 기본으로는 / 키가 쨈 빠른 입력을 엽니다.';
    return `목록은 ${helpText}로도 볼 수 있어요. 쨈 빠른 입력은 ${plusText}로 열려요.`;
}

/** 키보드가 없는 화면. 휴대폰에서 열릴 키도 저장된 값을 따릅니다. */
export function hotkeyPhoneNote(map = loadHotkeys()) {
    const plus = map?.plus || '';
    if (!plus) return '키보드가 있을 때 쓸 수 있어요. 컴퓨터에서는 여기서 키를 정하고, 휴대폰에서는 쨈 빠른 입력 키가 아직 없어요.';
    if (plus === '/') return '키보드가 있을 때 쓸 수 있어요. 컴퓨터에서는 여기서 키를 정하고, 휴대폰에서는 기본으로 / 키가 쨈 빠른 입력을 엽니다.';
    return `키보드가 있을 때 쓸 수 있어요. 컴퓨터에서는 여기서 키를 정하고, 휴대폰에서는 ${hotkeyLabel(plus)} 키가 쨈 빠른 입력을 엽니다.`;
}

export function assignHotkey(map, id, key) {
    const next = { ...defaultHotkeys(), ...map, [id]: key };
    let movedFrom = '';
    if (key) {
        for (const action of HOTKEY_ACTIONS) {
            if (action.id !== id && next[action.id] === key) {
                next[action.id] = '';
                movedFrom = action.label;
            }
        }
    }
    return { map: next, movedFrom };
}

export function hotkeyLabel(key) {
    if (!key) return '없음';
    if (LABELS[key]) return LABELS[key];
    if (/^[a-z]$/.test(key)) return key.toUpperCase();
    return key;
}

/** 브라우저가 먼저 가져가는 기능키. 찾기, 주소창, 새로고침, 전체화면 같은 키입니다. */
const BROWSER_FN = new Set(['F1', 'F3', 'F5', 'F6', 'F7', 'F10', 'F11', 'F12']);

export function browserFunctionKey(event) {
    return BROWSER_FN.has(event?.key);
}

/** 키를 기다리는 칸에서도 Tab과 Shift+Tab, 수정 키 단독은 그대로 둡니다. */
export function passesThroughCapture(event) {
    if (!event) return false;
    if (event.key === 'Tab') return true;
    return event.key === 'Shift' || event.key === 'Control' || event.key === 'Alt' || event.key === 'Meta';
}

export function hotkeyFromEvent(event) {
    if (!event || event.ctrlKey || event.metaKey || event.altKey) return '';
    if (event.isComposing || event.key === 'Process' || event.key === 'Unidentified' || event.key === 'Dead') return '';
    const key = event.key;
    if (!key) return '';
    if (['Shift', 'Control', 'Alt', 'Meta', 'CapsLock', 'NumLock', 'ScrollLock', 'Escape', 'Tab', 'Enter', ' '].includes(key)) return '';
    if (key === 'Backspace' || key === 'Delete') return '';
    if (browserFunctionKey(event)) return '';
    if (/^[a-zA-Z]$/.test(key)) return key.toLowerCase();
    if (key.length === 1) return key;
    if (/^Arrow(Up|Down|Left|Right)$/.test(key)) return key;
    if (/^F(?:2|4|8|9)$/.test(key)) return key;
    return '';
}

export function browserCombo(event) {
    return Boolean(event && (event.ctrlKey || event.metaKey || event.altKey) && event.key && !['Control', 'Meta', 'Alt', 'Shift'].includes(event.key));
}

export function clearsHotkey(event) {
    const key = event?.key;
    return key === 'Backspace' || key === 'Delete';
}

function typingElement(el) {
    if (!el || !el.tagName) return false;
    if (el.isContentEditable) return true;
    const tag = String(el.tagName).toUpperCase();
    if (tag === 'TEXTAREA' || tag === 'SELECT') return true;
    if (tag !== 'INPUT') return false;
    const type = String((typeof el.getAttribute === 'function' ? el.getAttribute('type') : el.type) || 'text').toLowerCase();
    return ['', 'text', 'search', 'email', 'url', 'tel', 'password', 'number'].includes(type);
}

/** 글자 칸과 한글 조합 중에는 단축키를 쉬게 합니다. */
export function shortcutBlocked(event) {
    if (!event || event.repeat) return true;
    if (event.isComposing || event.key === 'Process' || event.keyCode === 229) return true;
    const target = event.target;
    if (target && typeof target.closest === 'function' && target.closest('[data-hotkey-capture]')) return true;
    if (typingElement(target)) return true;
    return false;
}

/** 대화상자(모달)가 떠 있는지. 쨈 빠른 입력창은 모달이 아니라 셈하지 않습니다. */
export function modalOpen(doc = typeof document !== 'undefined' ? document : null) {
    try {
        return Boolean(doc?.querySelector?.('[aria-modal="true"], .sheet-back'));
    } catch {
        return false;
    }
}

export function matchHotkey(event, map = loadHotkeys()) {
    if (shortcutBlocked(event)) return '';
    const key = hotkeyFromEvent(event);
    if (!key) return '';
    for (const action of HOTKEY_ACTIONS) {
        if (map?.[action.id] === key) return action.id;
    }
    return '';
}

export function hotkeysAvailable() {
    if (typeof window === 'undefined') return true;
    try {
        if (typeof window.matchMedia === 'function' && window.matchMedia('(any-pointer: fine), (hover: hover)').matches) return true;
    } catch { /* 미디어를 못 물으면 너비로 가릅니다. */ }
    // 마우스가 없다고 나오는 브라우저라도, 넓고 긴 화면이면 키보드가 있는 쪽으로 봅니다.
    const width = window.innerWidth || 0;
    const height = window.innerHeight || 0;
    return width >= 900 && height >= 700;
}
