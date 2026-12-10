/**
 * Built-in layer types.
 */
import L from 'leaflet';
import { resolveCRS } from './crs';
import { toBounds } from './geometry';
import { fetchJson } from './http';
import { createMarkersLayer } from './markers';
import { loadEsriLeaflet, loadGoogleMapsApi, loadGoogleMutant } from './plugins';
import { registerLayerFactory } from './registry';
import type { LayerFactoryContext } from './registry';
import type {
    BaseLayerConfig,
    EsriFeatureLayerConfig,
    EsriMapLayerConfig,
    GeoJSONLayerConfig,
    GeoportalLayerConfig,
    GoogleLayerConfig,
    MarkersLayerConfig,
    TileLayerConfig,
    WMSLayerConfig,
} from '../types/map';

export const GEOPORTAL_WMTS_URL = 'https://data.geopf.fr/wmts';
export const GEOPORTAL_PRIVATE_WMTS_URL = 'https://data.geopf.fr/private/wmts';
export const GEOPORTAL_WMS_URL = 'https://data.geopf.fr/wms-r/wms';
export const GEOPORTAL_PRIVATE_WMS_URL = 'https://data.geopf.fr/private/wms-r';
export const GEOPORTAL_ATTRIBUTION = '&copy; <a href="https://www.ign.fr/" target="_blank" rel="noopener">IGN</a>';

/** Removes the `undefined` entries of an options object. */
function compact(options: Record<string, unknown>): Record<string, unknown> {
    return Object.fromEntries(Object.entries(options).filter(([, value]) => value !== undefined));
}

/** Leaflet options shared by every layer type. */
export function getCommonOptions(config: BaseLayerConfig): Record<string, unknown> {
    return compact({
        minZoom: config.minZoom,
        maxZoom: config.maxZoom,
        bounds: toBounds(config.bounds) ?? undefined,
        opacity: config.opacity,
        attribution: config.attribution,
        zIndex: config.zIndex,
        ...config.options,
    });
}

/** Creates the context given to the layer factories. */
export function createFactoryContext(settings: Record<string, unknown>): LayerFactoryContext {
    return {
        L,
        settings,
        commonOptions: getCommonOptions,
        resolveCRS: (input) => resolveCRS(input),
    };
}

