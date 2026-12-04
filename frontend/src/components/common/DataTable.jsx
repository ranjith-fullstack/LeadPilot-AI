import { useEffect, useMemo, useState } from 'react'
import { ArrowDown, ArrowUp, ArrowUpDown } from 'lucide-react'
import { cx } from '../../utils/cx'
import { EmptyState } from './EmptyState'
import { LoadingSkeleton } from './LoadingSkeleton'
import { Pagination } from './Pagination'

function defaultSortValue(row, column) {
  return row?.[column.key]
}

function compareValues(a, b) {
  if (a == null && b == null) return 0
  if (a == null) return 1
  if (b == null) return -1
  if (typeof a === 'number' && typeof b === 'number') return a - b
  return String(a).localeCompare(String(b), undefined, {
    numeric: true,
    sensitivity: 'base',
  })
}

/**
 * Data table with column definitions, sortable headers, loading rows, empty
 * state and pagination. Tables scroll horizontally on narrow screens instead
 * of forcing the page wider.
 */
export function DataTable({
  columns = [],
  rows = [],
  rowKey = 'id',
  caption = 'Data table',
  loading = false,
  loadingRows = 5,
  emptyState,
  pageSize = 8,
  pagination = true,
  initialSort = null,
  className,
  rowClassName,
  getRowId,
  onRowClick,
}) {
  const [sort, setSort] = useState(initialSort)
  const [page, setPage] = useState(1)

  useEffect(() => {
    setPage(1)
  }, [rows, sort])

  const sortedRows = useMemo(() => {
    if (!sort) return rows

    const column = columns.find((item) => item.key === sort.key)
    if (!column) return rows

    return rows
      .map((row, index) => ({ row, index }))
      .sort((left, right) => {
        const leftValue = (column.sortValue || defaultSortValue)(left.row, column)
        const rightValue = (column.sortValue || defaultSortValue)(right.row, column)
        const result = compareValues(leftValue, rightValue)
        return sort.direction === 'asc' ? result || left.index - right.index : -result || left.index - right.index
      })
      .map((entry) => entry.row)
  }, [rows, columns, sort])

  const pageCount = pagination
    ? Math.max(1, Math.ceil(sortedRows.length / pageSize))
    : 1
  const safePage = Math.min(page, pageCount)
  const visibleRows = pagination
    ? sortedRows.slice((safePage - 1) * pageSize, safePage * pageSize)
    : sortedRows

  const handleSort = (column) => {
    if (!column.sortable) return
    setSort((current) => {
      if (current?.key !== column.key) {
        return { key: column.key, direction: 'asc' }
      }
      if (current.direction === 'asc') {
        return { key: column.key, direction: 'desc' }
      }
      return null
    })
  }

  const firstRow = sortedRows.length === 0 ? 0 : (safePage - 1) * pageSize + 1
  const lastRow = Math.min(safePage * pageSize, sortedRows.length)

  return (
    <div className={cx('data-table', className)}>
      <div
        className="data-table__scroll"
        tabIndex={0}
        role="region"
        aria-label={`${caption} — scrollable`}
      >
        <table className="data-table__table">
          <caption className="sr-only">{caption}</caption>
          <thead>
            <tr>
              {columns.map((column) => {
                const isSorted = sort?.key === column.key
                const ariaSort = isSorted
                  ? sort.direction === 'asc'
                    ? 'ascending'
                    : 'descending'
                  : column.sortable
                    ? 'none'
                    : undefined

                return (
                  <th
                    key={column.key}
                    scope="col"
                    aria-sort={ariaSort}
                    style={
                      column.width
                        ? { width: column.width, minWidth: column.width }
                        : undefined
                    }
                    className={cx(
                      column.align && `is-${column.align}`,
                      column.className,
                    )}
                  >
                    {column.sortable ? (
                      <button
                        type="button"
                        className={cx(
                          'data-table__sort',
                          isSorted && 'is-sorted',
                        )}
                        onClick={() => handleSort(column)}
                      >
                        {column.header}
                        {isSorted ? (
                          sort.direction === 'asc' ? (
                            <ArrowUp size={13} aria-hidden="true" />
                          ) : (
                            <ArrowDown size={13} aria-hidden="true" />
                          )
                        ) : (
                          <ArrowUpDown size={13} aria-hidden="true" />
                        )}
                      </button>
                    ) : (
                      column.header
                    )}
                  </th>
                )
              })}
            </tr>
          </thead>
          <tbody>
            {loading ? (
              Array.from({ length: loadingRows }, (_, rowIndex) => (
                <tr key={`loading-${rowIndex}`} aria-hidden={rowIndex > 0}>
                  {columns.map((column, columnIndex) => (
                    <td key={column.key}>
                      <LoadingSkeleton
                        height={13}
                        width={columnIndex === 0 ? '64%' : '48%'}
                        label={
                          rowIndex === 0 && columnIndex === 0
                            ? 'Loading table data'
                            : undefined
                        }
                      />
                    </td>
                  ))}
                </tr>
              ))
            ) : visibleRows.length === 0 ? (
              <tr>
                <td colSpan={columns.length} className="data-table__empty-cell">
                  {emptyState || (
                    <EmptyState
                      compact
                      title="No records"
                      description="There is nothing to show for this view yet."
                    />
                  )}
                </td>
              </tr>
            ) : (
              visibleRows.map((row, index) => (
                <tr
                  key={getRowId ? getRowId(row) : row[rowKey] ?? index}
                  className={cx(
                    onRowClick && 'is-clickable',
                    typeof rowClassName === 'function'
                      ? rowClassName(row)
                      : rowClassName,
                  )}
                  onClick={onRowClick ? () => onRowClick(row) : undefined}
                >
                  {columns.map((column) => (
                    <td
                      key={column.key}
                      className={cx(
                        column.align && `is-${column.align}`,
                        column.cellClassName,
                      )}
                    >
                      {column.render
                        ? column.render(row, index)
                        : row[column.key]}
                    </td>
                  ))}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {pagination && !loading && sortedRows.length > 0 ? (
        <div className="data-table__footer">
          <p className="data-table__summary" aria-live="polite">
            Showing <strong>{firstRow}</strong>–<strong>{lastRow}</strong> of{' '}
            <strong>{sortedRows.length}</strong>
          </p>
          <Pagination
            page={safePage}
            pageCount={pageCount}
            onPageChange={setPage}
          />
        </div>
      ) : null}
    </div>
  )
}

export default DataTable
