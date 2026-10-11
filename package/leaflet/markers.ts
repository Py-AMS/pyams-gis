/**
 * Markers layers: markers clustered by default, with an optional tooltip and popup, and a MyAMS
 * navigation action executed when a marker is activated (click, or Enter key when focused).
 */
import L from 'leaflet';
import { NavigationHandler } from '@myams/core/all';
import type { NavigationAction } from '@myams/core/all';
import { toLatLng, toPoint } from './geometry';
import { fetchJson } from './http';
import { loadMarkerCluster } from './plugins';
import type { LayerFactoryContext } from './registry';
import type { MarkerConfig, MarkerIconConfig, MarkersLayerConfig } from '../types/map';

/** Registry key of the component, given as the source of the markers actions. */
export const MARKER_ACTION_SOURCE = 'pyams_gis.map';

/** Builds a Leaflet icon; `undefined` keeps the default Leaflet marker. */
export function createIcon(config: MarkerIconConfig | undefined): L.Icon | L.DivIcon | undefined {
    if (!config) {
        return undefined;
    }
    const common = {
        iconSize: toPoint(config.size),
        iconAnchor: toPoint(config.anchor),
        popupAnchor: toPoint(config.popupAnchor),
        tooltipAnchor: toPoint(config.tooltipAnchor),
        className: config.className,
    };
    if (config.url) {
        return L.icon({ ...common, iconUrl: config.url, iconRetinaUrl: config.retinaUrl });
    }
    if (config.html != null) {
        return L.divIcon({ ...common, html: config.html });
    }
    return undefined;
}

/** Position of a marker (`lat`/`lon`, `lat`/`lng`, or legacy `point.x`/`point.y`). */
export function getMarkerPosition(marker: MarkerConfig): L.LatLng | null {
    if (marker.point) {
        return toLatLng({ lat: marker.point.y, lon: marker.point.x });
    }
    if (marker.lat == null) {
        return null;
    }
    return toLatLng({ lat: marker.lat, lng: (marker.lng ?? marker.lon) as number });
}

/** Navigation action of a marker (`action`, or legacy `href` executed as a redirect). */
export function getMarkerAction(marker: MarkerConfig): NavigationAction | undefined {
    if (marker.action) {
        return marker.action;
    }
    return marker.href ? { type: 'redirect', target: marker.href } : undefined;
}

/** Tooltip content: plain text is never interpreted as HTML. */
function createTooltipContent(marker: MarkerConfig): { content: HTMLElement | string; options: L.TooltipOptions } | null {
    const tooltip = typeof marker.tooltip === 'string' ? { content: marker.tooltip } : marker.tooltip;
    const text = tooltip?.content ?? marker.label;
    if (!text) {
        return null;
    }
    const options: L.TooltipOptions = {
        direction: tooltip && 'direction' in tooltip ? tooltip.direction : 'top',
        permanent: tooltip && 'permanent' in tooltip ? tooltip.permanent : false,
        className: tooltip && 'className' in tooltip ? tooltip.className : undefined,
    };
    if (tooltip && 'html' in tooltip && tooltip.html) {
        return { content: text, options };
    }
    const element = document.createElement('div');
    element.className = 'pyams-gis-tooltip';
    if (typeof marker.img === 'string') {
        const image = document.createElement('img');
        image.src = marker.img;
        image.alt = '';
        image.className = 'pyams-gis-tooltip__image';
        element.appendChild(image);
    }
    const label = document.createElement('span');
    label.textContent = text;
    element.appendChild(label);
    return { content: element, options };
}

/** Builds a single marker; returns `null` when its position is not valid. */
export function createMarker(marker: MarkerConfig, layerConfig: MarkersLayerConfig): L.Marker | null {
    const position = getMarkerPosition(marker);
    if (!position) {
        return null;
    }
    const tooltip = createTooltipContent(marker);
    const action = getMarkerAction(marker);
    const icon = createIcon(marker.icon ?? layerConfig.icon);
    const title = marker.title ?? (typeof marker.tooltip === 'string' ? marker.tooltip : marker.label);
    const leafletMarker = L.marker(position, {
        ...(icon ? { icon } : {}),
        title: title ?? '',
        alt: title ?? '',
        keyboard: true,
        interactive: true,
        bubblingMouseEvents: false,
    });
    if (tooltip) {
        const className = [tooltip.options.className, layerConfig.tooltipClass].filter(Boolean).join(' ');
        leafletMarker.bindTooltip(tooltip.content, { ...tooltip.options, className: className || undefined });
    }
    if (marker.popup) {
        leafletMarker.bindPopup(marker.popup);
    }
    if (action) {
        leafletMarker.on('click', () => {
            void NavigationHandler.execute(action, {
                source: MARKER_ACTION_SOURCE,
                values: marker,
                element: leafletMarker.getElement() ?? null,
            });
        });
        leafletMarker.on('add', () => {
            leafletMarker.getElement()?.classList.add('pyams-gis-marker--action');
        });
    }
    return leafletMarker;
}

/** Builds the icon of a cluster with a custom CSS class (the legacy `clusterClass`). */
function createClusterIconFactory(clusterClass: string): (cluster: L.MarkerCluster) => L.DivIcon {
    return (cluster) => {
        const count = cluster.getChildCount();
        const size = count < 10 ? 'small' : count < 100 ? 'medium' : 'large';
        const element = document.createElement('div');
        const label = document.createElement('span');
        label.textContent = String(count);
        element.appendChild(label);
        return L.divIcon({
            html: element.outerHTML,
            className: `marker-cluster marker-cluster-${size} ${clusterClass}`,
            iconSize: L.point(40, 40),
        });
    };
}

/** Loads the markers of a layer (inline, or from its URL). */
async function loadMarkers(config: MarkersLayerConfig): Promise<MarkerConfig[]> {
    if (!config.url) {
        return config.markers ?? [];
    }
    const data = await fetchJson(config.url);
    if (Array.isArray(data)) {
        return data as MarkerConfig[];
    }
    const markers = (data as { markers?: unknown } | null)?.markers;
    return Array.isArray(markers) ? (markers as MarkerConfig[]) : [];
}

/** Factory of the `markers` layer type. */
export async function createMarkersLayer(
    config: MarkersLayerConfig,
    context: LayerFactoryContext,
): Promise<L.FeatureGroup> {
    const markers = (await loadMarkers(config))
        .map((marker) => createMarker(marker, config))
        .filter((marker): marker is L.Marker => marker !== null);
    const common = context.commonOptions(config);
    let group: L.FeatureGroup;
    if (config.cluster === false) {
        group = L.featureGroup(markers, common);
    } else {
        await loadMarkerCluster();
        group = L.markerClusterGroup({
            showCoverageOnHover: false,
            ...(config.clusterClass ? { iconCreateFunction: createClusterIconFactory(config.clusterClass) } : {}),
            ...common,
            ...config.clusterOptions,
        });
        (group as L.MarkerClusterGroup).addLayers(markers);
    }
    if (config.opacity != null) {
        markers.forEach((marker) => marker.setOpacity(config.opacity as number));
    }
    return group;
}
