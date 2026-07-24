/**
 * Paginated Supabase selects.
 *
 * PostgREST silently caps any SELECT at ~1000 rows when no explicit range is
 * used. Dashboard-style aggregations that load every tracker item across
 * campaigns will under-count once the table grows past that limit.
 */

/** Default page size — matches Supabase's typical max-rows setting. */
export const SUPABASE_PAGE_SIZE = 1000;

type PageResult<T> = {
  data: T[] | null;
  error: { message: string } | null;
};

/**
 * Fetch every row from a paged query builder.
 *
 * `queryPage` receives inclusive `from`/`to` offsets (Supabase `.range` style)
 * and must apply `.order(...).range(from, to)` itself so the sort is stable.
 */
export async function fetchAllPages<T>(
  queryPage: (from: number, to: number) => PromiseLike<PageResult<T>>,
  pageSize: number = SUPABASE_PAGE_SIZE
): Promise<{ data: T[]; error: { message: string } | null }> {
  const all: T[] = [];
  let from = 0;

  for (;;) {
    const to = from + pageSize - 1;
    const { data, error } = await queryPage(from, to);
    if (error) {
      return { data: all, error };
    }
    const page = data ?? [];
    all.push(...page);
    if (page.length < pageSize) {
      return { data: all, error: null };
    }
    from += pageSize;
  }
}
