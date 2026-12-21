import { Pagination, Table, TableBody, TableCaption, TableRow, TableCell, TableHead, Tabs, TabPanel } from '@cmsgov/design-system';
import React, { useEffect, useState } from 'react';
import * as process from 'process';
import ReactJson from 'react-json-view';
import { ExplanationOfBenefit } from 'fhir/r4';

export type FHIRRecord = {
    fullUrl: string,
    resource: ExplanationOfBenefit,
}

export type ErrorResponse = {
    type: string,
    content: string,
}

export const PAGE_SIZE = 10;

// FHIR R4 ExplanationOfBenefit.use distinguishes prior authorizations
// ("preauthorization") from adjudicated claims ("claim") and predeterminations.
export function isPriorAuthorization(eob: ExplanationOfBenefit): boolean {
    return eob.use === 'preauthorization';
}

type DetailRow = {
    label: string,
    value?: string,
}

function claimRows(eob: ExplanationOfBenefit): DetailRow[] {
    return [
        { label: 'Claim ID:', value: eob.id },
        { label: 'Claim Type:', value: eob.type.coding?.[0]?.code },
        { label: 'Last Updated:', value: eob.meta?.lastUpdated },
    ];
}

function priorAuthorizationRows(eob: ExplanationOfBenefit): DetailRow[] {
    return [
        { label: 'Authorization ID:', value: eob.id },
        { label: 'Authorization Number:', value: eob.preAuthRef?.join(', ') },
        { label: 'Status:', value: eob.status },
        { label: 'Outcome:', value: eob.outcome },
        { label: 'Claim Type:', value: eob.type.coding?.[0]?.code },
        { label: 'Created:', value: eob.created },
        { label: 'Last Updated:', value: eob.meta?.lastUpdated },
    ];
}

function RecordCard({ record, rows }: { record: FHIRRecord, rows: DetailRow[] }) {
    return (
        <div className="default-card ds-u-margin--2">
            <Tabs>
                <TabPanel key="display" id={`display-${record.resource.id}`} tab="Display">
                    <Table>
                        <TableHead>
                            <TableRow>
                                <TableCell key="Description" id="description">
                                    Description
                                </TableCell>
                                <TableCell key="Value" id="value">
                                    Value
                                </TableCell>
                            </TableRow>
                        </TableHead>
                        <TableBody>
                            {rows.map(row => (
                                <TableRow key={row.label}>
                                    <TableCell>{row.label}</TableCell>
                                    <TableCell>{row.value}</TableCell>
                                </TableRow>
                            ))}
                        </TableBody>
                    </Table>
                </TabPanel>
                <TabPanel key="source" id={`source-${record.resource.id}`} tab="Source">
                    <div style={{ minHeight: '230px' }}>
                        <ReactJson src={record} collapsed={true} />
                    </div>
                </TabPanel>
            </Tabs>
        </div>
    );
}

function RecordSection({ title, records, rowsFor, emptyMessage }: {
    title: string,
    records: FHIRRecord[],
    rowsFor: (eob: ExplanationOfBenefit) => DetailRow[],
    emptyMessage: string,
}) {
    const [currentPage, setCurrentPage] = useState(1);
    const totalPages = Math.max(1, Math.ceil(records.length / PAGE_SIZE));
    const page = Math.min(currentPage, totalPages);
    const firstIndex = (page - 1) * PAGE_SIZE;
    const pageRecords = records.slice(firstIndex, firstIndex + PAGE_SIZE);

    const pager = totalPages > 1 && (
        <div className="ds-l-col--12">
            <Pagination
                ariaLabel={`${title} pages`}
                currentPage={page}
                totalPages={totalPages}
                renderHref={() => '#'}
                onPageChange={(evt, newPage) => {
                    evt.preventDefault();
                    setCurrentPage(newPage);
                }}
            />
        </div>
    );

    return (
        <section aria-label={title}>
            <h2>{title}</h2>
            <div className="ds-u-display--flex ds-u-flex-direction--column ds-u-lg-flex-direction--row ds-u-flex-wrap--nowrap ds-u-lg-flex-wrap--wrap">
                <div className="ds-l-col--12">
                    <h3>
                        {title}: {records.length}
                        {totalPages > 1 && ` (showing ${firstIndex + 1}-${firstIndex + pageRecords.length})`}
                    </h3>
                </div>
                {records.length === 0 && <div className="ds-l-col--12"><p>{emptyMessage}</p></div>}
                {pager}
                {pageRecords.map(record => (
                    <RecordCard key={record.fullUrl} record={record} rows={rowsFor(record.resource)} />
                ))}
                {pager}
            </div>
        </section>
    );
}

export default function FHIRExplanationOfBenefit() {
    const [bundleRecords, setBundleRecords] = useState<FHIRRecord[]>([]);
    const [bundleCount, setBundleCount] = useState(0)
    const [message, setMessage] = useState<ErrorResponse>();

    useEffect(() => {
        const test_url = process.env.TEST_APP_API_URL ? process.env.TEST_APP_API_URL : '';

        fetch(`${test_url}/api/data/explanationOfBenefit`)
            .then(res => {
                return res.json();
            }).then(fhirData => {
                if (fhirData.resourceType === "Bundle") {
                    setBundleCount(fhirData.total)
                    const records: FHIRRecord[] = (fhirData.entry || []).map((resourceData: any) => {
                        return {
                            fullUrl: resourceData.fullUrl,
                            resource: resourceData.resource
                        }
                    });
                    setBundleRecords(records);
                }
                else {
                    if (fhirData.resourceType === "OperationOutcome") {
                        setMessage({ "type": fhirData.issue[0].details.coding[0].code, "content": fhirData.issue[0].details.coding[0].system || "Unknown" })
                    }
                }
            });
    }, [])

    if (message) {
        return (
            <div className='full-width-card'>
                <Table className="ds-u-margin-top--2" stackable stackableBreakpoint="md">
                    <TableCaption>Error Response</TableCaption>
                    <TableHead>
                        <TableRow>
                            <TableCell id="column_1">Error Code</TableCell>
                            <TableCell id="column_2">Code System</TableCell>
                        </TableRow>
                    </TableHead>
                    <TableBody>
                        <TableRow>
                            <TableCell stackedTitle="Error Code" headers="column_1">
                                {message.type}
                            </TableCell>
                            <TableCell stackedTitle="Code System" headers="column_2">
                                {message.content}
                            </TableCell>
                        </TableRow>
                    </TableBody>
                </Table>
            </div>
        );
    }

    const priorAuthorizations = bundleRecords.filter(record => isPriorAuthorization(record.resource));
    const otherRecords = bundleRecords.filter(record => !isPriorAuthorization(record.resource));

    return (
        <div>
            <h3>Total Records: {bundleCount}</h3>
            <RecordSection
                title="Prior Authorizations"
                records={priorAuthorizations}
                rowsFor={priorAuthorizationRows}
                emptyMessage="No prior authorizations found."
            />
            <RecordSection
                title="Explanations Of Benefits"
                records={otherRecords}
                rowsFor={claimRows}
                emptyMessage="No explanations of benefits found."
            />
        </div>
    );
}
