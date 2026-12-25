interface Props {
  page: number;
  total: number;
  pageSize: number;
  onChange: (page: number) => void;
}

export function Pagination({ page, total, pageSize, onChange }: Props) {
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  return (
    <div className="pagination" data-testid="pagination">
      <button type="button" data-testid="prev-page" disabled={page <= 1} onClick={() => onChange(page - 1)}>
        Prev
      </button>
      <span data-testid="page-info">
        Page {page} / {totalPages} (total {total})
      </span>
      <button
        type="button"
        data-testid="next-page"
        disabled={page >= totalPages}
        onClick={() => onChange(page + 1)}
      >
        Next
      </button>
    </div>
  );
}
