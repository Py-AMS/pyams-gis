/**
 * Configuration types of the `pyams_gis.map` component.
 *
 * Every type is exported (see SPEC.md, "A props interface must be exported and imported"): the
 * Module Federation DTS plugin only compiles the exposed entry points and their imports.
 */
import type { NavigationAction } from '@myams/core/all';
import type { Map as LeafletMap } from 'leaflet';

/** A geographic position: `{lat, lon}` (PyAMS format), `{lat, lng}` (Leaflet) or `[lat, lng]`. */
export type LatLngInput =
    | { lat: number; lon: number }
    | { lat: number; lng: number }
    | [number, number];

/**
 * A geographic extent: two opposite corners, or an object with its four limits.
 * Corners may be given in any order.
 */
export type BoundsInput =
    | [LatLngInput, LatLngInput]
    | { south: number; west: number; north: number; east: number };

/** A pair of pixel values (`[x, y]` or `[width, height]`). */
export type PointInput = [number, number] | { x: number; y: number };

/**
 * Projection (coordinate reference system).
 *
 * A string designates a built-in or a predefined projection (`"EPSG:3857"`, `"EPSG:4326"`,
 * `"EPSG:3395"`, `"Simple"`, `"EPSG:2154"`, `"EPSG:27572"`), legacy PyAMS notations being accepted
 * too (`"L.CRS.EPSG3857"`, `"L.geoportalCRS.EPSG2154"`). An object declares any other projection
 * through its proj4 definition.
 */
export type CRSInput = string | ProjectedCRSConfig;

/** A projection declared through its proj4 definition (loaded with Proj4Leaflet). */
export interface ProjectedCRSConfig {
    /** Projection code (e.g. `"EPSG:2154"`). */
    code: string;
    /** proj4 definition string; may be omitted for a predefined code. */
    proj4def?: string;
    /** Zoom levels resolutions (projection units per pixel), required to use it as the map CRS. */
    resolutions?: number[];
    /** Tiles grid origin, in projected coordinates. */
    origin?: [number, number];
    /** Projected bounds `[[minX, minY], [maxX, maxY]]`. */
    bounds?: [[number, number], [number, number]];
}

/** Built-in layer types. Any other string designates a layer type registered by an extension. */
export type BuiltinLayerType =
    | 'tile'
    | 'wms'
    | 'geoportal'
    | 'esri-feature'
    | 'esri-tiled'
    | 'esri-dynamic'
    | 'google'
    | 'geojson'
    | 'markers';

/** Properties shared by every layer, whatever its type. */
export interface BaseLayerConfig {
    /** Layer type (`tile`, `wms`, …, or a type registered by an extension). */
    type?: BuiltinLayerType | string;
    /** Legacy PyAMS factory name (`MyAMS.gis.factory.TileLayer`…), used when `type` is missing. */
    factory?: string;
    /** Unique layer name (identifier). */
    name: string;
    /** Label displayed in the layers selector (defaults to `name`). */
    title?: string;
    /** Overlay (`true`) or base layer (`false`, default except for markers layers). */
    isOverlay?: boolean;
    /**
     * Initial visibility. For base layers, the first visible one is displayed (the first base
     * layer by default); overlays are visible by default.
     */
    isVisible?: boolean;
    /** Initial opacity, between 0 and 1. */
    opacity?: number;
    /** Displays an opacity slider for this overlay in the layers selector (default `true`). */
    opacityControl?: boolean;
    /** Minimum zoom level at which the layer is displayed. */
    minZoom?: number;
    /** Maximum zoom level at which the layer is displayed. */
    maxZoom?: number;
    /** Geographic extent outside of which the layer is not loaded. */
    bounds?: BoundsInput;
    /** Projection used to request the layer (WMS layers). */
    crs?: CRSInput;
    /** Attribution (HTML). */
    attribution?: string;
    /** Stacking order of the layer. */
    zIndex?: number;
    /** Name of the MyAMS extension providing this layer type, loaded on demand. */
    extension?: string;
    /** Raw Leaflet options, merged last into the layer options. */
    options?: Record<string, unknown>;
    [key: string]: unknown;
}

