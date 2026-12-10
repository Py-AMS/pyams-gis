/**
 * Modal dialog used by the `form.geo-area` field to select a rectangular area on a map: a first
 * click on the map sets a corner, a second click the opposite one (a new click starts a new area);
 * the corners can then be dragged. The displayed map extent can also be used as area.
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Icon } from '@myams/core/all';
import L from 'leaflet';

import { formatCoordinate } from '../../fields/geoCommon';
import { setupLeaflet } from '../../leaflet/setup';
import { GeoMapModal } from './GeoMapModal';
import type { GeoLocateTarget } from './GeoMapModal';
import type { GeoLocateEvent, GeoMapOverlay } from '../../types/geoCommon';
import type { MapViewProps } from '../../types/map';

/** Style of the selected area. */
export const AREA_SELECTION_STYLE: L.PathOptions = {
    color: '#0d6efd',
    weight: 2,
    opacity: 0.9,
    fillColor: '#0d6efd',
    fillOpacity: 0.1,
};

/** A WGS84 rectangular area. */
export interface MapArea {
    west: number;
    south: number;
    east: number;
    north: number;
}

export interface GeoAreaMapModalProps {
    /** Modal title. */
    title?: string;
    /** Map configuration. */
    map?: MapViewProps;
    /** URL of the map configuration, loaded when `map` is not set. */
    mapConfigUrl?: string;
    /** Initial area (WGS84), displayed and fitted in the map. */
    area: MapArea | null;
    /** Display only: the area cannot be changed. */
    readOnly?: boolean;
    /** Name of the field, matched against the `target` of the locate events. */
    fieldName?: string;
    /** Dynamic components displayed over the map (e.g. a search form). */
    overlay?: GeoMapOverlay;
    onAccept: (area: MapArea) => void;
    onCancel: () => void;
}

/** Area of two opposite corners, given in any order. */
export function areaFromCorners(first: L.LatLngLiteral, second: L.LatLngLiteral): MapArea {
    return {
        west: Math.min(first.lng, second.lng),
        south: Math.min(first.lat, second.lat),
        east: Math.max(first.lng, second.lng),
        north: Math.max(first.lat, second.lat),
    };
}

function areaFromBounds(bounds: L.LatLngBounds): MapArea {
    return areaFromCorners(bounds.getSouthWest(), bounds.getNorthEast());
}

function toLeafletBounds(area: MapArea): L.LatLngBounds {
    return L.latLngBounds([area.south, area.west], [area.north, area.east]);
}

interface SelectionLayers {
    rectangle: L.Rectangle | null;
    northWest: L.Marker | null;
    southEast: L.Marker | null;
    firstCorner: L.Marker | null;
}

