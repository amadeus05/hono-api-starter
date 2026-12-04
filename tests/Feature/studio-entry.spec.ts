import { describe, expect, it } from 'vitest';
import { studioEntryPath } from '../../src/routes/studioEntry';

const entry = (query = '') =>
    new URL(studioEntryPath(new URLSearchParams(query)), 'http://localhost');

describe('studio entry links', () => {
    it('opens analytics by default and sends library filters to the dedicated page', () => {
        expect(entry().pathname).toBe('/studio/');
        const url = entry(
            'status=writing&layout=list&page=2&idea=invalid&returnTo=https://example.com',
        );
        expect(url.pathname).toBe('/studio/ideas');
        expect(Object.fromEntries(url.searchParams)).toEqual({
            status: 'writing',
            layout: 'list',
            page: '2',
        });
    });

    it('keeps the scenario and subsection on old idea links', () => {
        const url = entry('idea=42&script=7&view=materials&section=animations&demo=1');
        expect(url.pathname).toBe('/studio/ideas/42');
        expect(Object.fromEntries(url.searchParams)).toEqual({
            script: '7',
            view: 'materials',
            section: 'animations',
            demo: '1',
        });
    });

    it('keeps the editor flags and the original library filters', () => {
        const filters = '/?status=ready&page=3';
        const params = new URLSearchParams({
            idea: '42',
            script: '7',
            edit: '1',
            versions: '1',
            returnTo: '/studio/ideas/42?' + new URLSearchParams({ from: filters }),
        });
        expect(Object.fromEntries(entry(params.toString()).searchParams)).toEqual({
            script: '7',
            edit: '1',
            versions: '1',
            from: filters,
        });
    });

    it('keeps the dedicated library address on idea links', () => {
        const from = '/ideas?status=producing';
        const url = entry(new URLSearchParams({ idea: '42', from }).toString());
        expect(url.searchParams.get('from')).toBe(from);
    });

    it('ignores unsafe identifiers and external return addresses', () => {
        expect(entry('idea=9007199254740992').pathname).toBe('/studio/');
        const url = entry('idea=42&script=-1&from=//example.com&returnTo=https://example.com');
        expect(url.origin).toBe('http://localhost');
        expect(url.pathname).toBe('/studio/ideas/42');
        expect(url.search).toBe('');
    });
});
