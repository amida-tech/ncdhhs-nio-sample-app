import { Pagination } from '@cmsgov/design-system';
import React, { useEffect, useState } from 'react';
import * as process from 'process';

export type BundleRecord<T> = {
    fullUrl: string,
    resource: T,
}

export type BundleError = {
    type: string,
    content: string,
}

export type BundlePage<T> = {
    records: BundleRecord<T>[],
    total: number,
    message?: BundleError,
    page: number,
    requestedPage: number,
    totalPages: number,
    firstIndex: number,
    loading: boolean,
    pageError?: string,
    setPage: (page: number) => void,
}

/**
 * Fetch one page of a FHIR search from the app server. Page 1 is the bundle
 * fetched at login; later pages are fetched from the FHIR server on demand
 * via "/api/data/<resource>?page=N".
 */
export function useFHIRBundle<T>(resource: string): BundlePage<T> {
    const [records, setRecords] = useState<BundleRecord<T>[]>([]);
    const [total, setTotal] = useState(0);
    const [pageSize, setPageSize] = useState(0);
    const [message, setMessage] = useState<BundleError>();
    // the page being requested (n makes a retry of the same page refetch) and
    // the page whose records are on screen
    const [request, setRequest] = useState({ page: 1, n: 0 });
    const [shownPage, setShownPage] = useState(1);
    const [loading, setLoading] = useState(true);
    const [pageError, setPageError] = useState<string>();

    useEffect(() => {
        const page = request.page;
        let cancelled = false;
        const test_url = process.env.TEST_APP_API_URL ? process.env.TEST_APP_API_URL : '';
        const query = page > 1 ? `?page=${page}` : '';
        setLoading(true);
        setPageError(undefined);

        fetch(`${test_url}/api/data/${resource}${query}`)
            .then(res => res.json())
            .then(fhirData => {
                if (cancelled) {
                    return;
                }
                if (fhirData.resourceType === 'Bundle') {
                    const entries: any[] = fhirData.entry || [];
                    setTotal(fhirData.total ?? entries.length);
                    if (page === 1) {
                        setPageSize(entries.length);
                    }
                    setRecords(entries.map((resourceData: any) => ({
                        fullUrl: resourceData.fullUrl,
                        resource: resourceData.resource,
                    })));
                    setShownPage(page);
                } else if (fhirData.resourceType === 'OperationOutcome') {
                    setMessage({ type: fhirData.issue[0].details.coding[0].code, content: fhirData.issue[0].details.coding[0].system || 'Unknown' });
                } else if (page > 1) {
                    setPageError(fhirData.message || `Could not load page ${page}.`);
                }
            })
            .catch(() => {
                if (!cancelled && page > 1) {
                    setPageError(`Could not load page ${page}.`);
                }
            })
            .finally(() => {
                if (!cancelled) {
                    setLoading(false);
                }
            });

        return () => {
            cancelled = true;
        };
    }, [resource, request]);

    const totalPages = pageSize > 0 ? Math.max(1, Math.ceil(total / pageSize)) : 1;
    return {
        records,
        total,
        message,
        page: shownPage,
        requestedPage: request.page,
        totalPages,
        firstIndex: (shownPage - 1) * pageSize,
        loading,
        pageError,
        setPage: (page: number) => setRequest(prev => ({ page, n: prev.n + 1 })),
    };
}

function Pager({ bundle, label }: { bundle: BundlePage<unknown>, label: string }) {
    if (bundle.totalPages <= 1) {
        return null;
    }
    return (
        <div className="ds-l-col--12">
            <Pagination
                ariaLabel={`${label} pages`}
                currentPage={bundle.page}
                totalPages={bundle.totalPages}
                renderHref={() => '#'}
                onPageChange={(evt, newPage) => {
                    evt.preventDefault();
                    bundle.setPage(newPage);
                }}
            />
        </div>
    );
}

/** "Total Records" heading, the records shown, and page controls. */
export function BundleHeader({ bundle, label, headingLevel = 'h3' }: {
    bundle: BundlePage<unknown>,
    label: string,
    headingLevel?: 'h2' | 'h3',
}) {
    const Heading = headingLevel;
    const shown = bundle.totalPages > 1 && bundle.records.length > 0
        ? ` (showing ${bundle.firstIndex + 1}-${bundle.firstIndex + bundle.records.length})`
        : '';
    return (
        <>
            <div className="ds-l-col--12">
                <Heading>Total Records: {bundle.total}{shown}</Heading>
                {bundle.loading && bundle.requestedPage !== bundle.page && <p>Loading page {bundle.requestedPage}…</p>}
                {bundle.pageError && <p className="ds-u-color--error">{bundle.pageError}</p>}
            </div>
            <Pager bundle={bundle} label={label} />
        </>
    );
}

/** Page controls repeated below the records. */
export function BundleFooter({ bundle, label }: { bundle: BundlePage<unknown>, label: string }) {
    return <Pager bundle={bundle} label={label} />;
}