/** Escapes a value inserted into an HTML template. */
function escapeHtml(value: unknown): string {
    return String(value ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

/** Replaces the `{name}` placeholders of a template with the (escaped) feature properties. */
export function renderTemplate(template: string, properties: Record<string, unknown>): string {
    return template.replace(/\{\s*([\w.-]+)\s*\}/g, (_, name: string) => escapeHtml(properties[name]));
}

function createTileLayer(config: TileLayerConfig, context: LayerFactoryContext): L.Layer {
    return L.tileLayer(config.url, compact({
        subdomains: config.subdomains,
        tms: config.tms,
        ...context.commonOptions(config),
    }));
}

async function createWMSLayer(config: WMSLayerConfig, context: LayerFactoryContext): Promise<L.Layer> {
    return L.tileLayer.wms(config.url, compact({
        layers: config.layers,
        styles: config.styles,
        format: config.format ?? 'image/png',
        transparent: config.transparent ?? true,
        version: config.version,
        uppercase: config.uppercase,
        crs: await context.resolveCRS(config.crs),
        ...context.commonOptions(config),
    }) as L.WMSOptions);
}

/** Géoplateforme (Géoportail) WMTS tiles URL template. */
export function getGeoportalWMTSUrl(config: GeoportalLayerConfig): string {
    const params = new URLSearchParams({
        SERVICE: 'WMTS',
        REQUEST: 'GetTile',
        VERSION: '1.0.0',
        LAYER: config.layer,
        STYLE: config.style ?? 'normal',
        TILEMATRIXSET: config.tileMatrixSet ?? 'PM',
        FORMAT: config.format ?? 'image/png',
    });
    if (config.apiKey) {
        params.set('apikey', config.apiKey);
    }
    const base = config.url ?? (config.apiKey ? GEOPORTAL_PRIVATE_WMTS_URL : GEOPORTAL_WMTS_URL);
    return `${base}?${params.toString()}&TILEMATRIX={z}&TILEROW={y}&TILECOL={x}`;
}

async function createGeoportalLayer(config: GeoportalLayerConfig, context: LayerFactoryContext): Promise<L.Layer> {
    const common = { attribution: GEOPORTAL_ATTRIBUTION, ...context.commonOptions(config) };
    if (config.service === 'wms') {
        const base = config.url ?? (config.apiKey ? GEOPORTAL_PRIVATE_WMS_URL : GEOPORTAL_WMS_URL);
        const url = config.apiKey ? `${base}?apikey=${encodeURIComponent(config.apiKey)}` : base;
        return L.tileLayer.wms(url, compact({
            layers: config.layer,
            styles: config.style ?? '',
            format: config.format ?? 'image/png',
            transparent: true,
            version: '1.3.0',
            crs: await context.resolveCRS(config.crs),
            ...common,
        }) as L.WMSOptions);
    }
    return L.tileLayer(getGeoportalWMTSUrl(config), { maxNativeZoom: 19, ...common });
}

async function createEsriFeatureLayer(config: EsriFeatureLayerConfig, context: LayerFactoryContext): Promise<L.Layer> {
    const esri = await loadEsriLeaflet();
    const layer = esri.featureLayer(compact({
        url: config.url,
        token: config.token,
        where: config.where,
        fields: config.fields,
        style: config.style ? (): L.PathOptions => config.style as L.PathOptions : undefined,
        ...context.commonOptions(config),
    }) as unknown as L.esri.FeatureLayerOptions);
    if (config.popupTemplate) {
        const template = config.popupTemplate;
        layer.bindPopup((feature) => renderTemplate(
            template,
            ((feature as L.Layer & { feature?: GeoJSON.Feature }).feature?.properties ?? {}) as Record<string, unknown>,
        ));
    }
    return layer;
}

async function createEsriMapLayer(config: EsriMapLayerConfig, context: LayerFactoryContext): Promise<L.Layer> {
    const esri = await loadEsriLeaflet();
    const options = compact({
        url: config.url,
        token: config.token,
        ...context.commonOptions(config),
    });
    if (config.type === 'esri-tiled') {
        return esri.tiledMapLayer(options as unknown as L.esri.TiledMapLayerOptions);
    }
    return esri.dynamicMapLayer(compact({
        ...options,
        layers: config.layers,
        layerDefs: config.layerDefs,
    }) as unknown as L.esri.DynamicMapLayerOptions);
}

interface GoogleMutantFactory {
    gridLayer: { googleMutant: (options: Record<string, unknown>) => L.Layer };
}

async function createGoogleLayer(config: GoogleLayerConfig, context: LayerFactoryContext): Promise<L.Layer> {
    const apiKey = config.apiKey ?? (context.settings.googleApiKey as string | undefined);
    await loadGoogleMapsApi(apiKey);
    await loadGoogleMutant();
    return (L as unknown as GoogleMutantFactory).gridLayer.googleMutant({
        type: config.mapType ?? 'roadmap',
        ...context.commonOptions(config),
    });
}

async function createGeoJSONLayer(config: GeoJSONLayerConfig, context: LayerFactoryContext): Promise<L.Layer> {
    const data = config.data ?? (config.url ? await fetchJson(config.url) : null);
    const { opacity, ...common } = context.commonOptions(config);
    const style = { ...config.style, ...(opacity != null ? { opacity, fillOpacity: opacity } : {}) };
    return L.geoJSON((data ?? undefined) as GeoJSON.GeoJsonObject | undefined, {
        ...common,
        style: (): L.PathOptions => style as L.PathOptions,
    });
}

let registered = false;

/** Registers the built-in layer types; idempotent. */
export function registerBuiltinLayers(): void {
    if (registered) {
        return;
    }
    registered = true;
    registerLayerFactory('tile', (config, context) => createTileLayer(config as TileLayerConfig, context));
    registerLayerFactory('wms', (config, context) => createWMSLayer(config as WMSLayerConfig, context));
    registerLayerFactory('geoportal', (config, context) => createGeoportalLayer(config as GeoportalLayerConfig, context));
    registerLayerFactory('esri-feature', (config, context) => createEsriFeatureLayer(config as EsriFeatureLayerConfig, context));
    registerLayerFactory('esri-tiled', (config, context) => createEsriMapLayer(config as EsriMapLayerConfig, context));
    registerLayerFactory('esri-dynamic', (config, context) => createEsriMapLayer(config as EsriMapLayerConfig, context));
    registerLayerFactory('google', (config, context) => createGoogleLayer(config as GoogleLayerConfig, context));
    registerLayerFactory('geojson', (config, context) => createGeoJSONLayer(config as GeoJSONLayerConfig, context));
    registerLayerFactory('markers', (config, context) => createMarkersLayer(config as MarkersLayerConfig, context));
}
