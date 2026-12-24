import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { HELP_TEXT } from './helpText.js';
import './helpTips.css';

export const HELP_KEY = 'ssug-gyomu-help-tips';
export function helpOn(storage = globalThis.localStorage) { try { return storage?.getItem?.(HELP_KEY) !== '0'; } catch { return true; } }
export function setHelpOn(on) { try { localStorage.setItem(HELP_KEY, on ? '1' : '0'); } catch { /* 이번 화면에서만 */ } }

/** 이 자리에 맞는 설명. 가장 안쪽 자리부터 보지 않고 목록 차례대로 봅니다. */
export function helpFor(target, list = HELP_TEXT) {
    if (!target?.closest) return null;
    for (const [selector, title, text] of list) {
        const el = target.closest(selector);
        if (el) return { el, title, text };
    }
    return null;
}
const HOVER_MS = 500;
const HOLD_MS = 550;

/** 자동 화면 검사에서는 뜨지 않습니다(다른 검사의 화면을 가립니다). 주소에 ?help=1 을 붙이면 뜹니다. */
function allowed() {
    try { return new URLSearchParams(window.location.search).get('help') === '1' || !navigator.webdriver; } catch { return true; }
}

/** 기능 설명 말풍선: 마우스를 0.5초 올려 두거나, 휴대폰에서 길게 누르면 뜹니다. 길게 누른 뒤에는 그 단추가 눌리지 않습니다. */
export function HelpTips() {
    const [tip, setTip] = useState(null);
    const box = useRef(null);
    useEffect(() => {
        if (!allowed()) return undefined;
        let timer = 0;
        let start = null;
        let held = false;
        const stop = () => { clearTimeout(timer); timer = 0; };
        const hide = () => { stop(); setTip(null); };
        const show = (hit) => { if (hit?.el?.isConnected && helpOn()) setTip({ title: hit.title, text: hit.text, rect: hit.el.getBoundingClientRect() }); };
        let over = null;
        const onOver = (event) => {
            if (event.pointerType === 'touch') return;
            const hit = helpFor(event.target);
            if (hit?.el === over) return;
            over = hit?.el || null;
            hide();
            if (hit) timer = setTimeout(() => show(hit), HOVER_MS);
        };
        const onDown = (event) => {
            hide();
            held = false;
            if (event.pointerType !== 'touch') return;
            const hit = helpFor(event.target);
            if (!hit) return;
            start = { x: event.clientX, y: event.clientY };
            timer = setTimeout(() => { held = true; show(hit); }, HOLD_MS);
        };
        const onMove = (event) => {
            if (event.pointerType === 'touch' && start && Math.hypot(event.clientX - start.x, event.clientY - start.y) > 10) { start = null; if (!held) stop(); }
        };
        const onUp = (event) => { if (event.pointerType === 'touch') { start = null; if (!held) stop(); } };
        /* 길게 눌러 설명을 본 손가락을 뗄 때 단추까지 눌리지 않게 합니다. */
        const onClick = (event) => { if (held) { held = false; event.preventDefault(); event.stopPropagation(); } };
        const onMenu = (event) => { if (held || (start && helpFor(event.target))) event.preventDefault(); };
        const onKey = (event) => { if (event.key === 'Escape') hide(); };
        const options = [['pointerover', onOver], ['pointerdown', onDown], ['pointermove', onMove], ['pointerup', onUp], ['pointercancel', onUp], ['click', onClick], ['contextmenu', onMenu], ['keydown', onKey], ['scroll', hide], ['wheel', hide]];
        for (const [name, fn] of options) document.addEventListener(name, fn, { capture: true, passive: !['click', 'contextmenu'].includes(name) });
        window.addEventListener('hashchange', hide);
        window.addEventListener('blur', hide);
        return () => {
            stop();
            for (const [name, fn] of options) document.removeEventListener(name, fn, { capture: true });
            window.removeEventListener('hashchange', hide);
            window.removeEventListener('blur', hide);
        };
    }, []);
    useLayoutEffect(() => {
        const node = box.current;
        if (!node || !tip) return;
        const size = node.getBoundingClientRect();
        const gap = 10;
        const left = Math.max(8, Math.min(window.innerWidth - size.width - 8, tip.rect.left + tip.rect.width / 2 - size.width / 2));
        const below = tip.rect.bottom + gap;
        const top = below + size.height <= window.innerHeight - 8 ? below : Math.max(8, tip.rect.top - size.height - gap);
        node.style.left = `${left}px`;
        node.style.top = `${top}px`;
        node.style.opacity = '1';
    }, [tip]);
    if (!tip) return null;
    return <div ref={box} className="help-tip" role="tooltip" data-role="help-tip"><strong>{tip.title}</strong><span>{tip.text}</span></div>;
}