/** Tiles layer (`L.TileLayer`), e.g. OpenStreetMap. */
export interface TileLayerConfig extends BaseLayerConfig {
    type: 'tile';
    /** URL template (`https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png`). */
    url: string;
    subdomains?: string | string[];
    tms?: boolean;
}

/** OGC WMS layer (`L.TileLayer.WMS`). */
export interface WMSLayerConfig extends BaseLayerConfig {
    type: 'wms';
    url: string;
    layers: string;
    styles?: string;
    format?: string;
    transparent?: boolean;
    version?: string;
    uppercase?: boolean;
}

/** IGN Géoplateforme (Géoportail) layer, WMTS by default. */
export interface GeoportalLayerConfig extends BaseLayerConfig {
    type: 'geoportal';
    /** Layer technical name (e.g. `GEOGRAPHICALGRIDSYSTEMS.PLANIGNV2`). */
    layer: string;
    /** API key, only required by private layers. */
    apiKey?: string;
    /** `wmts` (default) or `wms`. */
    service?: 'wmts' | 'wms';
    format?: string;
    style?: string;
    /** WMTS tiles matrix set (default `PM`). */
    tileMatrixSet?: string;
    /** Service URL override. */
    url?: string;
}

/** ESRI ArcGIS feature layer (`esri-leaflet` `featureLayer`). */
export interface EsriFeatureLayerConfig extends BaseLayerConfig {
    type: 'esri-feature';
    url: string;
    /** Access token or API key. */
    token?: string;
    /** SQL filter expression. */
    where?: string;
    /** Fields to retrieve. */
    fields?: string[];
    /** Leaflet path style applied to the features. */
    style?: Record<string, unknown>;
    /** Feature property template displayed in a popup (`{NAME}` placeholders). */
    popupTemplate?: string;
}

/** ESRI ArcGIS cached (`esri-tiled`) or dynamic (`esri-dynamic`) map service. */
export interface EsriMapLayerConfig extends BaseLayerConfig {
    type: 'esri-tiled' | 'esri-dynamic';
    url: string;
    token?: string;
    /** Displayed sub-layers ids (dynamic services). */
    layers?: number[];
    /** Per sub-layer filters (dynamic services). */
    layerDefs?: Record<string, string>;
}

/** Google Maps layer (`Leaflet.GridLayer.GoogleMutant`). */
export interface GoogleLayerConfig extends BaseLayerConfig {
    type: 'google';
    /** Google Maps API key (defaults to the `googleApiKey` extension setting). */
    apiKey?: string;
    /** Map type. */
    mapType?: 'roadmap' | 'satellite' | 'hybrid' | 'terrain';
}

/** GeoJSON layer, from inline data or from a URL. */
export interface GeoJSONLayerConfig extends BaseLayerConfig {
    type: 'geojson';
    url?: string;
    data?: unknown;
    style?: Record<string, unknown>;
}

/** Marker icon: an image, or HTML content (`L.DivIcon`). */
export interface MarkerIconConfig {
    url?: string;
    retinaUrl?: string;
    html?: string;
    size?: PointInput;
    anchor?: PointInput;
    popupAnchor?: PointInput;
    tooltipAnchor?: PointInput;
    className?: string;
}

/** Tooltip of a marker. */
export interface MarkerTooltipConfig {
    content: string;
    /** `content` is HTML (otherwise displayed as plain text). */
    html?: boolean;
    permanent?: boolean;
    direction?: 'right' | 'left' | 'top' | 'bottom' | 'center' | 'auto';
    className?: string;
}

