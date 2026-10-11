/**
 * Configuration types of the `form.geo-area` field.
 *
 * Every type is exported (see SPEC.md, "A props interface must be exported and imported").
 */
import type { GeoFieldBaseProps } from './geoCommon';

/**
 * Value of a `form.geo-area` field: a rectangle given by two opposite corners, `(x1, y1)` (west,
 * south) and `(x2, y2)` (east, north). Coordinates are kept as strings, as typed by the user, and
 * are expressed in the coordinates system identified by `projection` (an SRID, e.g. `"4326"`).
 */
export interface GeoAreaValue {
    x1: string;
    y1: string;
    x2: string;
    y2: string;
    projection: string;
}

/** Props of the `form.geo-area` field. */
export interface GeoAreaFieldProps extends GeoFieldBaseProps {
    /** Labels of the sub-fields (defaults to the extension translations). */
    labels?: { x1?: string; y1?: string; x2?: string; y2?: string; projection?: string };
    /**
     * URL of the area transformation service (`POST`, through the MyAMS `ApiClient`;
     * default `/api/gis/rest/transform/area`).
     */
    transformUrl?: string;
}
