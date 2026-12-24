/** 업무·예산과 한 해치 자료를 실제 브라우저로 봅니다.
    판(시안1) → 업무를 누르면 장부(시안2) → 그 아래 1년 흐름(시안3), 지출 적기·단계 바꾸기·예산 적기,
    한 해 쌓인 자료로도 화면이 길어지지 않는지, 기능 설명 말풍선, 새 학년으로 넘어가기. */
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import puppeteer from 'puppeteer-core';
import { measureContrast } from './harness/contrast.mjs';
import { workToNote } from '../src/lib/work.js';

const freePort = () => new Promise((ok, fail) => {
    const srv = createServer();
    srv.once('error', fail);
    srv.listen(0, '127.0.0.1', () => { const { port: p } = srv.address(); srv.close(() => ok(p)); });
});
const port = await freePort();
const origin = `http://127.0.0.1:${port}/`;
const shots = process.env.SHOT_DIR || 'shots-work';
mkdirSync(shots, { recursive: true });
const failures = [];
const check = (ok, message) => { if (!ok) failures.push(message); };
const delay = (ms) => new Promise((r) => setTimeout(r, ms));
const preview = spawn(process.execPath, [resolve('node_modules/vite/bin/vite.js'), 'preview', '--host', '127.0.0.1', '--port', String(port), '--strictPort'], { stdio: 'pipe' });
for (let i = 0; i < 100; i += 1) { try { if ((await fetch(origin)).ok) break; } catch { /* 기다립니다 */ } await delay(150); }
const browser = await puppeteer.launch({ executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome', headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const timer = setTimeout(() => { console.error('시간 초과'); process.exit(1); }, 6 * 60 * 1000);

/* ── 한 해치 자료 ── */
const day = (i) => new Date(Date.UTC(2026, 2, 2) + i * 86400000).toISOString().slice(0, 10);
const students = Array.from({ length: 26 }, (_, i) => ({ id: `s${i + 1}`, no: i + 1, name: `학생${'가나다라마바사아자차카타파하거너더러머버서어저처커터'[i]}`, active: true }));
const spend = (id, date, title, amount, state, line = '') => ({ id, date, title, amount, state, line, memo: '', at: 1, gone: false });
const duty = (id, name, color, total, words, spends, order) => workToNote({ id, name, color, year: 2026, total, words, memo: '', order, at: 1, lines: [], spends, links: {} }, 1);
const year = (full) => ({
    profile: { className: '6학년 3반', schoolYear: 2026, classSize: 26, started: true, guest: true, demo: false, theme: 'light', periodStarts: ['09:00', '09:40', '10:30', '11:20', '13:10', '14:00', '14:50', '15:40'], ttEdited: [], checkedDates: [], academic: {}, settingsAts: {}, settingsAt: 0 },
    students,
    attendance: [], records: full ? Array.from({ length: 320 }, (_, i) => ({ id: `r${i}`, sid: `s${(i % 8) + 1}`, date: day(i), at: `${day(i)}T06:00:00.000Z`, kind: '관찰', tags: ['학습'], text: '발표 자료를 스스로 찾아 내용을 알기 쉽게 정리함.', source: 'app', ...(i > 300 ? { kind: '상담', follow: day(i + 25) } : {}) })) : [],
    events: [{ id: 'e1', title: '체육대회', date: '2026-09-18', kind: '학급' }, { id: 'e2', title: '졸업식 리허설', date: '2027-02-09', kind: '학급' }],
    todos: full ? [...Array.from({ length: 320 }, (_, i) => ({ id: `t${i}`, title: `가정통신문 수합 ${i}`, due: day(i), done: true, doneOn: day(i), doneHm: '15:00' })), { id: 'live', title: '졸업앨범 확인', due: '2027-02-09', done: false }] : [],
    notes: [
        ...(full ? [
            duty('work-a', '체육', 'sky', 2400000, ['체육'], Array.from({ length: 24 }, (_, i) => spend(`a${i}`, day(i * 12), `체육용품 ${i + 1}`, 70000, i % 3 ? 'done' : 'ask')), 0),
            duty('work-b', '6학년', 'green', 1950000, ['6학년'], [spend('b1', '2026-05-01', '학년 간식', 300000, 'done')], 1),
            duty('work-c', '수학여행', 'peach', 3200000, ['수학여행'], [spend('c1', '2026-10-01', '버스비', 1820000, 'done')], 2),
            duty('work-d', '졸업', 'rose', 1800000, ['졸업'], [spend('d1', '2026-12-18', '앨범', 1040000, 'ask')], 3),
            ...Array.from({ length: 30 }, (_, i) => ({ id: `meet-${i}`, title: '학년 협의회', date: day(i * 10), text: '1. 다음 달 행사 협의', tags: ['회의록'], updatedAt: `${day(i * 10)}T06:00:00.000Z` })),
        ] : []),
    ],
    homework: [], notices: [], timetable: {}, inbox: full ? Array.from({ length: 13 }, (_, i) => ({ id: `msg${i}`, kind: '일정', title: `지난 안내 ${i}`, date: day(i * 5), warning: '확인', at: `${day(i * 5)}T00:00:00.000Z`, source: 'msg' })) : [],
    goals: { n: 3, nAt: 0, days: {} }, auth: null, tip: { hidden: [], seen: [], closes: {}, snooze: '' },
});

async function open({ width, when, hash, full = true, theme = 'light', query = '' }) {
    const context = await browser.createBrowserContext();
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.setViewport({ width, height: width < 600 ? 844 : 860, hasTouch: width < 600 });
    await page.evaluateOnNewDocument((iso, mode) => {
        const Real = Date;
        const off = Real.parse(iso) - Real.now();
        window.Date = class extends Real { constructor(...a) { if (a.length) super(...a); else super(Real.now() + off); } static now() { return Real.now() + off; } };
        try { localStorage.setItem('ssug-gyomu-skin', 'cork'); localStorage.setItem('ssug-gyomu-theme', mode); localStorage.setItem('ssug-gyomu-key-sound-notice', '1'); } catch { /* */ }
    }, `${when}:00+09:00`, theme);
    await page.goto(`${origin}?brief=0`, { waitUntil: 'networkidle2', timeout: 60000 });
    await page.evaluate(async (text) => {
        const put = (name, value) => new Promise((ok, no) => {
            const r = indexedDB.open(name, 1);
            r.onupgradeneeded = () => { if (!r.result.objectStoreNames.contains('kv')) r.result.createObjectStore('kv'); };
            r.onerror = () => no(r.error);
            r.onsuccess = () => { const t = r.result.transaction('kv', 'readwrite'); t.objectStore('kv').put(value, 'state'); t.oncomplete = () => { r.result.close(); ok(); }; };
        });
        await put('ssug-gyomu', JSON.parse(text));
        await put('ssug-gyomu-local', { records: [], notes: [], events: [], todos: [], notices: [], homework: [], contacts: [], pages: [], backup: null });
    }, JSON.stringify(year(full)));
    page.show = async (to) => {
        await page.goto('about:blank');
        await page.goto(`${origin}?brief=0${query}${to}`, { waitUntil: 'networkidle2', timeout: 60000 });
        await delay(700);
    };
    page.errors = errors;
    await page.show(hash);
    return page;
}
const screens = (page) => page.evaluate(() => [...document.querySelectorAll('.main, body, html')].reduce((a, e) => Math.max(a, e.scrollHeight), 0) / innerHeight);
const wide = (page) => page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
const tapText = (page, selector, text) => page.evaluate((s, t) => { const el = [...document.querySelectorAll(s)].find((node) => node.innerText.includes(t)); el?.click(); return Boolean(el); }, selector, text);
const type = async (page, selector, text) => { await page.click(selector); await page.keyboard.type(text); };

/* 1. 빈 화면에서 업무를 만들고 돈을 적기 */
{
    const page = await open({ width: 390, when: '2026-10-23T08:42', hash: '#/work', full: false });
    check(await page.$('[data-work-preset="수학여행"]') && await page.$('[data-work-preset="졸업"]'), '처음 화면에 고를 업무가 없습니다.');
    await page.click('[data-work-preset="체육"]');
    await page.waitForSelector('.wk-card', { timeout: 5000 });
    await page.click('.wk-card');
    await page.waitForSelector('[data-screen="work-detail"]', { timeout: 5000 });
    await type(page, '.wk-spend input', '배구공 12개 38만4천원 품의');
    check((await page.$eval('.wk-read', (el) => el.innerText)).includes('384,000원 · 품의'), '적는 동안 읽은 금액·단계를 보여 주지 않습니다.');
    await page.click('[data-role="work-spend-save"]');
    await page.waitForSelector('.wk-row .wk-state[data-state="ask"]', { timeout: 5000 });
    await page.click('.wk-row .wk-state');
    await page.waitForSelector('.wk-row .wk-state[data-state="done"]', { timeout: 5000 });
    await page.click('[data-role="work-budget"]');
    await page.waitForSelector('.wk-sheet', { timeout: 5000 });
    const amount = await page.evaluate(() => { const input = [...document.querySelectorAll('.wk-sheet input')].find((el) => el.inputMode === 'numeric' || /금액|원/.test(el.placeholder)); input?.focus(); return Boolean(input); });
    check(amount, '예산 금액 칸이 없습니다.');
    await page.keyboard.type('240만');
    await page.click('[data-role="work-save"]');
    await delay(500);
    const left = await page.$eval('.wk-fig.is-left', (el) => el.innerText);
    check(left.includes('2,016,000원'), `남은 돈이 다릅니다: ${left}`);
    const order = await page.evaluate(() => ['.wk-ledger', '[data-screen="work-flow"]', '.wk-items'].map((s) => document.querySelector(s)?.getBoundingClientRect().top));
    check(order[0] < order[1] && order[1] < order[2], `장부 아래에 1년 흐름이 있어야 합니다: ${order}`);
    await page.show('#/work');
    check((await page.$eval('.wk-card', (el) => el.innerText)).includes('2,016,000원 남음'), '새로 열면 적은 돈이 사라집니다.');
    check(!page.errors.length, `화면 오류: ${page.errors[0]}`);
    await page.browserContext().close();
}

/* 2. 한 해치 자료에서 화면 길이 */
const LIMIT = { 390: { '#/work': 1.8, '#/work/work-a': 3, '#/todo': 2.4, '#/students/1': 3.2, '#/minutes': 2 }, 1280: { '#/work': 1.2, '#/work/work-a': 1.9, '#/todo': 1.7, '#/students/1': 2.4, '#/minutes': 1.6 } };
for (const width of [390, 1280]) for (const theme of ['light', 'dark']) {
    const page = await open({ width, when: '2027-02-08T08:42', hash: '#/work', theme });
    for (const [hash, limit] of Object.entries(LIMIT[width])) {
        await page.show(hash);
        const [long, over] = [await screens(page), await wide(page)];
        check(long <= limit, `${width}px ${theme} ${hash} 화면이 너무 깁니다: ${long.toFixed(1)}화면(한도 ${limit})`);
        check(over <= 0, `${width}px ${theme} ${hash} 가로로 넘칩니다: ${over}px`);
        await page.screenshot({ path: `${shots}/${width}-${theme}-${hash.replace(/[^a-z0-9]/gi, '_')}.png` });
    }
    await page.show('#/work');
    const seen = await page.evaluate(() => [...document.querySelectorAll('.wk-card')].filter((el) => el.getBoundingClientRect().bottom <= innerHeight - (innerWidth < 600 ? 70 : 0)).length);
    check(seen === 4, `${width}px ${theme} 업무 네 개가 한 화면에 다 보이지 않습니다: ${seen}개`);
    if (theme === 'light') {
        await page.show('#/todo');
        await page.click('[data-fold-list="inbox"] .fold-list-head');
        await delay(200);
        check(await tapText(page, '[data-fold-list="inbox"] .fold-list-tools button', '날짜 지난'), '날짜 지난 임시보관함을 한 번에 비우는 단추가 없습니다.');
        await delay(500);
        check(!(await page.$('[data-fold-list="inbox"]')), '날짜 지난 임시보관함이 비워지지 않습니다.');
    }
    check(!page.errors.length, `${width}px ${theme} 화면 오류: ${page.errors[0]}`);
    await page.browserContext().close();
}

/* 2-1. 접어 둔 것을 모두 펼치고 창까지 열어도 글자가 읽히는지 */
let contrastChecked = 0;
for (const width of [390, 1280]) for (const theme of ['light', 'dark']) {
    const page = await open({ width, when: '2027-02-08T08:42', hash: '#/work', theme });
    const audit = async (label) => {
        const got = await measureContrast(page, { all: true });
        contrastChecked += got.checked;
        for (const v of got.violations) check(false, `${width}px ${theme} ${label} 글자가 흐립니다: 「${v.text}」 ${v.ratio.toFixed(2)}<${v.need} ${v.fg} / ${v.bg}`);
        await page.screenshot({ path: `${shots}/open-${width}-${theme}-${label.replace(/[^a-z0-9가-힣]/gi, '_')}.png` });
    };
    for (const hash of ['#/work', '#/work/work-a', '#/work/work-d', '#/todo', '#/students', '#/students/1', '#/students/eval', '#/students/neis', '#/minutes', '#/notice', '#/homework', '#/today']) {
        await page.show(hash);
        await page.evaluate(() => { document.querySelectorAll('.fold-list-head[aria-expanded="false"], [data-role="work-add"], .card-sec-head[aria-expanded="false"]').forEach((el) => el.click()); });
        await delay(250);
        await audit(hash);
        check(await wide(page) <= 0, `${width}px ${theme} ${hash} 펼치면 가로로 넘칩니다.`);
    }
    await page.show('#/work/work-a');
    await page.click('[data-role="work-budget"]');
    await page.waitForSelector('.wk-sheet');
    await audit('예산 창');
    const colors = await page.evaluate(() => [...document.querySelectorAll('.wk-color')].map((el) => getComputedStyle(el).backgroundColor));
    check(colors.length === 7 && new Set(colors).size === 7, `${width}px ${theme} 업무 색 일곱 가지가 서로 달라 보이지 않습니다: ${[...new Set(colors)].join(' ')}`);
    await page.click('[data-role="work-split"]');
    await delay(150);
    check((await page.$eval('.wk-sheet', (el) => el.innerText)).includes('2,400,000원'), `${width}px ${theme} 세부 항목으로 바꾸면 적어 둔 예산이 사라져 보입니다.`);
    await audit('세부 예산 창');
    await page.show('#/work/work-a');
    await page.click('.wk-title');
    await page.waitForSelector('.wk-sheet');
    await audit('지출 창');
    await page.show('#/students/eval');
    await type(page, '.evals input', '4단원');
    await page.click('[data-role="eval-add"]');
    await page.waitForSelector('[data-screen="eval-entry"]', { timeout: 5000 });
    await audit('평가 적기');
    check(!page.errors.length, `${width}px ${theme} 펼친 화면 오류: ${page.errors[0]}`);
    await page.browserContext().close();
}

/* 3. 기능 설명: 마우스를 올리면, 휴대폰은 길게 누르면 */
{
    const page = await open({ width: 1280, when: '2027-02-08T08:42', hash: '#/work', query: '&help=1' });
    await page.mouse.move(5, 5);
    await page.hover('.wk-card');
    await page.waitForSelector('[data-role="help-tip"]', { timeout: 3000 }).catch(() => failures.push('마우스를 올려도 설명이 뜨지 않습니다.'));
    const inside = await page.evaluate(() => { const r = document.querySelector('[data-role="help-tip"]')?.getBoundingClientRect(); return !r || (r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight); });
    check(inside, '설명이 화면 밖으로 나갑니다.');
    await page.screenshot({ path: `${shots}/help-1280.png` });
    await page.mouse.move(5, 5);
    await delay(300);
    check(!(await page.$('[data-role="help-tip"]')), '마우스를 치워도 설명이 남습니다.');
    await page.browserContext().close();

    const phone = await open({ width: 390, when: '2027-02-08T08:42', hash: '#/work', query: '&help=1' });
    const box = await (await phone.$('.wk-card')).boundingBox();
    const at = [box.x + box.width / 2, box.y + 20];
    await phone.touchscreen.touchStart(...at);
    await delay(900);
    check(await phone.$('[data-role="help-tip"]'), '길게 눌러도 설명이 뜨지 않습니다.');
    await phone.screenshot({ path: `${shots}/help-390.png` });
    await phone.touchscreen.touchEnd();
    await delay(400);
    check(await phone.$('[data-screen="work-board"]'), '설명을 보려고 길게 눌렀는데 화면이 넘어갑니다.');
    await phone.touchscreen.tap(...at);
    await delay(200);
    await phone.touchscreen.tap(...at);
    await phone.waitForSelector('[data-screen="work-detail"]', { timeout: 3000 }).catch(() => failures.push('짧게 눌러도 업무가 열리지 않습니다.'));
    await phone.browserContext().close();
}

/* 4. 새 학년으로 넘어가기 */
{
    const page = await open({ width: 390, when: '2027-03-02T07:30', hash: '#/today' });
    check(await page.$('[data-screen="year-start-note"]'), '3월에 새 학년 안내가 없습니다.');
    await page.screenshot({ path: `${shots}/year-390.png` });
    await page.click('[data-role="year-start-open"]');
    await page.waitForSelector('[data-screen="year-start"]', { timeout: 3000 });
    await page.evaluate(() => { const input = document.querySelector('[data-screen="year-start"] input'); input.focus(); input.select(); });
    await page.keyboard.type('5학년 1반');
    await page.click('[data-role="year-new"]');
    await page.screenshot({ path: `${shots}/year-sheet-390.png` });
    await page.evaluate(() => document.querySelector('[data-role="year-start-go"]').click());
    await delay(800);
    await page.show('#/students');
    const text = await page.$eval('.main', (el) => el.innerText);
    check(/지난 명단 8명/.test(text) && text.includes('5학년 1반'), `새 학년으로 넘어간 뒤 명단이 다릅니다: ${text.slice(-160).replace(/\n/g, ' ')}`);
    await page.show('#/today');
    check(!(await page.$('[data-screen="year-start-note"]')), '새 학년으로 넘어갔는데 안내가 남습니다.');
    await page.show('#/work');
    check(await page.$('[data-role="work-bring"]'), '새 학년도에 작년 업무 가져오기가 없습니다.');
    check(!page.errors.length, `새 학년 화면 오류: ${page.errors[0]}`);
    await page.browserContext().close();
}

clearTimeout(timer);
await browser.close();
preview.kill();
if (failures.length) { console.error(`업무·예산 화면 검사 실패 ${failures.length}건`); for (const f of failures) console.error(`- ${f}`); process.exit(1); }
console.log(`업무·예산 화면과 한 해치 화면 길이 검사를 통과했습니다. 글자 대비 ${contrastChecked}곳.`);
