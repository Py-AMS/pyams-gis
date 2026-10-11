/**
 * Modal dialog used by the `form.geo-point` field to select a position on a map: a click on the
 * map (or the "use map center" button) places a draggable marker.
 */
import React, { useCallback, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Icon } from '@myams/core/all';
import L from 'leaflet';

import { formatCoordinate } from '../../fields/geoCommon';
import { setupLeaflet } from '../../leaflet/setup';
import { GeoMapModal } from './GeoMapModal';
import type { GeoLocateTarget } from './GeoMapModal';
import type { GeoLocateEvent, GeoMapOverlay } from '../../types/geoCommon';
import type { MapViewProps } from '../../types/map';

export { DEFAULT_POSITION_ZOOM, getNextModalZIndex } from './GeoMapModal';

/** A WGS84 position. */
export interface MapPosition {
    lat: number;
    lng: number;
}

export interface GeoPointMapModalProps {
    /** Modal title. */
    title?: string;
    /** Map configuration. */
    map?: MapViewProps;
    /** URL of the map configuration, loaded when `map` is not set. */
    mapConfigUrl?: string;
    /** Initial position (WGS84), displayed with a marker. */
    position: MapPosition | null;
    /** Zoom level used to display the initial position. */
    zoom?: number;
    /** Display only: the position cannot be changed. */
    readOnly?: boolean;
    /** Name of the field, matched against the `target` of the locate events. */
    fieldName?: string;
    /** Dynamic components displayed over the map (e.g. a search form). */
    overlay?: GeoMapOverlay;
    onAccept: (position: MapPosition) => void;
    onCancel: () => void;
}

export const GeoPointMapModal: React.FC<GeoPointMapModalProps> = ({
    title,
    map,
    mapConfigUrl,
    position,
    zoom,
    readOnly = false,
    fieldName,
    overlay,
    onAccept,
    onCancel,
}) => {
    const { t } = useTranslation();
    const [selected, setSelected] = useState<MapPosition | null>(position);
    const selectedRef = useRef(selected);
    selectedRef.current = selected;
    const leafletMapRef = useRef<L.Map | null>(null);
    const [mapReady, setMapReady] = useState(false);
    const markerRef = useRef<L.Marker | null>(null);

    const placeMarker = useCallback((latlng: MapPosition) => {
        const leafletMap = leafletMapRef.current;
        setSelected({ lat: latlng.lat, lng: latlng.lng });
        if (!leafletMap) {
            return;
        }
        if (markerRef.current) {
            markerRef.current.setLatLng(latlng);
            return;
        }
        setupLeaflet();
        const marker = L.marker(latlng, {
            draggable: !readOnly,
            keyboard: false,
            title: t('geoPoint.marker'),
            alt: t('geoPoint.marker'),
        });
        marker.on('dragend', () => {
            const { lat, lng } = marker.getLatLng();
            setSelected({ lat, lng });
        });
        marker.addTo(leafletMap);
        markerRef.current = marker;
    }, [readOnly, t]);

    const handleMapReady = useCallback((leafletMap: L.Map | null) => {
        leafletMapRef.current = leafletMap;
        markerRef.current = null;
        setMapReady(Boolean(leafletMap));
        if (!leafletMap) {
            return;
        }
        if (selectedRef.current) {
            placeMarker(selectedRef.current);
        }
        if (!readOnly) {
            leafletMap.on('click', (event: L.LeafletMouseEvent) => placeMarker(event.latlng));
        }
    }, [placeMarker, readOnly]);

    const handleLocate = useCallback((event: GeoLocateEvent, { position: located }: GeoLocateTarget) => {
        if (located && event.select !== false && !readOnly) {
            placeMarker(located);
        }
    }, [placeMarker, readOnly]);

    const selectMapCenter = useCallback(() => {
        const leafletMap = leafletMapRef.current;
        if (leafletMap) {
            placeMarker(leafletMap.getCenter());
        }
    }, [placeMarker]);

    const view = useMemo(() => (position
        ? { center: { lat: position.lat, lng: position.lng }, zoom }
        : null), [position, zoom]);

    return (
        <GeoMapModal
            title={title || t('geoPoint.mapTitle')}
            map={map}
            mapConfigUrl={mapConfigUrl}
            view={view}
            fieldName={fieldName}
            overlay={overlay}
            readOnly={readOnly}
            locateZoom={zoom}
            onMapReady={handleMapReady}
            onLocate={handleLocate}
            status={selected
                ? t('geoPoint.selection', { latitude: formatCoordinate(selected.lat), longitude: formatCoordinate(selected.lng) })
                : !readOnly && t('geoPoint.mapHint')}
            actions={(
                <button type="button" className="btn btn-outline-secondary" onClick={selectMapCenter} disabled={!mapReady}>
                    <Icon name="fa6/FaCrosshairs" className="me-1" />
                    {t('geoPoint.useCenter')}
                </button>
            )}
            canAccept={Boolean(selected)}
            onAccept={() => {
                if (selected) {
                    onAccept(selected);
                }
            }}
            onCancel={onCancel}
        />
    );
};
