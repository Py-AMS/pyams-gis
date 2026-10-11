/**
 * Helpers of the `form.geo-point` field: value normalization, server-side coordinates
 * transformation and submission format.
 *
 * Coordinates transformations are always made by the server (`pyams_gis.api`, GDAL), which knows
 * every coordinates system offered to the user; only identity transformations are short-circuited.
 */
import { ApiClient } from '@myams/core/all';

import {
    getDefaultProjection,
    getObjectWidgetSubmittedValues,
    parseCoordinate,
    toSubmittedCoordinate,
    toText,
} from './geoCommon';
import type { GeoFieldSubmissionContext, GeoFieldValidationContext } from './geoCommon';
import type { GeoPointValue } from '../types/geoPoint';

export {
    EMPTY_MARKER_SUFFIX,
    GEO_POINT_LOCATE_EVENT,
    WGS84_SRID,
    formatCoordinate,
    parseCoordinate,
} from './geoCommon';

/** Default URL of the point transformation service (relative to the `ApiClient` base URL). */
export const DEFAULT_TRANSFORM_URL = '/api/gis/rest/transform/point';

/** Numeric coordinates of a point. */
export interface PointCoordinates {
    longitude: number;
    latitude: number;
}

/** Normalizes any raw value into a complete {@link GeoPointValue}. */
export function normalizeGeoPointValue(value: unknown, defaultProjection?: string | number): GeoPointValue {
    const source = value && typeof value === 'object' ? value as Record<string, unknown> : {};
    return {
        longitude: toText(source.longitude),
        latitude: toText(source.latitude),
        projection: toText(source.projection) || toText(defaultProjection),
    };
}

/** Returns the numeric coordinates of a value, or `null` when one of them is missing or invalid. */
export function getCoordinates(value: GeoPointValue): PointCoordinates | null {
    const longitude = parseCoordinate(value.longitude);
    const latitude = parseCoordinate(value.latitude);
    return longitude === null || latitude === null ? null : { longitude, latitude };
}

/**
 * Field emptiness check (`isEmptyValue` hook of the MyAMS form validation): a point is filled
 * only when its latitude, its longitude and its projection are all set.
 */
export function isGeoPointEmpty(value: unknown, field?: GeoFieldSubmissionContext['field']): boolean {
    const point = normalizeGeoPointValue(value, getDefaultProjection(field));
    return point.longitude === '' || point.latitude === '' || point.projection === '';
}

/**
 * Field validation (`validateValue` hook of the MyAMS form validation): rejects a partial point
 * (a single coordinate, or coordinates without projection) and invalid coordinates.
 */
export function validateGeoPointValue(
    value: unknown,
    { field, t }: GeoFieldValidationContext,
): string[] {
    const point = normalizeGeoPointValue(value, getDefaultProjection(field));
    if (point.longitude === '' && point.latitude === '') {
        return [];
    }
    if (isGeoPointEmpty(point)) {
        return [t('geoPoint.incomplete')];
    }
    return getCoordinates(point) ? [] : [t('geoPoint.invalidCoordinates')];
}

interface TransformResponse {
    status?: string;
    point?: { longitude?: unknown; latitude?: unknown };
}

/**
 * Transforms a point from a coordinates system to another one, through the server.
 * Rejects when the server cannot transform the point.
 */
export async function transformPoint(
    point: PointCoordinates,
    fromSrid: string,
    toSrid: string,
    url: string = DEFAULT_TRANSFORM_URL,
): Promise<PointCoordinates> {
    if (String(fromSrid) === String(toSrid)) {
        return point;
    }
    const response = await ApiClient.post<TransformResponse>(url, {
        point: { longitude: point.longitude, latitude: point.latitude },
        from_srid: Number(fromSrid),
        to_srid: Number(toSrid),
    });
    const data = response.data;
    const longitude = Number(data?.point?.longitude);
    const latitude = Number(data?.point?.latitude);
    if (data?.status !== 'success' || !Number.isFinite(longitude) || !Number.isFinite(latitude)) {
        throw new Error(`Point transformation from ${fromSrid} to ${toSrid} failed`);
    }
    return { longitude, latitude };
}

/** Context received by a field submission serializer (structural copy of the core contract). */
export type GeoPointSubmissionContext = GeoFieldSubmissionContext;

/**
 * Submission format of the field (z3c.form / PyAMS object widget): `{name}.widgets.longitude`,
 * `{name}.widgets.latitude`, `{name}.widgets.projection`, and the empty-marker input (`{name}-empty-marker` by default).
 */
export function getGeoPointSubmittedValues(value: unknown, { name, field }: GeoPointSubmissionContext): Record<string, unknown> {
    const current = normalizeGeoPointValue(value, getDefaultProjection(field));
    return getObjectWidgetSubmittedValues(name, {
        longitude: toSubmittedCoordinate(current.longitude),
        latitude: toSubmittedCoordinate(current.latitude),
        projection: current.projection,
    }, field);
}
