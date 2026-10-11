/**
 * Configuration types of the `form.geo-point` field.
 *
 * Every type is exported (see SPEC.md, "A props interface must be exported and imported").
 */
import type { GeoFieldBaseProps } from './geoCommon';

/**
 * Value of a `form.geo-point` field. Coordinates are kept as strings, as typed by the user, and
 * are expressed in the coordinates system identified by `projection` (an SRID, e.g. `"4326"`).
 */
export interface GeoPointValue {
    longitude: string;
    latitude: string;
    projection: string;
}

/** Props of the `form.geo-point` field. */
export interface GeoPointFieldProps extends GeoFieldBaseProps {
    /** Labels of the sub-fields (defaults to the extension translations). */
    labels?: { longitude?: string; latitude?: string; projection?: string };
    /**
     * URL of the point transformation service (`POST`, through the MyAMS `ApiClient`;
     * default `/api/gis/rest/transform/point`).
     */
    transformUrl?: string;
    /** Zoom level used to display an existing position on the map (default: map `zoom`, else 13). */
    markerZoom?: number;
}
