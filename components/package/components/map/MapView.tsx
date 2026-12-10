/**
 * `pyams_gis.map` component: a Leaflet map built from a JSON configuration.
 *
 * The map is made of base layers (only one displayed at a time) and of overlays (displayed
 * independently, with an optional opacity); every layer is built by the factory registered for
 * its type (see `leaflet/registry.ts`), so that other extensions can provide their own types.
 *
 * This module is exposed through Module Federation (`./MapView`): the host only evaluates this
 * module (never `package/index.ts`), so it registers the extension translations by itself.
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ExtensionLoader } from '@myams/core/all';
import L from 'leaflet';

import { registerTranslations } from '../../i18n';
import { publishApi } from '../../leaflet/api';
import { createFactoryContext, registerBuiltinLayers } from '../../leaflet/builtinLayers';
import { resolveCRS } from '../../leaflet/crs';
import { toBounds, toLatLng } from '../../leaflet/geometry';
import { createLayer, getLayersBounds, setLayerOpacity } from '../../leaflet/layers';
import { normalizeLayerConfig } from '../../leaflet/registry';
import { injectStyles, setupLeaflet } from '../../leaflet/setup';
import { FullscreenButton } from './FullscreenButton';
import { LayersControl } from './LayersControl';
import type { LayerControlEntry } from './LayersControl';
import type { LayerConfig, MapViewProps, TileLayerConfig } from '../../types/map';

void registerTranslations();

/** Name of the extension, used to read its settings from the application configuration. */
export const MAP_EXTENSION_NAME = '@pyams/gis';

/** Initial view of a map declaring neither `bounds` nor `center`, nor any marker. */
export const DEFAULT_CENTER: [number, number] = [46.6, 2.4];
export const DEFAULT_ZOOM = 5;
/** Zoom level used to display a single marker, when `zoom` is not set. */
export const DEFAULT_MARKER_ZOOM = 15;

/** Layer displayed by a map declaring no layer. */
export const DEFAULT_LAYER: TileLayerConfig = {
    type: 'tile',
    name: 'osm',
    title: 'OpenStreetMap',
    url: 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
    maxZoom: 19,
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">'
        + 'OpenStreetMap</a> contributors',
};

/** Props used to (re)build the map; the other ones only change its container. */
type MapConfig = Omit<MapViewProps, 'id' | 'className' | 'height' | 'ariaLabel' | 'onMapReady'>;

/** Whether a layer is an overlay (markers layers are overlays by default). */
export function isOverlayLayer(config: LayerConfig): boolean {
    return config.isOverlay ?? config.type === 'markers';
}

/** Computes the initial visibility of the layers: a single base layer, every overlay by default. */
export function getInitialVisibility(configs: LayerConfig[]): boolean[] {
    const baseIndexes = configs
        .map((config, index) => (isOverlayLayer(config) ? -1 : index))
        .filter((index) => index >= 0);
    const visibleBase = baseIndexes.find((index) => configs[index].isVisible === true) ?? baseIndexes[0];
    return configs.map((config, index) => (isOverlayLayer(config) ? config.isVisible !== false : index === visibleBase));
}

function toCssLength(value: string | number | undefined): string {
    if (value == null || value === '') {
        return '400px';
    }
    return typeof value === 'number' ? `${value}px` : value;
}

/** Sets the initial view of the map. */
function applyInitialView(map: L.Map, config: MapConfig, layers: L.Layer[]): void {
    const bounds = toBounds(config.bounds);
    const center = toLatLng(config.center);
    const adjust = config.adjust ?? (bounds || center ? 'none' : 'auto');
    const markersBounds = adjust === 'auto' ? getLayersBounds(layers) : null;
    if (markersBounds) {
        if (markersBounds.getNorthEast().equals(markersBounds.getSouthWest())) {
            map.setView(markersBounds.getCenter(), config.zoom ?? DEFAULT_MARKER_ZOOM);
        } else {
            map.fitBounds(markersBounds, { padding: [20, 20] });
        }
    } else if (bounds?.isValid()) {
        map.fitBounds(bounds);
    } else {
        map.setView(center ?? DEFAULT_CENTER, config.zoom ?? DEFAULT_ZOOM);
    }
}

interface LoadedLayer {
    entry: LayerControlEntry;
    layer: L.Layer;
}

