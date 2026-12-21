import { Table, TableBody, TableCaption, TableRow, TableCell, TableHead, Tabs, TabPanel } from '@cmsgov/design-system';
import React from 'react';
import { BundleFooter, BundleHeader, useFHIRBundle } from './bundlePaging';
import ReactJson from 'react-json-view';
import { Observation } from 'fhir/r4';

export type FHIRRecord = {
    fullUrl: string,
    resource: Observation,
}

export type ErrorResponse = {
    type: string,
    content: string,
}

export default function FHIRObservation() {
    const bundle = useFHIRBundle<FHIRRecord['resource']>('observation');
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
                <BundleHeader bundle={bundle} label="Observations" headingLevel="h2" />
                {bundleRecords.map(record => {
                    return (
                        <div key={record.fullUrl} className="default-card ds-u-margin--2">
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
                                                Name:
                                            </TableCell>
                                            <TableCell>
                                                {record.resource.code.text}
                                            </TableCell>
                                        </TableRow>
                                        <TableRow>
                                            <TableCell>
                                                Date:
                                            </TableCell>
                                            <TableCell>
                                                {record.resource.effectiveDateTime}
                                            </TableCell>
                                        </TableRow>
                                        <TableRow>
                                            <TableCell>
                                                Category:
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
                <BundleFooter bundle={bundle} label="Observations" />
            </div>
        )
    };
}