/**
 * Modal dialog displaying a map, shared by the selection modals of the geographic form fields
 * (`form.geo-point`, `form.geo-area`).
 *
 * The MyAMS `ModalContainer` only renders server-driven JSON content, so this dialog is rendered
 * by the field itself, in a portal, above the modals already opened (the field is often displayed
 * in a modal form). Its Escape key handling is isolated from the `ModalContainer` one, so that
 * closing the map never closes the form modal behind it.
 *
 * It also handles the features which don't depend on the selected value: loading of the map
 * configuration, dynamic overlay components and `gis:geo-point:locate` events (map view and
 * GeoJSON result). The selection itself is handled by the field-specific modal.
 */
import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { ApiClient, DynamicRenderer, EventBus } from '@myams/core/all';
import L from 'leaflet';

import { GEO_POINT_LOCATE_EVENT } from '../../fields/geoCommon';
import { toBounds, toLatLng } from '../../leaflet/geometry';
import { fetchJson } from '../../leaflet/http';
import { injectStyles } from '../../leaflet/setup';
import { MapView } from '../map/MapView';
import type { GeoMapOverlay, GeoLocateEvent, GeoOverlayContext } from '../../types/geoCommon';
import type { MapViewProps } from '../../types/map';

/** z-index of the first MyAMS modal, and step between stacked modals (see core `ModalContainer`). */
const BASE_MODAL_Z = 1060;
const MODAL_Z_STEP = 20;
const BACKDROP_OFFSET = 10;

/** Zoom level used to display a position, when neither the view nor the map set one. */
export const DEFAULT_POSITION_ZOOM = 13;

/** Default style of the result displayed by a locate event. */
export const DEFAULT_RESULT_STYLE: L.PathOptions = {
    color: '#d63384',
    weight: 3,
    opacity: 0.9,
    fillColor: '#d63384',
    fillOpacity: 0.15,
};

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), '
    + 'textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/** Returns the z-index to give to a new modal, above every modal already displayed. */
export function getNextModalZIndex(): number {
    let top = BASE_MODAL_Z - MODAL_Z_STEP;
    document.querySelectorAll<HTMLElement>('.modal').forEach((element) => {
        const zIndex = Number.parseInt(window.getComputedStyle(element).zIndex, 10);
        if (Number.isFinite(zIndex)) {
            top = Math.max(top, zIndex);
        }
    });
    return top + MODAL_Z_STEP;
}

/** Position and extent of a locate event, converted to Leaflet objects. */
export interface GeoLocateTarget {
    position: L.LatLng | null;
    bounds: L.LatLngBounds | null;
}

export interface GeoMapModalProps {
    /** Modal title. */
    title: string;
    /** Accessible label of the map (default: the point selection one). */
    mapLabel?: string;
    /** Extra CSS class of the modal. */
    className?: string;
    /** Map configuration. */
    map?: MapViewProps;
    /** URL of the map configuration, loaded when `map` is not set. */
    mapConfigUrl?: string;
    /** Initial view of the map, replacing the configured one (e.g. the current value). */
    view?: Pick<MapViewProps, 'center' | 'zoom' | 'bounds'> | null;
    /** Name of the field, matched against the `target` of the locate events. */
    fieldName?: string;
    /** Dynamic components displayed over the map (e.g. a search form). */
    overlay?: GeoMapOverlay;
    /** Display only: nothing can be selected. */
    readOnly?: boolean;
    /** Zoom level of a located position, when the event sets none (default: the current zoom). */
    locateZoom?: number;
    /** Called when the Leaflet map is created (and with `null` when it is removed). */
    onMapReady?: (map: L.Map | null) => void;
    /** Called on a locate event, after the map view is changed. */
    onLocate?: (event: GeoLocateEvent, target: GeoLocateTarget, map: L.Map) => void;
    /** Called when the GeoJSON result of a locate event is displayed, with its extent. */
    onLocateResult?: (event: GeoLocateEvent, bounds: L.LatLngBounds, map: L.Map) => void;
    /** Status displayed at the start of the footer (announced with `aria-live`). */
    status?: React.ReactNode;
    /** Extra buttons of the footer, displayed before the Accept button (hidden in read-only mode). */
    actions?: React.ReactNode;
    /** Enables the Accept button. */
    canAccept: boolean;
    onAccept: () => void;
    onCancel: () => void;
}