export const GeoAreaMapModal: React.FC<GeoAreaMapModalProps> = ({
    title,
    map,
    mapConfigUrl,
    area,
    readOnly = false,
    fieldName,
    overlay,
    onAccept,
    onCancel,
}) => {
    const { t } = useTranslation();
    const [selected, setSelected] = useState<MapArea | null>(area);
    // First corner of an area being drawn
    const [firstCorner, setFirstCorner] = useState<L.LatLng | null>(null);
    const firstCornerRef = useRef(firstCorner);
    firstCornerRef.current = firstCorner;
    const [leafletMap, setLeafletMap] = useState<L.Map | null>(null);
    const layersRef = useRef<SelectionLayers>({ rectangle: null, northWest: null, southEast: null, firstCorner: null });

    const selectArea = useCallback((next: MapArea) => {
        setFirstCorner(null);
        setSelected(next);
    }, []);

    const handleMapReady = useCallback((created: L.Map | null) => {
        layersRef.current = { rectangle: null, northWest: null, southEast: null, firstCorner: null };
        setLeafletMap(created);
        if (created && !readOnly) {
            created.on('click', (event: L.LeafletMouseEvent) => {
                const first = firstCornerRef.current;
                if (first) {
                    selectArea(areaFromCorners(first, event.latlng));
                } else {
                    setFirstCorner(event.latlng);
                }
            });
        }
    }, [readOnly, selectArea]);

    // Synchronizes the map layers with the selection
    useEffect(() => {
        if (!leafletMap) {
            return;
        }
        setupLeaflet();
        const layers = layersRef.current;
        const createCorner = (latlng: L.LatLngExpression, label: string, draggable: boolean): L.Marker => (
            L.marker(latlng, { draggable, keyboard: false, title: label, alt: label }).addTo(leafletMap)
        );
        if (selected) {
            const bounds = toLeafletBounds(selected);
            if (layers.rectangle) {
                layers.rectangle.setBounds(bounds);
            } else {
                // Not interactive: clicks inside the area still select a new corner
                layers.rectangle = L.rectangle(bounds, { ...AREA_SELECTION_STYLE, interactive: false }).addTo(leafletMap);
            }
            // Top-left (x1, y2) and bottom-right (x2, y1) corners
            const northWest = bounds.getNorthWest();
            const southEast = bounds.getSouthEast();
            if (layers.northWest && layers.southEast) {
                layers.northWest.setLatLng(northWest);
                layers.southEast.setLatLng(southEast);
            } else {
                const nw = createCorner(northWest, t('geoArea.northWest'), !readOnly);
                const se = createCorner(southEast, t('geoArea.southEast'), !readOnly);
                const onDrag = (): void => {
                    layers.rectangle?.setBounds(L.latLngBounds(nw.getLatLng(), se.getLatLng()));
                };
                const onDragEnd = (): void => {
                    selectArea(areaFromCorners(nw.getLatLng(), se.getLatLng()));
                };
                [nw, se].forEach((marker) => marker.on('drag', onDrag).on('dragend', onDragEnd));
                layers.northWest = nw;
                layers.southEast = se;
            }
        } else {
            layers.rectangle?.remove();
            layers.northWest?.remove();
            layers.southEast?.remove();
            layers.rectangle = null;
            layers.northWest = null;
            layers.southEast = null;
        }
        if (firstCorner) {
            if (layers.firstCorner) {
                layers.firstCorner.setLatLng(firstCorner);
            } else {
                layers.firstCorner = createCorner(firstCorner, t('geoArea.firstCorner'), false);
            }
        } else {
            layers.firstCorner?.remove();
            layers.firstCorner = null;
        }
    }, [leafletMap, selected, firstCorner, readOnly, selectArea, t]);

    const handleLocate = useCallback((event: GeoLocateEvent, { bounds }: GeoLocateTarget) => {
        if (bounds && event.select !== false && !readOnly) {
            selectArea(areaFromBounds(bounds));
        }
    }, [readOnly, selectArea]);

    const handleLocateResult = useCallback((event: GeoLocateEvent, bounds: L.LatLngBounds) => {
        if (!event.bounds && event.select !== false && !readOnly) {
            selectArea(areaFromBounds(bounds));
        }
    }, [readOnly, selectArea]);

    const useMapExtent = useCallback(() => {
        if (leafletMap) {
            selectArea(areaFromBounds(leafletMap.getBounds()));
        }
    }, [leafletMap, selectArea]);

    const view = useMemo(() => (area
        ? { bounds: [[area.south, area.west], [area.north, area.east]] as [[number, number], [number, number]] }
        : null), [area]);

    let status: React.ReactNode = null;
    if (firstCorner) {
        status = t('geoArea.secondCornerHint');
    } else if (selected) {
        status = t('geoArea.selection', {
            west: formatCoordinate(selected.west),
            south: formatCoordinate(selected.south),
            east: formatCoordinate(selected.east),
            north: formatCoordinate(selected.north),
        });
    } else if (!readOnly) {
        status = t('geoArea.mapHint');
    }

    return (
        <GeoMapModal
            title={title || t('geoArea.mapTitle')}
            mapLabel={t('geoArea.mapLabel')}
            className="pyams-gis-geoarea-modal"
            map={map}
            mapConfigUrl={mapConfigUrl}
            view={view}
            fieldName={fieldName}
            overlay={overlay}
            readOnly={readOnly}
            onMapReady={handleMapReady}
            onLocate={handleLocate}
            onLocateResult={handleLocateResult}
            status={status}
            actions={(
                <button type="button" className="btn btn-outline-secondary" onClick={useMapExtent} disabled={!leafletMap}>
                    <Icon name="fa6/FaVectorSquare" className="me-1" />
                    {t('geoArea.useExtent')}
                </button>
            )}
            canAccept={Boolean(selected) && !firstCorner}
            onAccept={() => {
                if (selected) {
                    onAccept(selected);
                }
            }}
            onCancel={onCancel}
        />
    );
};
