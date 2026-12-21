import React from 'react';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';

import FHIRExplanationOfBenefit, { isPriorAuthorization } from './explanationOfBenefit';

const typeCoding = (code: string) => ({
    coding: [{ system: 'http://terminology.hl7.org/CodeSystem/claim-type', code }],
});

const eobBundle = {
    resourceType: 'Bundle',
    total: 3,
    entry: [
        {
            fullUrl: 'https://example.org/fhir/ExplanationOfBenefit/claim-1',
            resource: {
                resourceType: 'ExplanationOfBenefit',
                id: 'claim-1',
                meta: { lastUpdated: '2024-01-02T00:00:00Z' },
                status: 'active',
                type: typeCoding('professional'),
                use: 'claim',
                outcome: 'complete',
                created: '2024-01-01',
            },
        },
        {
            fullUrl: 'https://example.org/fhir/ExplanationOfBenefit/pa-1',
            resource: {
                resourceType: 'ExplanationOfBenefit',
                id: 'pa-1',
                meta: { lastUpdated: '2024-03-04T00:00:00Z' },
                status: 'active',
                type: typeCoding('institutional'),
                use: 'preauthorization',
                outcome: 'queued',
                created: '2024-03-01',
                preAuthRef: ['AUTH-123'],
            },
        },
        {
            fullUrl: 'https://example.org/fhir/ExplanationOfBenefit/claim-2',
            resource: {
                resourceType: 'ExplanationOfBenefit',
                id: 'claim-2',
                status: 'active',
                type: typeCoding('pharmacy'),
                use: 'claim',
                outcome: 'complete',
                created: '2024-02-01',
            },
        },
    ],
};

function mockFetch(body: unknown) {
    const fetchMock = vi.fn().mockResolvedValue({ json: () => Promise.resolve(body) });
    vi.stubGlobal('fetch', fetchMock);
    return fetchMock;
}

describe('isPriorAuthorization', () => {
    test('is true only for use = preauthorization', () => {
        expect(isPriorAuthorization({ use: 'preauthorization' } as any)).toBe(true);
        expect(isPriorAuthorization({ use: 'claim' } as any)).toBe(false);
        expect(isPriorAuthorization({ use: 'predetermination' } as any)).toBe(false);
    });
});

describe('FHIRExplanationOfBenefit', () => {
    afterEach(() => {
        vi.unstubAllGlobals();
    });

    test('renders prior authorizations in their own section, separate from other EOBs', async () => {
        const fetchMock = mockFetch(eobBundle);
        render(<FHIRExplanationOfBenefit />);

        expect(fetchMock).toHaveBeenCalledTimes(1);
        expect(fetchMock).toHaveBeenCalledWith(expect.stringMatching(/\/api\/data\/explanationOfBenefit$/));
        expect(await screen.findByText('Total Records: 3')).toBeInTheDocument();

        const priorAuths = screen.getByRole('region', { name: 'Prior Authorizations' });
        expect(within(priorAuths).getByText('Prior Authorizations: 1')).toBeInTheDocument();
        expect(within(priorAuths).getByText('pa-1')).toBeInTheDocument();
        expect(within(priorAuths).getByText('AUTH-123')).toBeInTheDocument();
        expect(within(priorAuths).getByText('queued')).toBeInTheDocument();
        expect(within(priorAuths).queryByText('claim-1')).not.toBeInTheDocument();

        const eobs = screen.getByRole('region', { name: 'Explanations Of Benefits' });
        expect(within(eobs).getByText('Explanations Of Benefits: 2')).toBeInTheDocument();
        expect(within(eobs).getByText('claim-1')).toBeInTheDocument();
        expect(within(eobs).getByText('claim-2')).toBeInTheDocument();
        expect(within(eobs).queryByText('pa-1')).not.toBeInTheDocument();
    });

    test('shows an empty message when there are no prior authorizations', async () => {
        mockFetch({ ...eobBundle, total: 2, entry: eobBundle.entry.filter(e => e.resource.use === 'claim') });
        render(<FHIRExplanationOfBenefit />);

        expect(await screen.findByText('Explanations Of Benefits: 2')).toBeInTheDocument();
        expect(screen.getByText('Prior Authorizations: 0')).toBeInTheDocument();
        expect(screen.getByText('No prior authorizations found.')).toBeInTheDocument();
    });

    test('paginates each section 10 records at a time', async () => {
        const claims = Array.from({ length: 23 }, (_, i) => ({
            fullUrl: `https://example.org/fhir/ExplanationOfBenefit/claim-${i + 1}`,
            resource: {
                resourceType: 'ExplanationOfBenefit',
                id: `claim-${i + 1}`,
                status: 'active',
                type: typeCoding('professional'),
                use: 'claim',
                outcome: 'complete',
                created: '2024-01-01',
            },
        }));
        mockFetch({ resourceType: 'Bundle', total: 24, entry: [eobBundle.entry[1], ...claims] });
        render(<FHIRExplanationOfBenefit />);

        expect(await screen.findByText('Total Records: 24')).toBeInTheDocument();
        const eobs = screen.getByRole('region', { name: 'Explanations Of Benefits' });
        expect(within(eobs).getByText('Explanations Of Benefits: 23 (showing 1-10)')).toBeInTheDocument();
        expect(within(eobs).getByText('claim-10')).toBeInTheDocument();
        expect(within(eobs).queryByText('claim-11')).not.toBeInTheDocument();

        // the prior authorization section fits on one page, so it has no pager
        const priorAuths = screen.getByRole('region', { name: 'Prior Authorizations' });
        expect(within(priorAuths).queryByRole('navigation')).not.toBeInTheDocument();

        fireEvent.click(within(eobs).getAllByRole('link', { name: 'page 3' })[0]);
        expect(within(eobs).getByText('Explanations Of Benefits: 23 (showing 21-23)')).toBeInTheDocument();
        expect(within(eobs).getByText('claim-23')).toBeInTheDocument();
        expect(within(eobs).queryByText('claim-10')).not.toBeInTheDocument();
    });

    test('renders an OperationOutcome as an error table', async () => {
        mockFetch({
            resourceType: 'OperationOutcome',
            issue: [{ details: { coding: [{ code: 'not-supported', system: 'http://example.org/errors' }] } }],
        });
        render(<FHIRExplanationOfBenefit />);

        expect(await screen.findByText('Error Response')).toBeInTheDocument();
        expect(screen.getByText('not-supported')).toBeInTheDocument();
    });
});