export const GeoMapModal: React.FC<GeoMapModalProps> = ({
    title,
    mapLabel,
    className,
    map: mapProp,
    mapConfigUrl,
    view,
    fieldName,
    overlay,
    readOnly = false,
    locateZoom,
    onMapReady,
    onLocate,
    onLocateResult,
    status,
    actions,
    canAccept,
    onAccept,
    onCancel,
}) => {
    const { t } = useTranslation();
    const ariaLabel = mapLabel || t('geoPoint.mapLabel');
    const titleId = useId();
    const dialogRef = useRef<HTMLDivElement>(null);
    const [zIndex] = useState(getNextModalZIndex);
    const [loadedConfig, setLoadedConfig] = useState<MapViewProps | null>(null);
    const [loadError, setLoadError] = useState(false);
    const leafletMapRef = useRef<L.Map | null>(null);
    const [leafletMap, setLeafletMap] = useState<L.Map | null>(null);
    const [overlayContainer, setOverlayContainer] = useState<HTMLElement | null>(null);
    // Locate event received before the map is ready
    const pendingLocateRef = useRef<GeoLocateEvent | null>(null);
    // Result (GeoJSON) of the last locate event, and counter ignoring outdated result requests
    const resultLayerRef = useRef<L.GeoJSON | null>(null);
    const resultRequestRef = useRef(0);
    const callbacksRef = useRef({ onCancel, onMapReady, onLocate, onLocateResult, locateZoom });
    callbacksRef.current = { onCancel, onMapReady, onLocate, onLocateResult, locateZoom };

    const mapConfig = mapProp ?? loadedConfig;
    const needsLoading = !mapProp && Boolean(mapConfigUrl);

    useEffect(() => {
        if (!needsLoading || !mapConfigUrl) {
            return undefined;
        }
        let cancelled = false;
        ApiClient.get<MapViewProps>(mapConfigUrl)
            .then((response) => {
                if (!cancelled) {
                    setLoadedConfig(response.data ?? {});
                }
            })
            .catch((error: unknown) => {
                console.error('[pyams_gis] Map configuration cannot be loaded', error);
                if (!cancelled) {
                    setLoadError(true);
                }
            });
        return () => {
            cancelled = true;
        };
    }, [needsLoading, mapConfigUrl]);

    // Escape closes this dialog only; Tab cycles through its focusable elements
    useEffect(() => {
        injectStyles();
        const previousFocus = document.activeElement as HTMLElement | null;
        const bodyHadModalClass = document.body.classList.contains('modal-open');
        document.body.classList.add('modal-open');
        dialogRef.current?.focus();
        const onKeyDown = (event: KeyboardEvent): void => {
            if (event.key === 'Escape') {
                event.stopPropagation();
                event.preventDefault();
                callbacksRef.current.onCancel();
            } else if (event.key === 'Tab' && dialogRef.current) {
                const focusable = Array.from(dialogRef.current.querySelectorAll<HTMLElement>(FOCUSABLE));
                if (focusable.length === 0) {
                    return;
                }
                const first = focusable[0];
                const last = focusable[focusable.length - 1];
                const active = document.activeElement;
                if (event.shiftKey && (active === first || active === dialogRef.current)) {
                    event.preventDefault();
                    last.focus();
                } else if (!event.shiftKey && active === last) {
                    event.preventDefault();
                    first.focus();
                }
            }
        };
        // Capture phase on window: runs before the `ModalContainer` listener of `document`
        window.addEventListener('keydown', onKeyDown, true);
        return () => {
            window.removeEventListener('keydown', onKeyDown, true);
            if (!bodyHadModalClass) {
                document.body.classList.remove('modal-open');
            }
            previousFocus?.focus?.();
        };
    }, []);

    const locate = useCallback((event: GeoLocateEvent) => {
        const map = leafletMapRef.current;
        if (!map) {
            pendingLocateRef.current = event;
            return;
        }
        const position = toLatLng(event.position);
        const bounds = toBounds(event.bounds);
        const validBounds = bounds?.isValid() ? bounds : null;
        if (validBounds) {
            map.fitBounds(validBounds);
        } else if (position) {
            map.setView(position, event.zoom ?? callbacksRef.current.locateZoom ?? map.getZoom());
        }
        callbacksRef.current.onLocate?.(event, { position, bounds: validBounds }, map);
        // The result replaces the previous one
        resultRequestRef.current += 1;
        const requestId = resultRequestRef.current;
        resultLayerRef.current?.remove();
        resultLayerRef.current = null;
        const showResult = (data: unknown): void => {
            if (requestId !== resultRequestRef.current || leafletMapRef.current !== map || data == null) {
                return;
            }
            const style = { ...DEFAULT_RESULT_STYLE, ...event.style, interactive: false } as L.PathOptions;
            try {
                // Not interactive: clicks on the result still select a position
                const layer = L.geoJSON(data as GeoJSON.GeoJsonObject, {
                    style: () => style,
                    pointToLayer: (_feature, latlng) => L.circleMarker(latlng, { ...style, radius: 8 }),
                    interactive: false,
                });
                layer.addTo(map);
                resultLayerRef.current = layer;
                const resultBounds = layer.getBounds();
                if (resultBounds.isValid()) {
                    if (!validBounds && !position && event.fit !== false) {
                        map.fitBounds(resultBounds);
                    }
                    callbacksRef.current.onLocateResult?.(event, resultBounds, map);
                }
            } catch (error: unknown) {
                console.error('[pyams_gis] Invalid GeoJSON result', error);
            }
        };
        if (event.geojson != null) {
            showResult(event.geojson);
        } else if (event.geojsonUrl) {
            fetchJson(event.geojsonUrl)
                .then(showResult)
                .catch((error: unknown) => console.error('[pyams_gis] GeoJSON result cannot be loaded', error));
        }
    }, []);

    const handleMapReady = useCallback((map: L.Map | null) => {
        leafletMapRef.current = map;
        resultLayerRef.current = null;
        setLeafletMap(map);
        callbacksRef.current.onMapReady?.(map);
        if (map && pendingLocateRef.current) {
            locate(pendingLocateRef.current);
            pendingLocateRef.current = null;
        }
    }, [locate]);

    // Moves the map on a locate event (e.g. the server response of a search overlay)
    useEffect(() => EventBus.on<GeoLocateEvent | undefined>(GEO_POINT_LOCATE_EVENT, (event) => {
        if (event && (!event.target || event.target === fieldName)) {
            locate(event);
        }
    }), [fieldName, locate]);

    // The overlay is rendered in a Leaflet control, so that it is laid out with the map controls
    const hasOverlay = Boolean(overlay?.components?.length);
    const overlayPosition = overlay?.position ?? 'topright';
    const overlayClassName = overlay?.className;
    useEffect(() => {
        if (!leafletMap || !hasOverlay) {
            return undefined;
        }
        const container = L.DomUtil.create('div', ['leaflet-control', 'pyams-gis-geopoint-modal__overlay', overlayClassName ?? '']
            .filter(Boolean).join(' '));
        L.DomEvent.disableClickPropagation(container);
        L.DomEvent.disableScrollPropagation(container);
        const control = new L.Control({ position: overlayPosition });
        control.onAdd = () => container;
        control.addTo(leafletMap);
        setOverlayContainer(container);
        return () => {
            control.remove();
            setOverlayContainer(null);
        };
    }, [leafletMap, hasOverlay, overlayPosition, overlayClassName]);

    const overlayContext = useMemo((): GeoOverlayContext | null => (
        leafletMap ? { field: fieldName ?? '', locateEvent: GEO_POINT_LOCATE_EVENT, map: leafletMap } : null
    ), [fieldName, leafletMap]);

    const mapProps = useMemo((): MapViewProps | null => {
        if (!mapConfig) {
            return null;
        }
        const props: MapViewProps = { ...mapConfig, height: '100%', ariaLabel };
        if (view) {
            props.center = view.center;
            props.zoom = view.zoom ?? mapConfig.zoom ?? (view.center ? DEFAULT_POSITION_ZOOM : undefined);
            props.bounds = view.bounds;
            props.adjust = 'none';
        }
        return props;
    }, [mapConfig, view, ariaLabel]);

    let body: React.ReactNode;
    if (loadError) {
        body = <div className="alert alert-danger m-3" role="alert">{t('geoPoint.mapConfigError')}</div>;
    } else if (mapProps) {
        body = <MapView {...mapProps} onMapReady={handleMapReady} />;
    } else if (needsLoading) {
        body = (
            <div className="d-flex h-100 align-items-center justify-content-center">
                <div className="spinner-border text-secondary" role="status">
                    <span className="visually-hidden">{t('map.loading')}</span>
                </div>
            </div>
        );
    } else {
        body = <MapView height="100%" ariaLabel={ariaLabel} onMapReady={handleMapReady} />;
    }

    return createPortal(
        <>
            <div className="modal-backdrop fade show" style={{ zIndex: zIndex - BACKDROP_OFFSET }} />
            <div
                className={['modal fade show d-block pyams-gis-geopoint-modal', className ?? ''].filter(Boolean).join(' ')}
                style={{ zIndex }}
                role="dialog"
                aria-modal="true"
                aria-labelledby={titleId}
                tabIndex={-1}
                ref={dialogRef}
            >
                <div className="modal-dialog">
                    <div className="modal-content">
                        <div className="modal-header">
                            <h5 className="modal-title" id={titleId}>{title}</h5>
                            <button type="button" className="btn-close" aria-label={t('geoPoint.close')} onClick={onCancel} />
                        </div>
                        <div className="modal-body p-0">{body}</div>
                        {overlay && overlayContainer && overlayContext && createPortal(
                            <DynamicRenderer config={overlay.components} extraProps={{ geoPoint: overlayContext }} />,
                            overlayContainer,
                        )}
                        <div className="modal-footer mx-0 pb-0 justify-content-between">
                            <div className="small text-body-secondary" aria-live="polite">{status}</div>
                            <div className="d-flex flex-wrap gap-2">
                                {!readOnly && actions}
                                {!readOnly && (
                                    <button type="button" className="btn btn-primary" onClick={onAccept} disabled={!canAccept}>
                                        {t('geoPoint.accept')}
                                    </button>
                                )}
                                <button type="button" className="btn btn-light border" onClick={onCancel}>
                                    {readOnly ? t('geoPoint.close') : t('geoPoint.cancel')}
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </>,
        document.body,
    );
};
