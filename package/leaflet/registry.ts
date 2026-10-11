/**
 * Layer factories registry.
 *
 * A layer type (`tile`, `wms`…) is associated to a factory building the Leaflet layer from its
 * configuration. Built-in types are registered by `builtinLayers.ts`; any other MyAMS extension
 * can provide its own types:
 *
 * - from code having access to this module: `registerLayerFactory('my.type', factory)`;
 * - from any other extension (another Module Federation remote cannot import this module):
 *   through the global registry `window.__pyams_gis_layer_factories__`, which may be filled
 *   **before** this extension is loaded:
 *
 *   ```js
 *   (window.__pyams_gis_layer_factories__ ??= {})['my.type'] = (config, {L}) => L.tileLayer(...);
 *   ```
 *
 * The context given to the factories provides the Leaflet instance of the extension (`L`), so
 * that external extensions never bundle their own copy of Leaflet.
 */
import type L from 'leaflet';
import type { BaseLayerConfig, CRSInput, LayerConfig } from '../types/map';

/** Context given to a layer factory. */
export interface LayerFactoryContext {
    /** Leaflet instance of the extension (also published as `window.L`). */
    L: typeof L;
    /** Settings of the extension (`@pyams/gis` settings of the application configuration). */
    settings: Record<string, unknown>;
    /** Leaflet options shared by every layer type (zoom limits, bounds, opacity, attribution…). */
    commonOptions: (config: BaseLayerConfig) => Record<string, unknown>;
    /** Resolves a projection (Proj4Leaflet being loaded on demand). */
    resolveCRS: (input: CRSInput | null | undefined) => Promise<L.CRS | undefined>;
}

/** Builds a Leaflet layer from its configuration. */
export type LayerFactory = (
    config: LayerConfig,
    context: LayerFactoryContext,
) => L.Layer | null | Promise<L.Layer | null>;

/** Name of the global registry used by external extensions. */
export const GLOBAL_REGISTRY_NAME = '__pyams_gis_layer_factories__';

const factories = new Map<string, LayerFactory>();

type GlobalRegistry = Record<string, LayerFactory | undefined>;

function getGlobalRegistry(): GlobalRegistry | undefined {
    if (typeof window === 'undefined') {
        return undefined;
    }
    return (window as unknown as Record<string, GlobalRegistry | undefined>)[GLOBAL_REGISTRY_NAME];
}

/** Registers (or replaces) the factory of a layer type. */
export function registerLayerFactory(type: string, factory: LayerFactory): void {
    factories.set(type, factory);
}

/** Removes the factory of a layer type; returns `true` if it existed. */
export function unregisterLayerFactory(type: string): boolean {
    return factories.delete(type);
}

/** Returns the factory of a layer type, from the local or from the global registry. */
export function getLayerFactory(type: string): LayerFactory | undefined {
    const factory = factories.get(type) ?? getGlobalRegistry()?.[type];
    return typeof factory === 'function' ? factory : undefined;
}

/** Lists the known layer types. */
export function listLayerTypes(): string[] {
    return Array.from(new Set([...factories.keys(), ...Object.keys(getGlobalRegistry() ?? {})]));
}

/** Legacy PyAMS factory names (MyAMS.js v2), mapped to the layer types. */
const LEGACY_FACTORIES: Record<string, string> = {
    'MyAMS.gis.factory.TileLayer': 'tile',
    'MyAMS.gis.factory.WMS': 'wms',
    'MyAMS.gis.factory.Geoportal.WMS': 'geoportal',
    'MyAMS.gis.factory.ESRI.Feature': 'esri-feature',
    'MyAMS.gis.factory.Google': 'google',
    'MyAMS.gis.factory.GeoJSON': 'geojson',
};

const GOOGLE_MAP_TYPES = ['roadmap', 'satellite', 'hybrid', 'terrain'];

/**
 * Normalizes a layer configuration: the layer type is resolved from the legacy `factory` name
 * when `type` is missing, and the legacy properties are converted (`type` of a Google layer
 * holding the map type, Géoportail layers being WMS ones).
 */
export function normalizeLayerConfig(config: LayerConfig): LayerConfig {
    const legacyType = config.factory ? LEGACY_FACTORIES[config.factory] : undefined;
    if (!legacyType) {
        return config;
    }
    const normalized: Record<string, unknown> = { ...config, type: legacyType };
    if (legacyType === 'google' && typeof config.type === 'string' && GOOGLE_MAP_TYPES.includes(config.type)) {
        normalized.mapType ??= config.type;
    }
    if (legacyType === 'geoportal') {
        normalized.service ??= 'wms';
    }
    return normalized as LayerConfig;
}