export const MapView: React.FC<MapViewProps> = ({ id, className, height, ariaLabel, onMapReady, ...config }) => {
    const { t } = useTranslation();
    const onMapReadyRef = useRef(onMapReady);
    onMapReadyRef.current = onMapReady;
    const containerRef = useRef<HTMLDivElement>(null);
    const canvasRef = useRef<HTMLDivElement>(null);
    const mapRef = useRef<L.Map | null>(null);
    const layersRef = useRef(new Map<string, L.Layer>());
    const [entries, setEntries] = useState<LayerControlEntry[]>([]);
    const entriesRef = useRef(entries);
    entriesRef.current = entries;
    const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
    const [failedLayers, setFailedLayers] = useState<string[]>([]);

    // The map is rebuilt only when its configuration really changes
    const configKey = JSON.stringify(config);

    useEffect(() => {
        const canvas = canvasRef.current;
        if (!canvas) {
            return undefined;
        }
        const mapConfig = JSON.parse(configKey) as MapConfig;
        let cancelled = false;
        let map: L.Map | null = null;
        let resizeObserver: ResizeObserver | null = null;
        setStatus('loading');
        setFailedLayers([]);
        setEntries([]);

        injectStyles();
        setupLeaflet();
        registerBuiltinLayers();
        publishApi();

        const build = async (): Promise<void> => {
            const crs = mapConfig.crs ? await resolveCRS(mapConfig.crs, true) : undefined;
            if (cancelled) {
                return;
            }
            const zoomControl = mapConfig.zoomControl !== false;
            map = L.map(canvas, {
                crs: crs ?? L.CRS.EPSG3857,
                zoomControl,
                attributionControl: mapConfig.attributionControl !== false,
                keyboard: mapConfig.keyboard !== false,
                scrollWheelZoom: mapConfig.scrollWheelZoom !== false,
                dragging: mapConfig.dragging !== false,
                touchZoom: true,
                doubleClickZoom: true,
                minZoom: mapConfig.minZoom,
                maxZoom: mapConfig.maxZoom,
                maxBounds: toBounds(mapConfig.maxBounds) ?? undefined,
                ...mapConfig.options,
            });
            mapRef.current = map;
            if (mapConfig.scaleControl ?? zoomControl) {
                L.control.scale({ imperial: false }).addTo(map);
            }
            if (typeof ResizeObserver !== 'undefined') {
                const observed = map;
                resizeObserver = new ResizeObserver(() => observed.invalidateSize());
                resizeObserver.observe(canvas);
            }

            const settings = ExtensionLoader.getSettings(MAP_EXTENSION_NAME) ?? {};
            const context = createFactoryContext(settings);
            const configs = (mapConfig.layers?.length ? mapConfig.layers : [DEFAULT_LAYER]).map((layerConfig, index) => {
                const normalized = normalizeLayerConfig(layerConfig);
                return { ...normalized, name: normalized.name || `layer-${index}` } as LayerConfig;
            });
            const visibility = getInitialVisibility(configs);
            const failed: string[] = [];
            const results = await Promise.all(configs.map(async (layerConfig, index): Promise<LoadedLayer | null> => {
                try {
                    const layer = await createLayer(layerConfig, context);
                    if (!layer) {
                        return null;
                    }
                    const isOverlay = isOverlayLayer(layerConfig);
                    return {
                        layer,
                        entry: {
                            name: layerConfig.name,
                            title: layerConfig.title || layerConfig.name,
                            isOverlay,
                            visible: visibility[index],
                            opacity: layerConfig.opacity ?? 1,
                            opacityControl: isOverlay && layerConfig.opacityControl !== false,
                        },
                    };
                } catch (error) {
                    console.error(`[pyams_gis] Layer "${layerConfig.name}" cannot be created`, error);
                    failed.push(layerConfig.title || layerConfig.name);
                    return null;
                }
            }));
            if (cancelled || !map) {
                return;
            }
            const loaded = results.filter((result): result is LoadedLayer => result !== null);
            // A base layer selected by default but which failed: the first available one is used
            if (!loaded.some(({ entry }) => !entry.isOverlay && entry.visible)) {
                const firstBase = loaded.find(({ entry }) => !entry.isOverlay);
                if (firstBase) {
                    firstBase.entry.visible = true;
                }
            }
            layersRef.current = new Map(loaded.map(({ entry, layer }) => [entry.name, layer]));
            for (const { entry, layer } of loaded) {
                const configured = configs.find((layerConfig) => layerConfig.name === entry.name);
                // Base layers are kept below the overlays, whatever the order in which they are displayed
                if (!entry.isOverlay && configured?.zIndex == null) {
                    (layer as unknown as { setZIndex?: (zIndex: number) => void }).setZIndex?.(0);
                }
                if (entry.visible) {
                    layer.addTo(map);
                    if (entry.opacity !== 1) {
                        setLayerOpacity(layer, entry.opacity);
                    }
                }
            }
            applyInitialView(map, mapConfig, loaded.filter(({ entry }) => entry.visible).map(({ layer }) => layer));
            setEntries(loaded.map(({ entry }) => entry));
            setFailedLayers(failed);
            setStatus('ready');
            onMapReadyRef.current?.(map);
        };

        build().catch((error: unknown) => {
            console.error('[pyams_gis] Map cannot be created', error);
            if (!cancelled) {
                setStatus('error');
            }
        });

        return () => {
            cancelled = true;
            resizeObserver?.disconnect();
            if (map) {
                onMapReadyRef.current?.(null);
                map.remove();
            }
            mapRef.current = null;
            layersRef.current = new Map();
        };
    }, [configKey]);

    const selectBaseLayer = useCallback((name: string) => {
        const map = mapRef.current;
        if (!map) {
            return;
        }
        setEntries(entriesRef.current.map((entry) => {
            if (entry.isOverlay) {
                return entry;
            }
            const layer = layersRef.current.get(entry.name);
            const visible = entry.name === name;
            if (layer && visible && !map.hasLayer(layer)) {
                layer.addTo(map);
                if (entry.opacity !== 1) {
                    setLayerOpacity(layer, entry.opacity);
                }
            } else if (layer && !visible && map.hasLayer(layer)) {
                map.removeLayer(layer);
            }
            return { ...entry, visible };
        }));
    }, []);

    const toggleOverlay = useCallback((name: string, visible: boolean) => {
        const map = mapRef.current;
        const layer = layersRef.current.get(name);
        if (!map || !layer) {
            return;
        }
        const entry = entriesRef.current.find((item) => item.name === name);
        if (visible) {
            layer.addTo(map);
            if (entry && entry.opacity !== 1) {
                setLayerOpacity(layer, entry.opacity);
            }
        } else {
            map.removeLayer(layer);
        }
        setEntries(entriesRef.current.map((item) => (item.name === name ? { ...item, visible } : item)));
    }, []);

    const changeOpacity = useCallback((name: string, opacity: number) => {
        const layer = layersRef.current.get(name);
        if (layer) {
            setLayerOpacity(layer, opacity);
        }
        setEntries(entriesRef.current.map((item) => (item.name === name ? { ...item, opacity } : item)));
    }, []);

    const onFullscreenChange = useCallback(() => {
        mapRef.current?.invalidateSize();
    }, []);

    const showLayersControl = useMemo(() => {
        if (config.layerControl === false) {
            return false;
        }
        const baseCount = entries.filter((entry) => !entry.isOverlay).length;
        return baseCount > 1 || entries.some((entry) => entry.isOverlay);
    }, [config.layerControl, entries]);

    const label = ariaLabel || t('map.label');
    return (
        <div
            id={id}
            ref={containerRef}
            className={['pyams-gis-map', className].filter(Boolean).join(' ')}
            style={{ height: toCssLength(height) }}
            role="region"
            aria-label={label}
            aria-busy={status === 'loading'}
        >
            <div ref={canvasRef} className="pyams-gis-map__canvas" aria-label={label} />
            {(showLayersControl || config.fullscreenControl) && (
                <div className="pyams-gis-map__controls">
                    {config.fullscreenControl && (
                        <FullscreenButton target={containerRef} onChange={onFullscreenChange} />
                    )}
                    {showLayersControl && (
                        <LayersControl
                            entries={entries}
                            onSelectBaseLayer={selectBaseLayer}
                            onToggleOverlay={toggleOverlay}
                            onChangeOpacity={changeOpacity}
                        />
                    )}
                </div>
            )}
            {status === 'loading' && (
                <div className="pyams-gis-map__status">
                    <div className="spinner-border text-secondary" role="status">
                        <span className="visually-hidden">{t('map.loading')}</span>
                    </div>
                </div>
            )}
            {status === 'error' && (
                <div className="pyams-gis-map__error alert alert-danger py-2" role="alert">
                    {t('map.error')}
                </div>
            )}
            {failedLayers.length > 0 && (
                <div className="pyams-gis-map__error alert alert-warning alert-dismissible py-2" role="alert">
                    {t('map.layerError', { layers: failedLayers.join(', ') })}
                    <button
                        type="button"
                        className="btn-close py-2"
                        aria-label={t('map.close')}
                        onClick={() => setFailedLayers([])}
                    />
                </div>
            )}
        </div>
    );
};

export default MapView;
