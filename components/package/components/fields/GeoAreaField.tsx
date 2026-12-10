/**
 * `form.geo-area` field: input of a rectangular geographic area, given by the coordinates of two
 * opposite corners (`x1`, `y1`: west/south; `x2`, `y2`: east/north), in a coordinates system
 * selected by the user.
 *
 * It works like the `form.geo-point` field:
 * - the coordinates systems are provided by the server and displayed in a `form.react-select`
 *   selector; when the projection is changed, the current coordinates are transformed by the server;
 * - a button clears the coordinates (the projection is kept), another one opens a map in a modal
 *   to draw the area; dynamic components (e.g. a search form) may be displayed over this map
 *   (`mapOverlay`), and the `gis:geo-point:locate` event moves it and can select an area;
 * - the field submits `{name}.widgets.x1`, `.y1`, `.x2`, `.y2`, `{name}.widgets.projection`
 *   and the PyAMS object widget empty-marker (`getSubmittedValues`);
 * - `required` applies to the whole field: the four coordinates and the projection must all be
 *   set (`isEmptyValue`), and a partial area is always rejected (`validateValue`).
 *
 * This module is exposed through Module Federation (`./GeoAreaField`): the host only evaluates
 * this module (never `package/index.ts`), so it registers the extension translations by itself.
 */
import React, { useCallback, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { WGS84_SRID, formatCoordinate } from '../../fields/geoCommon';
import {
    AREA_COORDINATES,
    getAreaCoordinates,
    getGeoAreaSubmittedValues,
    isGeoAreaEmpty,
    normalizeAreaCorners,
    normalizeGeoAreaValue,
    transformArea,
    validateGeoAreaValue,
} from '../../fields/geoArea';
import type { AreaCoordinates } from '../../fields/geoArea';
import { registerTranslations } from '../../i18n';
import { GeoCoordinateRow, GeoFieldset, GeoProjectionRow, useGeoRequest } from './geoFieldParts';
import { GeoAreaMapModal } from './GeoAreaMapModal';
import type { MapArea } from './GeoAreaMapModal';
import type { GeoAreaFieldProps, GeoAreaValue } from '../../types/geoArea';

void registerTranslations();

interface MapState {
    area: MapArea | null;
}

function formatArea(area: AreaCoordinates): Pick<GeoAreaValue, 'x1' | 'y1' | 'x2' | 'y2'> {
    const ordered = normalizeAreaCorners(area);
    return {
        x1: formatCoordinate(ordered.x1),
        y1: formatCoordinate(ordered.y1),
        x2: formatCoordinate(ordered.x2),
        y2: formatCoordinate(ordered.y2),
    };
}

const GeoAreaFieldComponent: React.FC<GeoAreaFieldProps> = ({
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
    mapTitle,
    mapOverlay,
    projectionSelectProps,
}) => {
    const { t } = useTranslation();
    const current = normalizeGeoAreaValue(value, defaultProjection);
    const currentRef = useRef(current);
    currentRef.current = current;
    const { pending, alert, setAlert, runRequest, reset } = useGeoRequest();
    const [mapState, setMapState] = useState<MapState | null>(null);

    const fieldId = `field-${name}`;
    const hasError = Boolean(error && error.length > 0);
    const coordinatesLocked = disabled || readOnly || coordinatesReadOnly || pending;

    const emit = useCallback((next: Partial<GeoAreaValue>) => {
        onChange({ ...currentRef.current, ...next });
    }, [onChange]);

    const changeProjection = useCallback(async (selected: unknown) => {
        const projection = selected == null ? '' : String(selected);
        const previous = currentRef.current;
        if (projection === previous.projection) {
            return;
        }
        const coordinates = getAreaCoordinates(previous);
        if (!coordinates || !previous.projection || !projection) {
            setAlert(null);
            emit({ projection });
            return;
        }
        const result = await runRequest(
            () => transformArea(coordinates, previous.projection, projection, transformUrl),
            'geoPoint.transformError',
        );
        if (result) {
            emit({ ...formatArea(result), projection });
        }
    }, [emit, runRequest, setAlert, transformUrl]);

    const clear = (): void => {
        reset();
        emit({ x1: '', y1: '', x2: '', y2: '' });
    };

    const openMap = async (): Promise<void> => {
        const area = currentRef.current;
        const coordinates = getAreaCoordinates(area);
        if (!coordinates) {
            setAlert(null);
            setMapState({ area: null });
            return;
        }
        const result = await runRequest(
            () => transformArea(coordinates, area.projection || WGS84_SRID, WGS84_SRID, transformUrl),
            'geoPoint.transformError',
        );
        if (result) {
            const ordered = normalizeAreaCorners(result);
            setMapState({ area: { west: ordered.x1, south: ordered.y1, east: ordered.x2, north: ordered.y2 } });
        }
    };

    const acceptArea = async (area: MapArea): Promise<void> => {
        setMapState(null);
        const projection = currentRef.current.projection || WGS84_SRID;
        const result = await runRequest(
            () => transformArea({ x1: area.west, y1: area.south, x2: area.east, y2: area.north }, WGS84_SRID, projection, transformUrl),
            'geoPoint.transformError',
        );
        if (result) {
            emit({ ...formatArea(result), projection });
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
            className="pyams-gis-geoarea"
            legend={legend}
            description={description}
            disabled={disabled}
            pending={pending}
            extra={mapState && (
                <GeoAreaMapModal
                    title={mapTitle || legend}
                    map={map}
                    mapConfigUrl={mapConfigUrl}
                    area={mapState.area}
                    fieldName={name}
                    overlay={mapOverlay}
                    readOnly={readOnly}
                    onAccept={(area) => void acceptArea(area)}
                    onCancel={() => setMapState(null)}
                />
            )}
        >
            {AREA_COORDINATES.map((key) => (
                <GeoCoordinateRow
                    key={key}
                    {...coordinateProps}
                    id={key === 'x1' ? fieldId : `${fieldId}-${key}`}
                    inputName={`${name}.widgets.${key}`}
                    label={labels?.[key] || t(`geoArea.${key}`)}
                    value={current[key]}
                    extra={key === 'x1' ? aria : undefined}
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
                actionsLabel={t('geoArea.actions')}
                canClear={AREA_COORDINATES.some((key) => current[key] !== '')}
                selectProps={projectionSelectProps}
                onChange={(selected) => void changeProjection(selected)}
                onOpenMap={() => void openMap()}
                onClear={clear}
            />
        </GeoFieldset>
    );
};

/** The field component, with its submission serializer and validation hooks (see the MyAMS form contract). */
export const GeoAreaField = GeoAreaFieldComponent as React.FC<GeoAreaFieldProps> & {
    getSubmittedValues: typeof getGeoAreaSubmittedValues;
    isEmptyValue: typeof isGeoAreaEmpty;
    validateValue: typeof validateGeoAreaValue;
};
GeoAreaField.getSubmittedValues = getGeoAreaSubmittedValues;
GeoAreaField.isEmptyValue = isGeoAreaEmpty;
GeoAreaField.validateValue = validateGeoAreaValue;

export default GeoAreaField;
