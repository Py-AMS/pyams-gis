import { describe, expect, it } from 'vitest';
import { toBounds, toLatLng, toPoint } from '../package/leaflet/geometry';

describe('geometry helpers', () => {
    it('accepts the PyAMS, Leaflet and array positions', () => {
        expect(toLatLng({ lat: 48.8, lon: 2.3 })?.lng).toBe(2.3);
        expect(toLatLng({ lat: 48.8, lng: 2.3 })?.lat).toBe(48.8);
        expect(toLatLng([48.8, 2.3])?.lng).toBe(2.3);
        expect(toLatLng(null)).toBeNull();
    });

    it('builds bounds from two corners in any order, or from their limits', () => {
        const corners = toBounds([{ lat: 49, lon: 3 }, { lat: 48, lon: 2 }]);
        expect(corners?.getSouthWest().lat).toBe(48);
        expect(corners?.getNorthEast().lng).toBe(3);
        const limits = toBounds({ south: 42, west: -5, north: 51, east: 8 });
        expect(limits?.getNorthEast().lat).toBe(51);
        expect(toBounds(undefined)).toBeNull();
    });

    it('builds points from arrays or objects', () => {
        expect(toPoint([10, 20])?.y).toBe(20);
        expect(toPoint({ x: 3, y: 4 })?.x).toBe(3);
        expect(toPoint(undefined)).toBeUndefined();
    });
});