/** A single marker. */
export interface MarkerConfig {
    id?: string | number;
    /** Position (`lat`/`lon` or `lat`/`lng`). */
    lat?: number;
    lon?: number;
    lng?: number;
    /** Legacy PyAMS position (`x` = longitude, `y` = latitude). */
    point?: { x: number; y: number };
    /** Accessible title of the marker. */
    title?: string;
    /** Tooltip: plain text, or a full configuration. */
    tooltip?: string | MarkerTooltipConfig;
    /** Legacy tooltip text. */
    label?: string;
    /** Popup content (HTML). */
    popup?: string;
    /** Marker specific icon. */
    icon?: MarkerIconConfig;
    /** Navigation action executed when the marker is activated (click, Enter key). */
    action?: NavigationAction;
    /** Legacy target URL, executed as a `redirect` action. */
    href?: string;
    [key: string]: unknown;
}

/** Markers layer, clustered by default. */
export interface MarkersLayerConfig extends BaseLayerConfig {
    type: 'markers';
    markers?: MarkerConfig[];
    /** URL returning `{markers: MarkerConfig[]}` (or a plain array), loaded through `ApiClient`. */
    url?: string;
    /** Default icon of the layer markers. */
    icon?: MarkerIconConfig;
    /** Groups close markers in clusters (default `true`). */
    cluster?: boolean;
    /** Leaflet.markercluster options. */
    clusterOptions?: Record<string, unknown>;
    /** CSS class added to the clusters icons. */
    clusterClass?: string;
    /** CSS class added to the markers tooltips. */
    tooltipClass?: string;
}

/** Any layer configuration. */
export type LayerConfig =
    | TileLayerConfig
    | WMSLayerConfig
    | GeoportalLayerConfig
    | EsriFeatureLayerConfig
    | EsriMapLayerConfig
    | GoogleLayerConfig
    | GeoJSONLayerConfig
    | MarkersLayerConfig
    | BaseLayerConfig;

/** Props of the `pyams_gis.map` component. */
export interface MapViewProps {
    /** Element id. */
    id?: string;
    /** Layers, in display order. */
    layers?: LayerConfig[];
    /** Map projection (default `EPSG:3857`). */
    crs?: CRSInput;
    /** Initial center (with `zoom`). */
    center?: LatLngInput;
    /** Initial zoom level. */
    zoom?: number;
    /** Initial extent (takes precedence over `center` / `zoom`). */
    bounds?: BoundsInput;
    /**
     * `auto`: fits the initial view to the visible markers of the map, when there are some.
     * Defaults to `auto` when neither `bounds` nor `center` is set, `none` otherwise.
     */
    adjust?: 'auto' | 'none';
    minZoom?: number;
    maxZoom?: number;
    /** Extent outside of which the map cannot be moved. */
    maxBounds?: BoundsInput;
    /** Displays the attributions (default `true`). */
    attributionControl?: boolean;
    /** Displays the zoom buttons (default `true`). */
    zoomControl?: boolean;
    /** Displays the scale (defaults to `zoomControl`). */
    scaleControl?: boolean;
    /** Displays the full screen button (default `false`). */
    fullscreenControl?: boolean;
    /** Displays the layers selector, when there is something to select (default `true`). */
    layerControl?: boolean;
    /** Keyboard navigation (default `true`). */
    keyboard?: boolean;
    /** Zoom with the mouse wheel (default `true`). */
    scrollWheelZoom?: boolean;
    /** Map moves by drag (default `true`). */
    dragging?: boolean;
    /** Map height (CSS length, or pixels; default `400px`). */
    height?: string | number;
    /** Extra CSS class of the container. */
    className?: string;
    /** Accessible label of the map. */
    ariaLabel?: string;
    /** Raw Leaflet map options, merged last. */
    options?: Record<string, unknown>;
    /**
     * Programmatic use only (not JSON): called with the Leaflet map once it is built and its layers
     * are displayed, and with `null` when it is removed. Never triggers a rebuild of the map.
     */
    onMapReady?: (map: LeafletMap | null) => void;
}
