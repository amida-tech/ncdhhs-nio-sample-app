import { Table, TableBody, TableCaption, TableRow, TableCell, TableHead, Tabs, TabPanel } from '@cmsgov/design-system';
import React from 'react';
import { BundleFooter, BundleHeader, useFHIRBundle } from './bundlePaging';
import ReactJson from 'react-json-view';
import { DiagnosticReport } from 'fhir/r4';

export type FHIRRecord = {
    fullUrl: string,
    resource: DiagnosticReport,
}

export type ErrorResponse = {
    type: string,
    content: string,
}

export default function FHIRDiagnosticReport() {
    const bundle = useFHIRBundle<FHIRRecord['resource']>('diagnosticReport');
    const bundleRecords: FHIRRecord[] = bundle.records;
    const message = bundle.message;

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
    } else {
        return (
            <div className="ds-u-display--flex ds-u-flex-direction--column ds-u-lg-flex-direction--row ds-u-flex-wrap--nowrap ds-u-lg-flex-wrap--wrap">
                <BundleHeader bundle={bundle} label="Diagnostic Reports" />
                {bundleRecords.map(record => {
                    return (
                        <div className="ds-l-col--6 ds-u-margin--2">
                            <Tabs>
                                <TabPanel key="display" id="display" tab="Display">
                                    <Table>
                                        <TableHead>
                                            <TableRow>
                                                <TableCell
                                                    key="Description"
                                                    id="description"
                                                >
                                                    Description
                                                </TableCell>
                                                <TableCell
                                                    key="Value"
                                                    id="value"
                                                >
                                                    Value
                                                </TableCell>
                                            </TableRow>
                                        </TableHead>
                                        <TableRow>
                                            <TableCell>
                                                Diagnostic Test:
                                            </TableCell>
                                            <TableCell>
                                                {record.resource.code.text}
                                            </TableCell>
                                        </TableRow>
                                        <TableRow>
                                            <TableCell>
                                                Test Issued:
                                            </TableCell>
                                            <TableCell>
                                                {record.resource.issued}
                                            </TableCell>
                                        </TableRow>
                                        <TableRow>
                                            <TableCell>
                                                Result Reference:
                                            </TableCell>
                                            <TableCell>
                                                {record.resource.category?.[0].text}
                                            </TableCell>
                                        </TableRow>
                                    </Table>
                                </TabPanel>
                                <TabPanel key="source" id="source" tab="Source">
                                    <div style={{ minHeight: '230px' }}>
                                        <ReactJson src={record} collapsed={true} />
                                    </div>
                                </TabPanel>
                            </Tabs>
                        </div>
                    )
                })}
                <BundleFooter bundle={bundle} label="Diagnostic Reports" />
            </div>
        )
    };
}