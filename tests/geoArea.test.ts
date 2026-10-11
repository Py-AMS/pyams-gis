import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiClient } from '@myams/core/all';

import {
    DEFAULT_AREA_TRANSFORM_URL,
    getAreaCoordinates,
    getGeoAreaSubmittedValues,
    isGeoAreaEmpty,
    normalizeAreaCorners,
    normalizeGeoAreaValue,
    transformArea,
    validateGeoAreaValue,
} from '../package/fields/geoArea';

const t = (key: string): string => key;

describe('geoArea helpers', () => {
    beforeEach(() => {
        vi.mocked(ApiClient.post).mockReset();
    });

    it('normalizes raw values and corners', () => {
        expect(normalizeGeoAreaValue(undefined, 4326)).toEqual({ x1: '', y1: '', x2: '', y2: '', projection: '4326' });
        expect(getAreaCoordinates(normalizeGeoAreaValue({ x1: '1,5', y1: 2, x2: 3, y2: '' }))).toBeNull();
        expect(normalizeAreaCorners({ x1: 3, y1: 4, x2: 1, y2: 2 })).toEqual({ x1: 1, y1: 2, x2: 3, y2: 4 });
    });

    it('requires the four coordinates and the projection, and rejects a partial area', () => {
        const area = { x1: '1', y1: '2', x2: '3', y2: '4', projection: '4326' };
        expect(isGeoAreaEmpty(area)).toBe(false);
        expect(isGeoAreaEmpty({ ...area, y2: '' })).toBe(true);
        expect(isGeoAreaEmpty({ ...area, projection: '' })).toBe(true);
        expect(validateGeoAreaValue({ projection: '4326' }, { t })).toEqual([]);
        expect(validateGeoAreaValue({ ...area, x2: '' }, { t })).toEqual(['geoArea.incomplete']);
        expect(validateGeoAreaValue({ ...area, x2: 'abc' }, { t })).toEqual(['geoArea.invalidCoordinates']);
        expect(validateGeoAreaValue(area, { t })).toEqual([]);
    });

    it('transforms an area through the server, short-circuiting identity transformations', async () => {
        const area = { x1: 1, y1: 2, x2: 3, y2: 4 };
        await expect(transformArea(area, '4326', '4326')).resolves.toBe(area);
        expect(ApiClient.post).not.toHaveBeenCalled();
        vi.mocked(ApiClient.post).mockResolvedValue({ data: { status: 'success', area: { x1: 10, y1: 20, x2: 30, y2: 40 } } });
        await expect(transformArea(area, '4326', '2154')).resolves.toEqual({ x1: 10, y1: 20, x2: 30, y2: 40 });
        expect(ApiClient.post).toHaveBeenCalledWith(DEFAULT_AREA_TRANSFORM_URL, { area, from_srid: 4326, to_srid: 2154 });
        vi.mocked(ApiClient.post).mockResolvedValue({ data: { status: 'error' } });
        await expect(transformArea(area, '4326', '2154')).rejects.toThrow();
    });

    it('submits the object widget inputs', () => {
        expect(getGeoAreaSubmittedValues({ x1: '1,5', y1: '2', x2: '3', y2: '4', projection: '4326' }, { name: 'a' })).toEqual({
            'a.widgets.x1': '1.5',
            'a.widgets.y1': '2',
            'a.widgets.x2': '3',
            'a.widgets.y2': '4',
            'a.widgets.projection': '4326',
            'a-empty-marker': '1',
        });
    });
});
