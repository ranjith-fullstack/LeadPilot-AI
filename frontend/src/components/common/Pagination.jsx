import { ChevronLeft, ChevronRight } from 'lucide-react'
import { cx } from '../../utils/cx'

function buildPages(currentPage, pageCount) {
  if (pageCount <= 7) {
    return Array.from({ length: pageCount }, (_, index) => index + 1)
  }

  const pages = [1]
  const start = Math.max(2, currentPage - 1)
  const end = Math.min(pageCount - 1, currentPage + 1)

  if (start > 2) pages.push('ellipsis-start')
  for (let page = start; page <= end; page += 1) pages.push(page)
  if (end < pageCount - 1) pages.push('ellipsis-end')
  pages.push(pageCount)

  return pages
}

export function Pagination({
  page = 1,
  pageCount = 1,
  onPageChange,
  className,
}) {
  if (pageCount <= 1) return null

  const pages = buildPages(page, pageCount)

  return (
    <nav className={cx('pagination', className)} aria-label="Pagination">
      <button
        type="button"
        className="pagination__btn"
        onClick={() => onPageChange?.(page - 1)}
        disabled={page <= 1}
        aria-label="Previous page"
      >
        <ChevronLeft size={16} aria-hidden="true" />
      </button>

      {pages.map((item) =>
        typeof item === 'number' ? (
          <button
            key={item}
            type="button"
            className={cx('pagination__btn', item === page && 'is-active')}
            onClick={() => onPageChange?.(item)}
            aria-label={`Go to page ${item}`}
            aria-current={item === page ? 'page' : undefined}
          >
            {item}
          </button>
        ) : (
          <span key={item} className="pagination__ellipsis" aria-hidden="true">
            …
          </span>
        ),
      )}

      <button
        type="button"
        className="pagination__btn"
        onClick={() => onPageChange?.(page + 1)}
        disabled={page >= pageCount}
        aria-label="Next page"
      >
        <ChevronRight size={16} aria-hidden="true" />
      </button>
    </nav>
  )
}

export default Pagination
