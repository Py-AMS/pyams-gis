/**
 * Conversion of the positions, extents and pixel values of a configuration into Leaflet objects.
 *
 * PyAMS historically provides positions as `{lat, lon}` and pixel values as `[x, y]` arrays; the
 * Leaflet notations (`{lat, lng}`, `[lat, lng]`) are accepted too.
 */
import L from 'leaflet';
import type { BoundsInput, LatLngInput, PointInput } from '../types/map';

function isNumber(value: unknown): value is number {
    return typeof value === 'number' && Number.isFinite(value);
}

/** Converts a position; returns `null` if it is not valid. */
export function toLatLng(input: LatLngInput | null | undefined): L.LatLng | null {
    if (input == null) {
        return null;
    }
    if (Array.isArray(input)) {
        const [lat, lng] = input;
        return isNumber(lat) && isNumber(lng) ? L.latLng(lat, lng) : null;
    }
    const record = input as Record<string, unknown>;
    const lat = Number(record.lat);
    const lng = Number(record.lng ?? record.lon);
    return isNumber(lat) && isNumber(lng) && record.lat != null && (record.lng ?? record.lon) != null
        ? L.latLng(lat, lng)
        : null;
}

/** Converts an extent; returns `null` if it is not valid. */
export function toBounds(input: BoundsInput | null | undefined): L.LatLngBounds | null {
    if (input == null) {
        return null;
    }
    if (Array.isArray(input)) {
        if (input.length !== 2) {
            return null;
        }
        const first = toLatLng(input[0]);
        const second = toLatLng(input[1]);
        return first && second ? L.latLngBounds(first, second) : null;
    }
    const { south, west, north, east } = input;
    return [south, west, north, east].every(isNumber)
        ? L.latLngBounds([south, west], [north, east])
        : null;
}

/** Converts a pixel value; returns `undefined` if it is not valid. */
export function toPoint(input: PointInput | null | undefined): L.Point | undefined {
    if (input == null) {
        return undefined;
    }
    const [x, y] = Array.isArray(input) ? input : [input.x, input.y];
    return isNumber(x) && isNumber(y) ? L.point(x, y) : undefined;
}
