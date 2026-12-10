import L from 'leaflet';
import { describe, expect, it, vi } from 'vitest';
import { getBuiltinCRS, normalizeCRSCode, resolveCRS } from '../package/leaflet/crs';

describe('projections', () => {
    it('normalizes legacy PyAMS notations', () => {
        expect(normalizeCRSCode('L.CRS.EPSG3857')).toBe('EPSG:3857');
        expect(normalizeCRSCode('L.geoportalCRS.EPSG2154')).toBe('EPSG:2154');
        expect(normalizeCRSCode('epsg2154')).toBe('EPSG:2154');
    });

    it('resolves the Leaflet built-in projections', async () => {
        expect(getBuiltinCRS('EPSG:4326')).toBe(L.CRS.EPSG4326);
        expect(getBuiltinCRS('L.CRS.EPSG3857')).toBe(L.CRS.EPSG3857);
        expect(getBuiltinCRS('Simple')).toBe(L.CRS.Simple);
        await expect(resolveCRS(undefined)).resolves.toBeUndefined();
    });

    it('creates a Proj4Leaflet projection for a predefined code', async () => {
        const crs = await resolveCRS('EPSG:2154');
        expect(crs?.code).toBe('EPSG:2154');
        // Paris, in Lambert 93
        const point = crs!.project(L.latLng(48.8566, 2.3522));
        expect(point.x).toBeGreaterThan(650000);
        expect(point.x).toBeLessThan(655000);
    });

    it('requires resolutions or bounds to be used as the map projection', async () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
        await expect(resolveCRS('EPSG:2154', true)).resolves.toBeUndefined();
        const crs = await resolveCRS({ code: 'EPSG:2154', bounds: [[-357823, 6037008], [1313632, 7230727]] }, true);
        expect(crs?.scale(0)).toBeGreaterThan(0);
        await expect(resolveCRS('EPSG:99999')).resolves.toBeUndefined();
        warn.mockRestore();
    });
});
