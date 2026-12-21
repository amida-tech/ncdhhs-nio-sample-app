import { Table, TableBody, TableCaption, TableRow, TableCell, TableHead, Tabs, TabPanel } from '@cmsgov/design-system';
import React from 'react';
import { BundleFooter, BundleHeader, useFHIRBundle } from './bundlePaging';
import ReactJson from 'react-json-view';
import { VisionPrescription, VisionPrescriptionLensSpecification } from 'fhir/r4';

export type FHIRRecord = {
    fullUrl: string,
    resource: VisionPrescription,
}

export type ErrorResponse = {
    type: string,
    content: string,
}

function formatLensSpecification(lens: VisionPrescriptionLensSpecification): string {
    const parts: string[] = [];
    if (lens.sphere !== undefined) parts.push(`SPH ${lens.sphere}`);
    if (lens.cylinder !== undefined) parts.push(`CYL ${lens.cylinder}`);
    if (lens.axis !== undefined) parts.push(`AXIS ${lens.axis}`);
    if (lens.add !== undefined) parts.push(`ADD ${lens.add}`);
    return parts.join(', ');
}

export default function FHIRVisionPrescription() {
    const bundle = useFHIRBundle<FHIRRecord['resource']>('visionPrescription');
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
                <BundleHeader bundle={bundle} label="Vision Prescriptions" />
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
                                        <TableBody>
                                        <TableRow>
                                            <TableCell>
                                                Date Written:
                                            </TableCell>
                                            <TableCell>
                                                {record.resource.dateWritten}
                                            </TableCell>
                                        </TableRow>
                                        <TableRow>
                                            <TableCell>
                                                Prescriber:
                                            </TableCell>
                                            <TableCell>
                                                {record.resource.prescriber?.display}
                                            </TableCell>
                                        </TableRow>
                                        <TableRow>
                                            <TableCell>
                                                Status:
                                            </TableCell>
                                            <TableCell>
                                                {record.resource.status}
                                            </TableCell>
                                        </TableRow>
                                        {record.resource.lensSpecification?.map((lens, index) => {
                                            const product = lens.product?.text || lens.product?.coding?.[0]?.display || lens.product?.coding?.[0]?.code;
                                            return (
                                                <TableRow key={index}>
                                                    <TableCell>
                                                        {product ? `${product} ` : ''}({lens.eye}):
                                                    </TableCell>
                                                    <TableCell>
                                                        {formatLensSpecification(lens)}
                                                    </TableCell>
                                                </TableRow>
                                            );
                                        })}
                                        </TableBody>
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
                <BundleFooter bundle={bundle} label="Vision Prescriptions" />
            </div>
        )
    };
}