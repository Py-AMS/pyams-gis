/**
 * Helpers shared by the geographic form fields (`form.geo-point`, `form.geo-area`): coordinates
 * parsing and formatting, and submission format of the PyAMS object widgets.
 */

/** SRID of the WGS84 coordinates system, used by Leaflet positions. */
export const WGS84_SRID = '4326';

/**
 * Event moving the map of an opened selection modal (see `GeoLocateEvent`), typically emitted by
 * the server in the `@myams.events` of a search response.
 */
export const GEO_POINT_LOCATE_EVENT = 'gis:geo-point:locate';

/** Suffix of the empty-marker input of a PyAMS object widget. */
export const EMPTY_MARKER_SUFFIX = '-empty-marker';

/** Field configuration, as seen by the submission and validation hooks. */
export interface GeoFieldConfig {
    props?: Record<string, unknown>;
}

/** Context received by a field submission serializer (structural copy of the core contract). */
export interface GeoFieldSubmissionContext {
    name: string;
    field?: GeoFieldConfig;
}

/** Context received by a field validation hook (structural copy of the core contract). */
export interface GeoFieldValidationContext {
    field?: GeoFieldConfig;
    t: (key: string) => string;
}

/** Converts a raw coordinate or projection into a trimmed string. */
export function toText(input: unknown): string {
    if (input == null) {
        return '';
    }
    if (typeof input === 'number') {
        return Number.isFinite(input) ? String(input) : '';
    }
    return typeof input === 'string' ? input.trim() : '';
}

/** Parses a typed coordinate (a decimal comma is accepted); `null` when empty or invalid. */
export function parseCoordinate(text: string): number | null {
    const trimmed = text.trim();
    if (trimmed === '') {
        return null;
    }
    const parsed = Number(trimmed.replace(',', '.'));
    return Number.isFinite(parsed) ? parsed : null;
}

/** Formats a computed coordinate, rounded to 7 decimals (about 1 cm in degrees). */
export function formatCoordinate(value: number): string {
    return String(Number(value.toFixed(7)));
}

/** Default projection of a field configuration. */
export function getDefaultProjection(field?: GeoFieldConfig): string | number | undefined {
    const projection = field?.props?.defaultProjection;
    return typeof projection === 'string' || typeof projection === 'number' ? projection : undefined;
}

/** Submitted value of a typed coordinate: an invalid value is sent as is, so that the server reports it. */
export function toSubmittedCoordinate(text: string): string {
    const parsed = parseCoordinate(text);
    return parsed === null ? text : String(parsed);
}

/**
 * Submission format of a PyAMS object widget: `{name}.widgets.{key}` for every value key, and the
 * empty-marker input (`{name}-empty-marker` by default) unless `props.emptyMarker` is `false`.
 */
export function getObjectWidgetSubmittedValues(
    name: string,
    values: Record<string, string>,
    field?: GeoFieldConfig,
): Record<string, unknown> {
    const props = field?.props ?? {};
    const result: Record<string, unknown> = {};
    Object.entries(values).forEach(([key, value]) => {
        result[`${name}.widgets.${key}`] = value;
    });
    if (props.emptyMarker !== false) {
        const suffix = typeof props.emptyMarkerSuffix === 'string' ? props.emptyMarkerSuffix : EMPTY_MARKER_SUFFIX;
        result[`${name}${suffix}`] = props.emptyMarkerValue ?? '1';
    }
    return result;
}
