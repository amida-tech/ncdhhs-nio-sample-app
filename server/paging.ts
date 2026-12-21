import { AuthorizationToken } from "./sdk";

export type BundleResult = { token: AuthorizationToken, data: any };

export type SearchParams = Record<string, string | number>;

/**
 * What the paging logic needs from the FHIR client. Kept as an interface so the
 * logic can be exercised without a live server.
 */
export interface PagingClient {
  /** Re-run the search with extra query parameters. */
  search(token: AuthorizationToken, params: SearchParams): Promise<{ token: AuthorizationToken, response?: { status?: number, data?: any } }>;
  /** URL of the bundle's "next" link, or null. */
  extractNextPageUrl(bundle: any): string | null;
  /**
   * Fetch the page a "next" link points to. Servers may put a different host in
   * their links than the API is served from (the NC sandbox links to its auth
   * host), so implementations should resolve the link's path against the API.
   */
  fetchPage(token: AuthorizationToken, url: string): Promise<{ token: AuthorizationToken, response?: { status?: number, data?: any } }>;
}

// Upper bound on records requested in one call by the _count fallback.
const MAX_COUNT = 1000;
// Upper bound on requests made by any single paging strategy.
const MAX_REQUESTS = 100;

function entriesOf(bundle: any): any[] {
  return bundle && bundle.resourceType === "Bundle" && Array.isArray(bundle.entry) ? bundle.entry : [];
}

function entryKey(entry: any): string {
  return String(entry?.fullUrl ?? `${entry?.resource?.resourceType}/${entry?.resource?.id}`);
}

function totalOf(bundle: any): number {
  return typeof bundle?.total === "number" ? bundle.total : 0;
}

/** The first bundle's metadata with the merged entries and no paging links. */
function mergedBundle(firstPage: any, entry: any[]): any {
  const { link, ...rest } = firstPage;
  return { ...rest, total: firstPage.total ?? entry.length, entry };
}

/** Collects entries across responses, ignoring ones already seen. */
class EntryCollector {
  readonly entries: any[] = [];
  private readonly seen = new Set<string>();

  constructor(initial: any[]) {
    this.add(initial);
  }

  /** Adds unseen entries and returns how many were new. */
  add(entries: any[]): number {
    let added = 0;
    for (const entry of entries) {
      const key = entryKey(entry);
      if (!this.seen.has(key)) {
        this.seen.add(key);
        this.entries.push(entry);
        added++;
      }
    }
    return added;
  }
}

function describe(page: any): string {
  if (typeof page === "string") {
    return `string ${JSON.stringify(page.slice(0, 120))}`;
  }
  return page?.resourceType ?? typeof page;
}

async function safeSearch(client: PagingClient, token: AuthorizationToken, params: SearchParams) {
  try {
    const result = await client.search(token, params);
    return { token: result.token, data: result.response?.data };
  } catch (e) {
    console.log(`  request with ${JSON.stringify(params)} failed: ${e}`);
    return { token, data: undefined };
  }
}

/**
 * Return every record of a FHIR search as one Bundle, starting from its first page.
 *
 * - If the bundle has "next" links, follow them (the standard FHIR way).
 * - Otherwise, if "total" says there are more records than were returned (as the
 *   NC Medicaid sandbox does for ExplanationOfBenefit), try in turn: the
 *   "operation=search&page=N" parameters the sandbox's other bundles link to,
 *   the standard _count parameter, then the non-standard _offset parameter. Each attempt is logged, and the
 *   first one that returns every record wins; failing that, whichever got the most.
 */
export async function getAllRecords(
  firstPage: any,
  token: AuthorizationToken,
  client: PagingClient,
  label = "search"
): Promise<BundleResult> {
  if (client.extractNextPageUrl(firstPage) !== null) {
    console.log(`${label} paging: first response has ${entriesOf(firstPage).length} of ${totalOf(firstPage)} records; following next links.`);
    const collector = new EntryCollector(entriesOf(firstPage));
    let currentToken = token;
    let page = firstPage;
    for (let i = 0; i < MAX_REQUESTS; i++) {
      const url = client.extractNextPageUrl(page);
      if (url === null || collector.entries.length >= totalOf(firstPage)) {
        break;
      }
      try {
        const result = await client.fetchPage(currentToken, url);
        currentToken = result.token;
        page = result.response?.data;
      } catch (e) {
        console.log(`  ${url} failed: ${e}`);
        break;
      }
      const added = collector.add(entriesOf(page));
      if (added === 0) {
        console.log(`  ${url} returned ${describe(page)} with no new records; stopping.`);
        break;
      }
    }
    console.log(`${label} paging: collected ${collector.entries.length} of ${totalOf(firstPage)} records.`);
    if (collector.entries.length >= totalOf(firstPage)) {
      return { token: currentToken, data: mergedBundle(firstPage, collector.entries) };
    }
    // links didn't get everything: try the parameter-based fallbacks below,
    // starting from what the links did collect
    return await tryParameterPaging(firstPage, collector.entries, currentToken, client, label);
  }

  const initial = entriesOf(firstPage);
  if (firstPage?.resourceType !== "Bundle" || totalOf(firstPage) <= initial.length || initial.length === 0) {
    return { token, data: firstPage };
  }

  console.log(`${label} paging: first response had ${initial.length} of ${totalOf(firstPage)} records and no next link.`);
  return await tryParameterPaging(firstPage, initial, token, client, label);
}

