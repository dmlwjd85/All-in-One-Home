/** 글자 대비 셈(WCAG). 화면에 보이는 글자마다 바탕색과 견줘 모자란 것을 모읍니다. 브라우저 안에서 돕니다. */
export async function measureContrast(page, { all = false } = {}) {
    return page.evaluate((everything) => {
        const parse = (str) => {
            if (!str || str === 'transparent') return null;
            let m = String(str).match(/^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)(?:\s*,\s*([\d.]+))?\s*\)$/i);
            if (m) return { r: +m[1], g: +m[2], b: +m[3], a: m[4] == null ? 1 : +m[4] };
            m = String(str).match(/^rgba?\(\s*([\d.]+)\s+([\d.]+)\s+([\d.]+)(?:\s*\/\s*([\d.]+%?))?\s*\)$/i);
            if (!m) return null;
            let a = 1;
            if (m[4]) a = String(m[4]).endsWith('%') ? parseFloat(m[4]) / 100 : +m[4];
            return { r: +m[1], g: +m[2], b: +m[3], a };
        };
        const lin = (c) => { const v = c / 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
        const lum = ({ r, g, b }) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
        const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
        const blend = (fg, bg) => {
            const a = Math.max(0, Math.min(1, fg.a ?? 1));
            if (a >= 0.99) return { r: fg.r, g: fg.g, b: fg.b, a: 1 };
            return {
                r: fg.r * a + bg.r * (1 - a),
                g: fg.g * a + bg.g * (1 - a),
                b: fg.b * a + bg.b * (1 - a),
                a: 1,
            };
        };
        const photoLayer = (st) => /url\(/.test(st.backgroundImage || '') && /\.webp|\.jpg|\.jpeg|\.png/i.test(st.backgroundImage || '');
        const opaqueBg = (el) => {
            let cur = el;
            let acc = null;
            let photo = false;
            while (cur && cur !== document.documentElement.parentElement) {
                const st = getComputedStyle(cur);
                if (photoLayer(st)) photo = true;
                const c = parse(st.backgroundColor);
                if (c && c.a > 0.01) {
                    acc = acc ? blend(acc, c) : { r: c.r, g: c.g, b: c.b, a: c.a };
                    if ((acc.a ?? 1) >= 0.95) return { r: acc.r, g: acc.g, b: acc.b, a: 1, photo };
                }
                cur = cur.parentElement;
            }
            const root = parse(getComputedStyle(document.documentElement).backgroundColor) || { r: 255, g: 255, b: 255, a: 1 };
            const out = acc ? blend(acc, root) : root;
            return { r: out.r, g: out.g, b: out.b, a: 1, photo };
        };
        const visible = (el, r) => {
            if (!el || r.width < 1 || r.height < 1) return false;
            if (!everything && (r.bottom <= 0 || r.right <= 0 || r.top >= innerHeight || r.left >= innerWidth)) return false;
            const st = getComputedStyle(el);
            if (st.visibility === 'hidden' || st.display === 'none' || Number(st.opacity) === 0) return false;
            return true;
        };
        const skipTag = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'META', 'LINK', 'HEAD']);
        const items = [];
        const add = (el, text, colorStr) => {
            const r = el.getBoundingClientRect();
            if (!visible(el, r)) return;
            const fg = parse(colorStr);
            if (!fg || fg.a < 0.08) return;
            const bg = opaqueBg(el);
            const paint = blend(fg, bg);
            const st = getComputedStyle(el);
            const px = parseFloat(st.fontSize) || 16;
            const weight = st.fontWeight;
            const bold = weight === 'bold' || Number(weight) >= 700;
            const large = px >= 24 || (px >= 18.67 && bold);
            const need = large ? 3 : 4.5;
            const contrast = ratio(paint, bg);
            items.push({
                text: String(text || '').replace(/\s+/g, ' ').trim().slice(0, 36),
                ratio: contrast,
                need,
                photo: bg.photo,
                fg: `rgb(${Math.round(paint.r)}, ${Math.round(paint.g)}, ${Math.round(paint.b)})`,
                bg: `rgb(${Math.round(bg.r)}, ${Math.round(bg.g)}, ${Math.round(bg.b)})`,
                large,
            });
        };
        const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, {
            acceptNode(node) {
                if (!node.nodeValue || !node.nodeValue.trim()) return NodeFilter.FILTER_REJECT;
                const p = node.parentElement;
                if (!p || skipTag.has(p.tagName)) return NodeFilter.FILTER_REJECT;
                return NodeFilter.FILTER_ACCEPT;
            },
        });
        while (walker.nextNode()) {
            const p = walker.currentNode.parentElement;
            add(p, walker.currentNode.nodeValue, getComputedStyle(p).color);
        }
        document.querySelectorAll('input, textarea').forEach((el) => {
            const st = getComputedStyle(el);
            if (el.value) add(el, el.value, st.color);
            else if (el.placeholder) add(el, el.placeholder, getComputedStyle(el, '::placeholder').color || st.color);
        });
        const violations = items.filter((item) => item.ratio + 1e-6 < item.need);
        return { checked: items.length, failed: violations.length, violations: violations.slice(0, 12) };
    }, all);
}
