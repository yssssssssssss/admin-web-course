import type { Pagination } from '@/hooks/useDashboardPage';

type Props = { pagination?: Pagination; onPage: (page: number) => void; disabled?: boolean };

export function Pager({ pagination, onPage, disabled }: Props) {
  if (!pagination || pagination.totalPages < 1) return null;
  const { page, total, totalPages } = pagination;
  const start = Math.max(1, Math.min(page - 2, totalPages - 4));
  const numbers = Array.from({ length: Math.min(5, totalPages) }, (_, i) => i + start);
  const button = 'rounded px-2 py-1 text-sm hover:bg-white/10 disabled:opacity-40 disabled:cursor-not-allowed';
  return (
    <nav aria-label="列表分页" className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 px-4 py-3 text-xs text-muted">
      <span>共 {total} 条 · 第 {page} / {totalPages} 页</span>
      {totalPages > 1 && <div className="flex items-center gap-1">
        <button type="button" className={button} disabled={disabled || page === 1} onClick={() => onPage(page - 1)}>上一页</button>
        {start > 1 && <button type="button" disabled={disabled} className={button} onClick={() => onPage(1)}>首页</button>}
        {numbers.map(n => <button type="button" key={n} disabled={disabled} aria-current={n === page ? 'page' : undefined}
          className={button + (n === page ? ' bg-white/15 text-white' : '')} onClick={() => onPage(n)}>{n}</button>)}
        {numbers.at(-1) !== totalPages && <button type="button" disabled={disabled} className={button} onClick={() => onPage(totalPages)}>末页</button>}
        <button type="button" className={button} disabled={disabled || page === totalPages} onClick={() => onPage(page + 1)}>下一页</button>
      </div>}
    </nav>
  );
}
