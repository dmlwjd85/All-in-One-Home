/** 화면에서 쓰는 주소가 라우터에 연결되어 있는지 봅니다. */
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { resolveHash } from '../src/lib/routes.js';

const root = new URL('..', import.meta.url).pathname.replace(/\/$/, '');
const today = '2026-10-19';
const failures = [];

function walk(dir, out = []) {
    for (const name of readdirSync(dir)) {
        if (name === 'node_modules' || name === 'dist') continue;
        const path = join(dir, name);
        if (statSync(path).isDirectory()) walk(path, out);
        else if (/\.(js|jsx)$/.test(name)) out.push(path);
    }
    return out;
}

const must = [
    ['#/today', 'today'],
    ['#/attend', 'attend'],
    ['#/attend/2026-10-19', 'attend'],
    ['#/attend/2026-10-19/month', 'attend'],
    ['#/students', 'students'],
    ['#/students/12', 'student'],
    ['#/students/neis', 'neis'],
    ['#/schedule', 'schedule'],
    ['#/todo', 'todo'],
    ['#/notice', 'notice'],
    ['#/notice/2026-10-20', 'notice'],
    ['#/settings', 'settings'],
    ['#/legacy/47', 'legacy'],
    ['#/write', 'today'],
    ['#/cards/3', 'student'],
    ['#p154', 'students'],
    ['#p496', 'today'],
    ['#p141', 'schedule'],
    ['#p404', 'todo'],
];

for (const [hash, name] of must) {
    const route = resolveHash(hash, today);
    if (route.name !== name) failures.push(`${hash} 는 ${name} 이어야 하는데 ${route.name} 입니다.`);
}
if (!resolveHash('#/write', today).openQuick) failures.push('쓰기 주소에서 콕, 적이 열리지 않습니다.');
if (!resolveHash('#p496', today).openQuick) failures.push('496쪽에서 콕, 적이 열리지 않습니다.');
const unknown = resolveHash('#/없는화면', today);
if (!unknown.notice) failures.push('없는 주소 안내가 없습니다.');
/* 명단 번호는 99번까지 받습니다(여학생 51번처럼 띄운 번호). 그 밖의 번호는 학생 화면으로 들어가지 않아야 합니다. */
if (resolveHash('#/students/100', today).notice === '' && resolveHash('#/students/100', today).name === 'student') {
    failures.push('없는 번호가 학생 화면으로 들어갑니다.');
}
if (resolveHash('#/students/51', today).name !== 'student') failures.push('51번 학생 주소가 학생 화면으로 이어지지 않습니다.');

const hashes = new Set();
let fileLinks = 0;
for (const file of walk(join(root, 'src'))) {
    const text = readFileSync(file, 'utf8');
    for (const match of text.matchAll(/#\/[a-z][a-z0-9/_-]*/g)) hashes.add(match[0]);
    for (const match of text.matchAll(/href="\.\/([^"#?]+)"/g)) {
        fileLinks += 1;
        const target = join(root, 'public', match[1]);
        if (!existsSync(target) || !statSync(target).isFile()) failures.push(`${file.slice(root.length + 1)}: 안내 파일 ./${match[1]} 이 없습니다.`);
    }
}
for (const hash of hashes) {
    if (hash.includes('${')) continue;
    const route = resolveHash(hash, today);
    /* 뒤에 아이디가 붙는 주소(#/students/past/${id})는 보기 아이디를 붙여 한 번 더 봅니다. */
    if (hash.endsWith('/') && resolveHash(`${hash}a1`, today).params?.sid === 'a1') continue;
    if (route.notice && route.name === 'today' && hash !== '#/today') {
        failures.push(`화면 주소 ${hash} 가 라우터에 없습니다.`);
    }
}

if (failures.length) {
    console.error(failures.join('\n'));
    process.exit(1);
}
console.log(`주소 ${must.length + hashes.size}개와 안내 파일 ${fileLinks}개를 확인했습니다.`);
