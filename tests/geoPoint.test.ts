import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiClient } from '@myams/core/all';

import {
    DEFAULT_TRANSFORM_URL,
    getCoordinates,
    getGeoPointSubmittedValues,
    isGeoPointEmpty,
    normalizeGeoPointValue,
    parseCoordinate,
    transformPoint,
    validateGeoPointValue,
} from '../package/fields/geoPoint';

describe('geoPoint helpers', () => {
    beforeEach(() => {
        vi.mocked(ApiClient.post).mockReset();
    });

    it('normalizes raw values, with the default projection', () => {
        expect(normalizeGeoPointValue(undefined, 4326)).toEqual({ longitude: '', latitude: '', projection: '4326' });
        expect(normalizeGeoPointValue({ longitude: 2.35, latitude: ' 48.85 ', projection: 2154 }, 4326))
            .toEqual({ longitude: '2.35', latitude: '48.85', projection: '2154' });
    });

    it('parses coordinates with a decimal comma, rejecting invalid values', () => {
        expect(parseCoordinate('2,35')).toBe(2.35);
        expect(parseCoordinate(' ')).toBeNull();
        expect(parseCoordinate('abc')).toBeNull();
        expect(getCoordinates({ longitude: '1', latitude: '', projection: '4326' })).toBeNull();
    });

    it('submits the object sub-widgets and the empty marker', () => {
        const values = getGeoPointSubmittedValues(
            { longitude: '2,35', latitude: 'x', projection: '4326' },
            { name: 'form.widgets.position' },
        );
        expect(values).toEqual({
            'form.widgets.position.widgets.longitude': '2.35',
            'form.widgets.position.widgets.latitude': 'x',
            'form.widgets.position.widgets.projection': '4326',
            'form.widgets.position-empty-marker': '1',
        });
    });

    it('submits an untouched field with its default projection, without empty marker if disabled', () => {
        const values = getGeoPointSubmittedValues(undefined, {
            name: 'pos',
            field: { props: { defaultProjection: 2154, emptyMarker: false } },
        });
        expect(values).toEqual({
            'pos.widgets.longitude': '',
            'pos.widgets.latitude': '',
            'pos.widgets.projection': '2154',
        });
    });

    it('does not call the server for an identity transformation', async () => {
        await expect(transformPoint({ longitude: 1, latitude: 2 }, '4326', '4326')).resolves.toEqual({ longitude: 1, latitude: 2 });
        expect(ApiClient.post).not.toHaveBeenCalled();
    });

    it('transforms a point through the server', async () => {
        vi.mocked(ApiClient.post).mockResolvedValue({
            data: { status: 'success', point: { longitude: '652000.5', latitude: '6862000.25' }, srid: 2154 },
        });
        await expect(transformPoint({ longitude: 2.35, latitude: 48.85 }, '4326', '2154'))
            .resolves.toEqual({ longitude: 652000.5, latitude: 6862000.25 });
        expect(ApiClient.post).toHaveBeenCalledWith(DEFAULT_TRANSFORM_URL, {
            point: { longitude: 2.35, latitude: 48.85 },
            from_srid: 4326,
            to_srid: 2154,
        });
    });

    it('rejects when the server cannot transform the point', async () => {
        vi.mocked(ApiClient.post).mockResolvedValue({ data: { status: 'error' } });
        await expect(transformPoint({ longitude: 1, latitude: 2 }, '4326', '2154')).rejects.toThrow();
    });

    it('only considers a point filled when latitude, longitude and projection are all set', () => {
        expect(isGeoPointEmpty({ longitude: '2.35', latitude: '48.85', projection: '4326' })).toBe(false);
        expect(isGeoPointEmpty({ longitude: '2.35', latitude: '', projection: '4326' })).toBe(true);
        expect(isGeoPointEmpty({ longitude: '2.35', latitude: '48.85', projection: '' })).toBe(true);
        expect(isGeoPointEmpty({ longitude: '2.35', latitude: '48.85' }, { props: { defaultProjection: 4326 } })).toBe(false);
    });

    it('rejects partial points and invalid coordinates', () => {
        const t = (key: string): string => key;
        expect(validateGeoPointValue({ longitude: '', latitude: '', projection: '4326' }, { t })).toEqual([]);
        expect(validateGeoPointValue({ longitude: '2.35', latitude: '', projection: '4326' }, { t })).toEqual(['geoPoint.incomplete']);
        expect(validateGeoPointValue({ longitude: '2.35', latitude: '48.85', projection: '' }, { t })).toEqual(['geoPoint.incomplete']);
        expect(validateGeoPointValue({ longitude: 'abc', latitude: '48.85', projection: '4326' }, { t })).toEqual(['geoPoint.invalidCoordinates']);
        expect(validateGeoPointValue({ longitude: '2,35', latitude: '48.85', projection: '4326' }, { t })).toEqual([]);
    });
});
