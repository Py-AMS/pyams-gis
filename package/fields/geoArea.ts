/**
 * Helpers of the `form.geo-area` field: value normalization, server-side coordinates
 * transformation and submission format.
 *
 * An area is a rectangle given by two opposite corners: `(x1, y1)` is the west/south corner and
 * `(x2, y2)` the east/north one (x is the longitude or easting, y the latitude or northing).
 */
import { ApiClient } from '@myams/core/all';

import {
    getDefaultProjection,
    getObjectWidgetSubmittedValues,
    parseCoordinate,
    toSubmittedCoordinate,
    toText,
} from './geoCommon';
import type { GeoFieldConfig, GeoFieldSubmissionContext, GeoFieldValidationContext } from './geoCommon';
import type { GeoAreaValue } from '../types/geoArea';

/** Default URL of the area transformation service (relative to the `ApiClient` base URL). */
export const DEFAULT_AREA_TRANSFORM_URL = '/api/gis/rest/transform/area';

/** Coordinates keys of an area value. */
export const AREA_COORDINATES = ['x1', 'y1', 'x2', 'y2'] as const;

/** Numeric coordinates of an area. */
export interface AreaCoordinates {
    x1: number;
    y1: number;
    x2: number;
    y2: number;
}

/** Normalizes any raw value into a complete {@link GeoAreaValue}. */
export function normalizeGeoAreaValue(value: unknown, defaultProjection?: string | number): GeoAreaValue {
    const source = value && typeof value === 'object' ? value as Record<string, unknown> : {};
    return {
        x1: toText(source.x1),
        y1: toText(source.y1),
        x2: toText(source.x2),
        y2: toText(source.y2),
        projection: toText(source.projection) || toText(defaultProjection),
    };
}

/** Returns the numeric coordinates of a value, or `null` when one of them is missing or invalid. */
export function getAreaCoordinates(value: GeoAreaValue): AreaCoordinates | null {
    const x1 = parseCoordinate(value.x1);
    const y1 = parseCoordinate(value.y1);
    const x2 = parseCoordinate(value.x2);
    const y2 = parseCoordinate(value.y2);
    return x1 === null || y1 === null || x2 === null || y2 === null ? null : { x1, y1, x2, y2 };
}

/** Orders the corners of an area: `(x1, y1)` becomes the west/south corner, `(x2, y2)` the east/north one. */
export function normalizeAreaCorners(area: AreaCoordinates): AreaCoordinates {
    return {
        x1: Math.min(area.x1, area.x2),
        y1: Math.min(area.y1, area.y2),
        x2: Math.max(area.x1, area.x2),
        y2: Math.max(area.y1, area.y2),
    };
}

function hasAnyCoordinate(area: GeoAreaValue): boolean {
    return AREA_COORDINATES.some((key) => area[key] !== '');
}

/**
 * Field emptiness check (`isEmptyValue` hook of the MyAMS form validation): an area is filled
 * only when its four coordinates and its projection are all set.
 */
export function isGeoAreaEmpty(value: unknown, field?: GeoFieldConfig): boolean {
    const area = normalizeGeoAreaValue(value, getDefaultProjection(field));
    return AREA_COORDINATES.some((key) => area[key] === '') || area.projection === '';
}

/**
 * Field validation (`validateValue` hook of the MyAMS form validation): rejects a partial area
 * (missing coordinates, or coordinates without projection) and invalid coordinates.
 */
export function validateGeoAreaValue(value: unknown, { field, t }: GeoFieldValidationContext): string[] {
    const area = normalizeGeoAreaValue(value, getDefaultProjection(field));
    if (!hasAnyCoordinate(area)) {
        return [];
    }
    if (isGeoAreaEmpty(area)) {
        return [t('geoArea.incomplete')];
    }
    return getAreaCoordinates(area) ? [] : [t('geoArea.invalidCoordinates')];
}

interface AreaTransformResponse {
    status?: string;
    area?: Partial<Record<keyof AreaCoordinates, unknown>>;
}

/**
 * Transforms an area from a coordinates system to another one, through the server (each corner is
 * transformed). Rejects when the server cannot transform the area.
 */
export async function transformArea(
    area: AreaCoordinates,
    fromSrid: string,
    toSrid: string,
    url: string = DEFAULT_AREA_TRANSFORM_URL,
): Promise<AreaCoordinates> {
    if (String(fromSrid) === String(toSrid)) {
        return area;
    }
    const response = await ApiClient.post<AreaTransformResponse>(url, {
        area: { x1: area.x1, y1: area.y1, x2: area.x2, y2: area.y2 },
        from_srid: Number(fromSrid),
        to_srid: Number(toSrid),
    });
    const data = response.data;
    const result = {
        x1: Number(data?.area?.x1),
        y1: Number(data?.area?.y1),
        x2: Number(data?.area?.x2),
        y2: Number(data?.area?.y2),
    };
    if (data?.status !== 'success' || !Object.values(result).every(Number.isFinite)) {
        throw new Error(`Area transformation from ${fromSrid} to ${toSrid} failed`);
    }
    return result;
}

/**
 * Submission format of the field (z3c.form / PyAMS object widget): `{name}.widgets.x1`, `.y1`,
 * `.x2`, `.y2`, `{name}.widgets.projection`, and the empty-marker input (`{name}-empty-marker` by default).
 */
export function getGeoAreaSubmittedValues(value: unknown, { name, field }: GeoFieldSubmissionContext): Record<string, unknown> {
    const current = normalizeGeoAreaValue(value, getDefaultProjection(field));
    return getObjectWidgetSubmittedValues(name, {
        x1: toSubmittedCoordinate(current.x1),
        y1: toSubmittedCoordinate(current.y1),
        x2: toSubmittedCoordinate(current.x2),
        y2: toSubmittedCoordinate(current.y2),
        projection: current.projection,
    }, field);
}
