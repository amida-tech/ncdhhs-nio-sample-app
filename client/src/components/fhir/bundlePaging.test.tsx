import React from 'react';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';

import FHIREncounter from './encounter';
import FHIRCoverage from './coverage';

function encounter(id: string, location: string) {
    return {
        fullUrl: `https://example.org/fhir/Encounter/${id}`,
        resource: {
            resourceType: 'Encounter',
            id,
            status: 'finished',
            class: { code: 'AMB' },
            location: [{ location: { display: location } }],
        },
    };
}

function page(n: number, size: number, total: number) {
    const start = (n - 1) * size;
    const count = Math.min(size, total - start);
    return {
        resourceType: 'Bundle',
        total,
        entry: Array.from({ length: count }, (_, i) => encounter(`e${start + i + 1}`, `Clinic ${start + i + 1}`)),
    };
}

function mockFetch(handler: (url: string) => unknown) {
    const fetchMock = vi.fn().mockImplementation((url: string) =>
        Promise.resolve({ json: () => Promise.resolve(handler(url)) }));
    vi.stubGlobal('fetch', fetchMock);
    return fetchMock;
}

describe('resource paging', () => {
    afterEach(() => {
        vi.unstubAllGlobals();
    });

    test('fetches later pages from the server on demand', async () => {
        const fetchMock = mockFetch(url => {
            const match = url.match(/\?page=(\d+)$/);
            return page(match ? Number(match[1]) : 1, 10, 25);
        });
        render(<FHIREncounter />);

        expect(await screen.findByText('Total Records: 25 (showing 1-10)')).toBeInTheDocument();
        expect(fetchMock).toHaveBeenCalledWith(expect.stringMatching(/\/api\/data\/encounter$/));
        expect(screen.getByText('Clinic 1')).toBeInTheDocument();

        fireEvent.click(screen.getAllByRole('link', { name: 'page 3' })[0]);

        expect(await screen.findByText('Total Records: 25 (showing 21-25)')).toBeInTheDocument();
        expect(fetchMock).toHaveBeenLastCalledWith(expect.stringMatching(/\/api\/data\/encounter\?page=3$/));
        expect(screen.getByText('Clinic 25')).toBeInTheDocument();
        expect(screen.queryByText('Clinic 1')).not.toBeInTheDocument();
    });

    test('shows no pager when everything fits on one page', async () => {
        mockFetch(() => ({ resourceType: 'Bundle', total: 2, entry: [] }));
        render(<FHIRCoverage />);

        expect(await screen.findByText('Total Records: 2')).toBeInTheDocument();
        expect(screen.queryByRole('navigation')).not.toBeInTheDocument();
    });

    test('keeps the current page and shows an error when a page fails to load', async () => {
        mockFetch(url => (url.endsWith('?page=2') ? { message: 'page 2 is not available for encounter' } : page(1, 10, 25)));
        render(<FHIREncounter />);

        expect(await screen.findByText('Clinic 1')).toBeInTheDocument();
        fireEvent.click(screen.getAllByRole('link', { name: 'page 2' })[0]);

        expect(await screen.findByText('page 2 is not available for encounter')).toBeInTheDocument();
        expect(screen.getByText('Clinic 1')).toBeInTheDocument();
        // the pager stays on the page being shown
        expect(screen.getByText('Total Records: 25 (showing 1-10)')).toBeInTheDocument();
    });
});
