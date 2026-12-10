/**
 * `form.geo-point` field: input of a geographic position (longitude, latitude) in a coordinates
 * system selected by the user.
 *
 * - the coordinates systems are provided by the server and displayed in a `form.react-select`
 *   selector (a native select is used when the ReactSelect extension is not available);
 * - when the projection is changed, the current coordinates are transformed by the server;
 * - a button clears the coordinates (the projection is kept), another one opens a map in a modal
 *   to select the position; dynamic components (e.g. a search form) may be displayed over this map
 *   (`mapOverlay`), and the `gis:geo-point:locate` event moves it (e.g. on a search response);
 * - the field submits `{name}.widgets.longitude`, `{name}.widgets.latitude`,
 *   `{name}.widgets.projection` and the PyAMS object widget empty-marker (`getSubmittedValues`);
 * - `required` applies to the whole field: latitude, longitude and projection must all be set
 *   (`isEmptyValue`), and a partial point is always rejected (`validateValue`).
 *
 * This module is exposed through Module Federation (`./GeoPointField`): the host only evaluates
 * this module (never `package/index.ts`), so it registers the extension translations by itself.
 */
import React, { useCallback, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { WGS84_SRID, formatCoordinate } from '../../fields/geoCommon';
import {
    getCoordinates,
    getGeoPointSubmittedValues,
    isGeoPointEmpty,
    normalizeGeoPointValue,
    transformPoint,
    validateGeoPointValue,
} from '../../fields/geoPoint';
import { registerTranslations } from '../../i18n';
import { GeoCoordinateRow, GeoFieldset, GeoProjectionRow, useGeoRequest } from './geoFieldParts';
import { GeoPointMapModal } from './GeoPointMapModal';
import type { MapPosition } from './GeoPointMapModal';
import type { GeoPointFieldProps, GeoPointValue } from '../../types/geoPoint';

void registerTranslations();

interface MapState {
    position: MapPosition | null;
}

const GeoPointFieldComponent: React.FC<GeoPointFieldProps> = ({
    name,
    value,
    onChange,
    disabled = false,
    readOnly = false,
    required = false,
    error,
    aria,
    legend,
    description,
    labels,
    labelCols = 'col-md-3',
    coordinateCols = 'col-md-4',
    fieldCols = 'col-md-9',
    inputClassName,
    projections = [],
    defaultProjection,
    coordinatesReadOnly = false,
    transformUrl,
    map,
    mapConfigUrl,
    markerZoom,
    mapTitle,
    mapOverlay,
    projectionSelectProps,
}) => {
    const { t } = useTranslation();
    const current = normalizeGeoPointValue(value, defaultProjection);
    const currentRef = useRef(current);
    currentRef.current = current;
    const { pending, alert, setAlert, runRequest, reset } = useGeoRequest();
    const [mapState, setMapState] = useState<MapState | null>(null);

    const fieldId = `field-${name}`;
    const hasError = Boolean(error && error.length > 0);
    const coordinatesLocked = disabled || readOnly || coordinatesReadOnly || pending;

    const emit = useCallback((next: Partial<GeoPointValue>) => {
        onChange({ ...currentRef.current, ...next });
    }, [onChange]);

    const changeProjection = useCallback(async (selected: unknown) => {
        const projection = selected == null ? '' : String(selected);
        const previous = currentRef.current;
        if (projection === previous.projection) {
            return;
        }
        const coordinates = getCoordinates(previous);
        if (!coordinates || !previous.projection || !projection) {
            setAlert(null);
            emit({ projection });
            return;
        }
        const result = await runRequest(
            () => transformPoint(coordinates, previous.projection, projection, transformUrl),
            'geoPoint.transformError',
        );
        if (result) {
            emit({
                longitude: formatCoordinate(result.longitude),
                latitude: formatCoordinate(result.latitude),
                projection,
            });
        }
    }, [emit, runRequest, setAlert, transformUrl]);

    const clear = (): void => {
        reset();
        emit({ longitude: '', latitude: '' });
    };

    const openMap = async (): Promise<void> => {
        const point = currentRef.current;
        const coordinates = getCoordinates(point);
        if (!coordinates) {
            setAlert(null);
            setMapState({ position: null });
            return;
        }
        const result = await runRequest(
            () => transformPoint(coordinates, point.projection || WGS84_SRID, WGS84_SRID, transformUrl),
            'geoPoint.transformError',
        );
        if (result) {
            setMapState({ position: { lat: result.latitude, lng: result.longitude } });
        }
    };

    const acceptPosition = async (position: MapPosition): Promise<void> => {
        setMapState(null);
        const projection = currentRef.current.projection || WGS84_SRID;
        const result = await runRequest(
            () => transformPoint({ longitude: position.lng, latitude: position.lat }, WGS84_SRID, projection, transformUrl),
            'geoPoint.transformError',
        );
        if (result) {
            emit({
                longitude: formatCoordinate(result.longitude),
                latitude: formatCoordinate(result.latitude),
                projection,
            });
        }
    };

    const coordinateProps = {
        labelCols,
        coordinateCols,
        inputClassName: ['form-control', hasError ? 'is-invalid' : '', inputClassName ?? ''].filter(Boolean).join(' '),
        disabled,
        locked: coordinatesLocked,
        required,
        hasError,
        describedBy: hasError ? `${fieldId}-error` : undefined,
    };

    return (
        <GeoFieldset
            className="pyams-gis-geopoint"
            legend={legend}
            description={description}
            disabled={disabled}
            pending={pending}
            extra={mapState && (
                <GeoPointMapModal
                    title={mapTitle || legend}
                    map={map}
                    mapConfigUrl={mapConfigUrl}
                    position={mapState.position}
                    zoom={markerZoom}
                    fieldName={name}
                    overlay={mapOverlay}
                    readOnly={readOnly}
                    onAccept={(position) => void acceptPosition(position)}
                    onCancel={() => setMapState(null)}
                />
            )}
        >
            {(['latitude', 'longitude'] as const).map((key) => (
                <GeoCoordinateRow
                    key={key}
                    {...coordinateProps}
                    id={key === 'latitude' ? fieldId : `${fieldId}-${key}`}
                    inputName={`${name}.widgets.${key}`}
                    label={labels?.[key] || t(`geoPoint.${key}`)}
                    value={current[key]}
                    extra={key === 'latitude' ? aria : undefined}
                    onChange={(text) => {
                        setAlert(null);
                        emit({ [key]: text });
                    }}
                />
            ))}
            <GeoProjectionRow
                id={`${name}.widgets.projection`}
                label={labels?.projection || t('geoPoint.projection')}
                labelCols={labelCols}
                fieldCols={fieldCols}
                value={current.projection}
                projections={projections}
                disabled={disabled}
                readOnly={readOnly}
                required={required}
                pending={pending}
                alert={alert}
                actionsLabel={t('geoPoint.actions')}
                canClear={current.longitude !== '' || current.latitude !== ''}
                selectProps={projectionSelectProps}
                onChange={(selected) => void changeProjection(selected)}
                onOpenMap={() => void openMap()}
                onClear={clear}
            />
        </GeoFieldset>
    );
};
/** The field component, with its submission serializer and validation hooks (see the MyAMS form contract). */
export const GeoPointField = GeoPointFieldComponent as React.FC<GeoPointFieldProps> & {
    getSubmittedValues: typeof getGeoPointSubmittedValues;
    isEmptyValue: typeof isGeoPointEmpty;
    validateValue: typeof validateGeoPointValue;
};
GeoPointField.getSubmittedValues = getGeoPointSubmittedValues;
GeoPointField.isEmptyValue = isGeoPointEmpty;
GeoPointField.validateValue = validateGeoPointValue;

export default GeoPointField;