/**
 * Re-run the search with paging parameters the server may support, keeping the
 * first strategy that returns every record, or else whichever got the most.
 */
async function tryParameterPaging(
  firstPage: any,
  initial: any[],
  token: AuthorizationToken,
  client: PagingClient,
  label: string
): Promise<BundleResult> {
  const total = totalOf(firstPage);

  let currentToken = token;
  let best = initial;
  let bestStrategy = "first response only";

  const strategies: { name: string, run: () => Promise<any[]> }[] = [
    {
      name: "page",
      run: async () => {
        // the NC sandbox's other bundles link to "?operation=search&page=N"
        // (numbered from 1); page numbers elsewhere may start at 0, so page=1
        // may repeat the first page: only stop once a later page adds nothing
        const collector = new EntryCollector(initial);
        for (let page = 1; page <= MAX_REQUESTS && collector.entries.length < total; page++) {
          const result = await safeSearch(client, currentToken, { operation: "search", page });
          currentToken = result.token;
          if (collector.add(entriesOf(result.data)) === 0 && page > 1) {
            break;
          }
        }
        return collector.entries;
      },
    },
    {
      name: "_count",
      run: async () => {
        const count = Math.min(total, MAX_COUNT);
        const result = await safeSearch(client, currentToken, { _count: count });
        currentToken = result.token;
        // the server may honor _count up to a cap and offer "next" links for the rest
        if (entriesOf(result.data).length > initial.length && client.extractNextPageUrl(result.data) !== null
            && client.extractNextPageUrl(result.data) !== client.extractNextPageUrl(firstPage)) {
          const followed = await getAllRecords(result.data, currentToken, client, label);
          currentToken = followed.token;
          return entriesOf(followed.data);
        }
        return entriesOf(result.data);
      },
    },
    {
      name: "_offset",
      run: async () => {
        const collector = new EntryCollector(initial);
        for (let i = 0; i < MAX_REQUESTS && collector.entries.length < total; i++) {
          const result = await safeSearch(client, currentToken, { _offset: collector.entries.length });
          currentToken = result.token;
          if (collector.add(entriesOf(result.data)) === 0) {
            break;
          }
        }
        return collector.entries;
      },
    },
  ];

  for (const strategy of strategies) {
    const entries = await strategy.run();
    console.log(`  ${strategy.name}: got ${entries.length} of ${total} records.`);
    if (entries.length > best.length) {
      best = entries;
      bestStrategy = strategy.name;
    }
    if (best.length >= total) {
      break;
    }
  }

  console.log(`${label} paging: using ${bestStrategy} (${best.length} of ${total} records).`);
  return { token: currentToken, data: mergedBundle(firstPage, best) };
}

/**
 * Build the URL for page `page` of a search from the bundle's own paging links
 * (the NC sandbox links pages as "?operation=search&page=N", numbered from 1).
 * Returns null when the bundle has no link carrying a "page" parameter, or the
 * page is out of range.
 */
export function pageUrl(bundle: any, page: number): string | null {
  if (!Number.isInteger(page) || page < 1 || page > lastPage(bundle)) {
    return null;
  }
  const links: any[] = Array.isArray(bundle?.link) ? bundle.link : [];
  for (const relation of ["next", "first", "last"]) {
    const link = links.find((l) => l?.relation === relation && typeof l.url === "string");
    if (!link) {
      continue;
    }
    let url: URL;
    try {
      url = new URL(link.url);
    } catch {
      continue;
    }
    if (url.searchParams.has("page")) {
      url.searchParams.set("page", String(page));
      return url.toString();
    }
  }
  return null;
}

/** The last page number, from the "last" link if present, else total / page size. */
export function lastPage(bundle: any): number {
  const last = (Array.isArray(bundle?.link) ? bundle.link : []).find((l: any) => l?.relation === "last");
  if (last) {
    try {
      const n = Number(new URL(last.url).searchParams.get("page"));
      if (Number.isInteger(n) && n >= 1) {
        return n;
      }
    } catch {
      // fall through to computing from total
    }
  }
  const pageSize = entriesOf(bundle).length;
  return pageSize > 0 ? Math.ceil(totalOf(bundle) / pageSize) : 1;
}
