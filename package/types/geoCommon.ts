/**
 * Configuration types shared by the geographic form fields (`form.geo-point`, `form.geo-area`).
 *
 * Every type is exported (see SPEC.md, "A props interface must be exported and imported").
 */
import type { ComponentConfig } from '@myams/core/all';
import type { Map as LeafletMap } from 'leaflet';
import type { BoundsInput, LatLngInput, MapViewProps } from './map';

/** A coordinates system offered in the projection selector. */
export interface ProjectionOption {
    /** SRID of the coordinates system (e.g. `4326`, `2154`). */
    value: string | number;
    label: string;
}

/** Corner of the map where a Leaflet control is displayed. */
export type MapControlPosition = 'topleft' | 'topright' | 'bottomleft' | 'bottomright';

/**
 * Dynamic components displayed over the map of the selection modal (e.g. a search form).
 *
 * The components are rendered by the MyAMS `DynamicRenderer`, in a Leaflet control (clicks and
 * scrolls inside it don't reach the map); each one receives a `geoPoint` prop
 * ({@link GeoOverlayContext}).
 */
export interface GeoMapOverlay {
    /** Components configurations (server-driven UI). */
    components: ComponentConfig[];
    /** Corner of the map (default `topright`). */
    position?: MapControlPosition;
    /** Extra CSS class of the overlay container. */
    className?: string;
}

/** `geoPoint` prop given to the components of a {@link GeoMapOverlay}. */
export interface GeoOverlayContext {
    /** Name of the field; to send back as the `target` of the locate event. */
    field: string;
    /** Name of the event moving the map (`gis:geo-point:locate`). */
    locateEvent: string;
    /** The Leaflet map, e.g. to restrict a search to the displayed extent. */
    map: LeafletMap;
}

/**
 * Payload of the `gis:geo-point:locate` event, which moves the map of an opened selection modal
 * (`form.geo-point` and `form.geo-area` fields).
 *
 * Typically emitted by the server in the `@myams.events` of a search response:
 * `{"type": "gis:geo-point:locate", "payload": {"target": "...", "position": {"lat": 48.85, "lon": 2.35}}}`.
 */
export interface GeoLocateEvent {
    /** Name of the targeted field; when set, the modals of other fields ignore the event. */
    target?: string;
    /** Position (WGS84) to center the map on. */
    position?: LatLngInput;
    /** Extent (WGS84) to display; takes precedence over `position` for the map view. */
    bounds?: BoundsInput;
    /** Zoom level used with `position` (default: field `markerZoom`, else the current zoom). */
    zoom?: number;
    /** Selects the result (default `true`; ignored in read-only mode): the `position` for a point
     * field; the `bounds`, else the GeoJSON result extent, for an area field. */
    select?: boolean;
    /**
     * GeoJSON object (WGS84; geometry, feature or feature collection) displayed over the map to
     * show the result (e.g. a polygon). Each locate event replaces the result of the previous one.
     */
    geojson?: unknown;
    /** URL (`GET`) of the GeoJSON object to display, when `geojson` is not set. */
    geojsonUrl?: string;
    /** Leaflet path options of the result (default: a non-interactive, highlighted style). */
    style?: Record<string, unknown>;
    /** Fits the map on the result when neither `bounds` nor `position` is set (default `true`). */
    fit?: boolean;
}

/** Props shared by the geographic form fields. */
export interface GeoFieldBaseProps {
    /** Field name; the submitted inputs are `{name}.widgets.{coordinate|projection}`. */
    name: string;
    value: unknown;
    onChange: (value: unknown) => void;
    disabled?: boolean;
    readOnly?: boolean;
    required?: boolean;
    error?: string[];
    aria?: Record<string, string>;
    /** Legend of the fieldset wrapping the field (the field label). */
    legend?: string;
    /** Help text, displayed as a tooltip of the legend. */
    description?: string;
    /** Bootstrap column classes of the sub-fields labels (default `col-md-3`). */
    labelCols?: string;
    /** Bootstrap column classes of the coordinates inputs (default `col-md-4`). */
    coordinateCols?: string;
    /** Bootstrap column classes of the projection selector and action buttons (default `col-md-9`). */
    fieldCols?: string;
    /** Extra CSS class of the coordinates inputs. */
    inputClassName?: string;
    /** Coordinates systems offered in the projection selector. */
    projections?: ProjectionOption[];
    /** Projection used when the value has none (e.g. a new, empty value). */
    defaultProjection?: string | number;
    /** Forbids typing the coordinates: they can only be selected on the map (default `false`). */
    coordinatesReadOnly?: boolean;
    /** URL of the transformation service (`POST`, through the MyAMS `ApiClient`). */
    transformUrl?: string;
    /** Configuration of the map displayed in the selection modal. */
    map?: MapViewProps;
    /** URL (`GET`, through the `ApiClient`) of the map configuration, when `map` is not set. */
    mapConfigUrl?: string;
    /** Title of the selection modal. */
    mapTitle?: string;
    /** Dynamic components displayed over the map of the selection modal (e.g. a search form). */
    mapOverlay?: GeoMapOverlay;
    /** Submits `{name}-empty-marker`, required by the PyAMS object widget (default `true`). */
    emptyMarker?: boolean;
    /** Suffix of the empty-marker input name (default `"-empty-marker"`). */
    emptyMarkerSuffix?: string;
    /** Value of the empty-marker input (default `"1"`). */
    emptyMarkerValue?: string;
    /** Extra props given to the `form.react-select` projection selector. */
    projectionSelectProps?: Record<string, unknown>;
}
