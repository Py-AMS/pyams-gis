/**
 * Entry point of the pyams_gis extension.
 *
 * Registers the PyAMS GIS components in the MyAMS `ComponentRegistry`, injects the extension
 * translations into the shared i18next instance, and publishes the JavaScript API used by the
 * other extensions to provide their own layer types (`window.__pyams_gis__`).
 *
 * The server references a component through `@ui_config(component='…')` and passes it its JSON
 * configuration (see `package/types/`), e.g.:
 * `{ "component": "pyams_gis.map", "props": { "layers": [ … ], "center": { "lat": 48.85, "lon": 2.35 } } }`
 *
 * New components (e.g. new form fields) must be added to the
 * `COMPONENTS` list below **and** exposed in `vite.config.ts`.
 */

import { ComponentRegistry } from '@myams/core/all';

import { GeoAreaField, GeoPointField, MapView } from './components';
import { registerTranslations } from './i18n';
import { publishApi } from './leaflet/api';

/** Languages shipped with this extension (mirrors the MyAMS core list). */
export const SUPPORTED_LANGUAGES = ['en', 'fr', 'es', 'de', 'zh', 'hi', 'ar', 'pt'] as const;

/** Name of the extension, used as the `source` of the registered components. */
export const EXTENSION_NAME = '@pyams/gis';

/** Components of the extension: registry key, component, description. */
const COMPONENTS: [string, unknown, string][] = [
    ['pyams_gis.map', MapView, 'Leaflet map (tiles, WMS, Géoportail, ESRI, Google layers, markers)'],
    ['form.geo-point', GeoPointField, 'Geographic point input (coordinates, projection, map selection)'],
    ['form.geo-area', GeoAreaField, 'Geographic area input (corners coordinates, projection, map selection)'],
];

// Register translations as soon as the extension loads
void registerTranslations();
publishApi();

for (const [key, component, description] of COMPONENTS) {
    ComponentRegistry.register(key, component as never, EXTENSION_NAME, description);
}

export { GeoAreaField, GeoPointField, MapView, registerTranslations, publishApi };
export { GeoAreaMapModal, GeoPointMapModal } from './components';
export {
    DEFAULT_TRANSFORM_URL,
    GEO_POINT_LOCATE_EVENT,
    WGS84_SRID,
    getGeoPointSubmittedValues,
    isGeoPointEmpty,
    normalizeGeoPointValue,
    transformPoint,
    validateGeoPointValue,
} from './fields/geoPoint';
export {
    DEFAULT_AREA_TRANSFORM_URL,
    getGeoAreaSubmittedValues,
    isGeoAreaEmpty,
    normalizeGeoAreaValue,
    transformArea,
    validateGeoAreaValue,
} from './fields/geoArea';
export { FullscreenButton, LayersControl } from './components';
export { registerBuiltinLayers, renderTemplate } from './leaflet/builtinLayers';
export { resolveCRS } from './leaflet/crs';
export { toBounds, toLatLng, toPoint } from './leaflet/geometry';
export { createLayer, setLayerOpacity } from './leaflet/layers';
export {
    getLayerFactory,
    listLayerTypes,
    normalizeLayerConfig,
    registerLayerFactory,
    unregisterLayerFactory,
} from './leaflet/registry';
export type { LayerFactory, LayerFactoryContext } from './leaflet/registry';
export type { PyAMSGisApi } from './leaflet/api';
export type * from './types/map';
export type * from './types/geoCommon';
export type * from './types/geoPoint';
export type * from './types/geoArea';
