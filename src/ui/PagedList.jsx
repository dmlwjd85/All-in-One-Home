import { useState } from 'react';
import { Btn } from './bits.jsx';
import './paged.css';

/** 쌓이는 목록은 화면을 늘리지 않고 쪽으로 넘깁니다. 한 쪽이면 넘김 단추를 두지 않습니다.
    rows: 줄, size: 한 쪽에 보일 줄 수, render(row): 한 줄. */
export function PagedList({ rows = [], size = 6, label = '목록', render, className = '', as: Tag = 'div' }) {
    const [page, setPage] = useState(0);
    const pages = Math.max(1, Math.ceil(rows.length / size));
    const at = Math.min(page, pages - 1);
    return (
        <div className={`paged ${className}`} data-paged={label} data-pages={pages}>
            <Tag className="paged-rows">{rows.slice(at * size, at * size + size).map(render)}</Tag>
            {pages > 1 && (
                <div className="paged-nav" role="group" aria-label={`${label} 쪽 넘기기`}>
                    <Btn className="chip" aria-label={`${label} 앞쪽`} disabled={at === 0} onClick={() => setPage(at - 1)}>‹</Btn>
                    <span className="num" aria-live="polite">{at + 1} / {pages}</span>
                    <Btn className="chip" aria-label={`${label} 뒤쪽`} disabled={at === pages - 1} onClick={() => setPage(at + 1)}>›</Btn>
                </div>
            )}
        </div>
    );
}

/** 접어 두는 묶음. 처음에는 한 줄(이름과 개수)만 보이고, 누르면 쪽으로 넘겨 봅니다. 비어 있으면 아무것도 그리지 않습니다. */
export function FoldList({ id, title, rows = [], size = 6, render, note = '', tools = null, open: startOpen = false, as, unit = '개' }) {
    const [open, setOpen] = useState(startOpen);
    if (!rows.length) return null;
    return (
        <section className="fold-list" data-fold-list={id} aria-label={title}>
            <Btn className="chip fold-list-head" aria-expanded={open ? 'true' : 'false'} onClick={() => setOpen((v) => !v)}>
                <span className="fold-list-title">{title} <span className="num">{rows.length}{unit}</span></span>
                {note ? <span className="fold-list-note">{note}</span> : null}
                <span aria-hidden="true">{open ? '▴' : '▾'}</span>
            </Btn>
            {open && (
                <div className="fold-list-body">
                    {tools}
                    <PagedList rows={rows} size={size} label={title} render={render} as={as} />
                </div>
            )}
        </section>
    );
}
