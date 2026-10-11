/**
 * Creation of the layers of a map, and runtime helpers applied to them.
 */
import type L from 'leaflet';
import { ExtensionLoader } from '@myams/core/all';
import { getLayerFactory, normalizeLayerConfig } from './registry';
import type { LayerFactoryContext } from './registry';
import type { LayerConfig } from '../types/map';

/** Error raised when no factory is available for a layer type. */
export class UnknownLayerTypeError extends Error {
    constructor(readonly layerType: string) {
        super(`[pyams_gis] Unknown layer type "${layerType}"`);
        this.name = 'UnknownLayerTypeError';
    }
}

/**
 * Builds the Leaflet layer of a configuration.
 *
 * The configuration is normalized first (legacy PyAMS factories). When its type is unknown and
 * the configuration names the MyAMS `extension` providing it, that extension is loaded before
 * looking for the factory again.
 */
export async function createLayer(config: LayerConfig, context: LayerFactoryContext): Promise<L.Layer | null> {
    const normalized = normalizeLayerConfig(config);
    const type = typeof normalized.type === 'string' && normalized.type ? normalized.type : 'tile';
    let factory = getLayerFactory(type);
    if (!factory && normalized.extension) {
        await ExtensionLoader.loadExtension(normalized.extension);
        factory = getLayerFactory(type);
    }
    if (!factory) {
        throw new UnknownLayerTypeError(type);
    }
    return factory({ ...normalized, type } as LayerConfig, context);
}

interface OpacityLayer {
    setOpacity?: (opacity: number) => unknown;
    setStyle?: (style: L.PathOptions) => unknown;
    eachLayer?: (callback: (layer: L.Layer) => void) => unknown;
    getLayers?: () => L.Layer[];
}

/** Internal members of a `L.MarkerClusterGroup`. */
interface ClusterGroup extends OpacityLayer {
    _featureGroup?: L.FeatureGroup;
    _map?: L.Map | null;
    on: L.Layer['on'];
}

/** Opacity currently applied to the clusters groups. */
const clusterOpacities = new WeakMap<object, number>();

/**
 * Clusters icons are created and destroyed by the group on every move or zoom: the opacity of
 * the group is re-applied to them after each of these updates.
 */
function applyClusterOpacity(group: ClusterGroup, opacity: number): void {
    const known = clusterOpacities.has(group);
    clusterOpacities.set(group, opacity);
    const apply = (): void => {
        const value = clusterOpacities.get(group) ?? 1;
        group._featureGroup?.eachLayer((child) => {
            (child as unknown as OpacityLayer).setOpacity?.(value);
        });
    };
    if (!known) {
        group.on('animationend', apply);
        const bindMap = (): void => {
            group._map?.on('moveend zoomend', apply);
        };
        group.on('add', bindMap);
        group.on('remove', () => {
            group._map?.off('moveend zoomend', apply);
        });
        bindMap();
    }
    apply();
}

/**
 * Applies an opacity to any kind of layer: raster layers (`setOpacity`), markers groups and
 * clusters (each child marker and cluster icon), vector layers (`setStyle`).
 */
export function setLayerOpacity(layer: L.Layer, opacity: number): void {
    const target = layer as unknown as ClusterGroup;
    if (typeof target.eachLayer === 'function') {
        if (typeof target.setStyle === 'function') {
            target.setStyle({ opacity, fillOpacity: opacity * 0.5 });
        }
        // `getLayers()` of a clusters group returns every marker, clustered or not
        const children = typeof target.getLayers === 'function' ? target.getLayers() : [];
        children.forEach((child) => setLayerOpacity(child, opacity));
        if (target._featureGroup) {
            applyClusterOpacity(target, opacity);
        }
        return;
    }
    if (typeof target.setOpacity === 'function') {
        target.setOpacity(opacity);
    } else if (typeof target.setStyle === 'function') {
        target.setStyle({ opacity, fillOpacity: opacity * 0.5 });
    }
}

/** Geographic extent of the markers layers of a map, if any. */
export function getLayersBounds(layers: L.Layer[]): L.LatLngBounds | null {
    let bounds: L.LatLngBounds | null = null;
    for (const layer of layers) {
        const group = layer as unknown as { getBounds?: () => L.LatLngBounds };
        if (typeof group.getBounds !== 'function') {
            continue;
        }
        const layerBounds = group.getBounds();
        if (layerBounds?.isValid()) {
            bounds = bounds ? bounds.extend(layerBounds) : layerBounds;
        }
    }
    return bounds;
}
