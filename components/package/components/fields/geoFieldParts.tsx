/**
 * Building blocks shared by the geographic form fields (`form.geo-point`, `form.geo-area`): the
 * fieldset frame (same markup as the core `FormFieldset`), the sub-fields rows (same markup as the
 * core `FieldRow`/`FieldLabel`, horizontal variant), the projection selector with the action
 * buttons, and the server requests state.
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ComponentRegistry, ExtensionLoader, Icon, Tooltip } from '@myams/core/all';

import type { ProjectionOption } from '../../types/geoCommon';

/** Registry key of the MyAMS ReactSelect field. */
const REACT_SELECT_KEY = 'form.react-select';

type SelectComponent = React.ComponentType<Record<string, unknown>>;

/** Resolves the `form.react-select` component, loading its extension if needed. */
export function useReactSelect(): SelectComponent | null {
    const [component, setComponent] = useState<SelectComponent | null>(
        () => (ComponentRegistry.get(REACT_SELECT_KEY)?.component as SelectComponent | undefined) ?? null,
    );
    useEffect(() => {
        if (component) {
            return undefined;
        }
        let cancelled = false;
        Promise.resolve(ExtensionLoader.resolve(REACT_SELECT_KEY))
            .then((resolved) => {
                if (!cancelled && resolved) {
                    setComponent(() => resolved as SelectComponent);
                }
            })
            .catch((error: unknown) => {
                console.warn('[pyams_gis] form.react-select is not available', error);
            });
        return () => {
            cancelled = true;
        };
    }, [component]);
    return component;
}

/** State of the server requests (coordinates transformations) of a field. */
export interface GeoRequestState {
    pending: boolean;
    /** Translation key of the displayed alert. */
    alert: string | null;
    setAlert: (alert: string | null) => void;
    /** Runs a server request; its result is ignored when a newer request has been started since. */
    runRequest: <T>(request: () => Promise<T>, errorKey: string) => Promise<T | undefined>;
    /** Cancels the running request and clears the alert. */
    reset: () => void;
}

export function useGeoRequest(): GeoRequestState {
    const requestRef = useRef(0);
    const [pending, setPending] = useState(false);
    const [alert, setAlert] = useState<string | null>(null);

    useEffect(() => () => {
        // Ignores the responses received after unmount
        requestRef.current += 1;
    }, []);

    const runRequest = useCallback(async <T,>(request: () => Promise<T>, errorKey: string): Promise<T | undefined> => {
        requestRef.current += 1;
        const requestId = requestRef.current;
        setPending(true);
        setAlert(null);
        try {
            const result = await request();
            return requestRef.current === requestId ? result : undefined;
        } catch (failure: unknown) {
            console.error('[pyams_gis] Coordinates transformation failed', failure);
            if (requestRef.current === requestId) {
                setAlert(errorKey);
            }
            return undefined;
        } finally {
            if (requestRef.current === requestId) {
                setPending(false);
            }
        }
    }, []);

    const reset = useCallback(() => {
        requestRef.current += 1;
        setPending(false);
        setAlert(null);
    }, []);

    return { pending, alert, setAlert, runRequest, reset };
}

export interface GeoFieldsetProps {
    /** Field-specific CSS class. */
    className: string;
    legend?: string;
    description?: string;
    disabled?: boolean;
    pending?: boolean;
    /** Rows of the field. */
    children: React.ReactNode;
    /** Content rendered after the fieldset content (e.g. the selection modal). */
    extra?: React.ReactNode;
}

/** Same markup as the core `FormFieldset`, so that the field looks like an object sub-form. */
export const GeoFieldset: React.FC<GeoFieldsetProps> = ({
    className, legend, description, disabled = false, pending = false, children, extra,
}) => (
    <fieldset
        className={`myams-fieldset ${className} mb-3 border border-1 px-3 rounded-2${disabled ? ' opacity-50' : ''}`}
        aria-busy={pending || undefined}
    >
        {legend && (
            <legend className="myams-fieldset-legend d-inline-flex align-items-center gap-2 fs-6 fw-semibold mb-0">
                <span>{legend}</span>
                {description && (
                    <Tooltip title={description} placement="top">
                        <span className="text-muted myams-form-help-icon" aria-label={description} role="img">
                            <Icon name="bi/BiHelpCircle" size={14} />
                        </span>
                    </Tooltip>
                )}
            </legend>
        )}
        <div className="myams-fieldset__content-wrapper myams-fieldset__content-wrapper--open">
            <div className="myams-fieldset__content pt-2">
                <div className="row">
                    <div className="col-12">{children}</div>
                </div>
            </div>
        </div>
        {extra}
    </fieldset>
);

/** Same markup as the core `FieldLabel` (horizontal variant). */
export const GeoFieldLabel: React.FC<{ htmlFor: string; label: string; labelCols: string; required: boolean }> = ({
    htmlFor, label, labelCols, required,
}) => (
    <label
        className={['col-form-label', 'text-md-end', labelCols, required ? 'myams-form-required' : ''].filter(Boolean).join(' ')}
        htmlFor={htmlFor}
    >
        {label}
        {required && <span className="myams-form-required-marker" aria-hidden="true"> *</span>}
    </label>
);

export interface GeoCoordinateRowProps {
    id: string;
    /** Submitted input name. */
    inputName: string;
    label: string;
    labelCols: string;
    coordinateCols: string;
    value: string;
    inputClassName: string;
    disabled: boolean;
    /** Input locked (read-only), unless disabled. */
    locked: boolean;
    required: boolean;
    hasError: boolean;
    describedBy?: string;
    extra?: Record<string, string>;
    onChange: (value: string) => void;
}

export const GeoCoordinateRow: React.FC<GeoCoordinateRowProps> = ({
    id, inputName, label, labelCols, coordinateCols, value, inputClassName, disabled, locked, required,
    hasError, describedBy, extra, onChange,
}) => (
    <div className="mb-2 row">
        <GeoFieldLabel htmlFor={id} label={label} labelCols={labelCols} required={required} />
        <div className={coordinateCols}>
            <input
                type="text"
                inputMode="decimal"
                id={id}
                name={inputName}
                className={inputClassName}
                value={value}
                disabled={disabled}
                readOnly={locked && !disabled}
                required={required}
                autoComplete="off"
                aria-invalid={hasError ? 'true' : undefined}
                aria-describedby={describedBy}
                {...extra}
                onChange={(event) => onChange(event.target.value)}
            />
        </div>
    </div>
);

export interface GeoProjectionRowProps {
    /** Projection input name (and id of the native select). */
    id: string;
    label: string;
    labelCols: string;
    fieldCols: string;
    value: string;
    projections: ProjectionOption[];
    disabled: boolean;
    readOnly: boolean;
    required: boolean;
    pending: boolean;
    /** Translation key of the displayed alert. */
    alert: string | null;
    /** Accessible label of the action buttons group. */
    actionsLabel: string;
    /** Enables the clear button. */
    canClear: boolean;
    selectProps?: Record<string, unknown>;
    onChange: (projection: unknown) => void;
    onOpenMap: () => void;
    onClear: () => void;
}

/** Projection selector, followed by the "select on map" and "clear" buttons. */
export const GeoProjectionRow: React.FC<GeoProjectionRowProps> = ({
    id, label, labelCols, fieldCols, value, projections, disabled, readOnly, required, pending, alert,
    actionsLabel, canClear, selectProps, onChange, onOpenMap, onClear,
}) => {
    const { t } = useTranslation();
    const ReactSelect = useReactSelect();
    const locked = disabled || readOnly;
    const options = projections.map((option) => ({ value: String(option.value), label: option.label }));
    return (
        <div className="mb-2 row">
            <GeoFieldLabel htmlFor={id} label={label} labelCols={labelCols} required={required} />
            <div className={fieldCols}>
                <div className="d-flex align-items-start gap-2">
                    <div className="pyams-gis-geopoint__projection flex-grow-1">
                        {ReactSelect ? (
                            <ReactSelect
                                name={id}
                                value={value || null}
                                options={options}
                                disabled={locked || pending}
                                readOnly={readOnly}
                                required={required}
                                isClearable={false}
                                onChange={onChange}
                                {...selectProps}
                            />
                        ) : (
                            <select
                                id={id}
                                className="form-select"
                                value={value}
                                disabled={locked || pending}
                                required={required}
                                onChange={(event) => onChange(event.target.value)}
                            >
                                {!value && <option value="" />}
                                {options.map((option) => (
                                    <option key={option.value} value={option.value}>{option.label}</option>
                                ))}
                            </select>
                        )}
                    </div>
                    <div className="btn-group flex-shrink-0" role="group" aria-label={actionsLabel}>
                        <Tooltip title={t('geoPoint.selectOnMap')} placement="top">
                            <button
                                type="button"
                                className="btn btn-outline-secondary"
                                aria-label={t('geoPoint.selectOnMap')}
                                disabled={disabled || pending}
                                onClick={onOpenMap}
                            >
                                <Icon name="fa6/FaMapLocationDot" />
                            </button>
                        </Tooltip>
                        {!locked && (
                            <Tooltip title={t('geoPoint.clear')} placement="top">
                                <button
                                    type="button"
                                    className="btn btn-outline-secondary"
                                    aria-label={t('geoPoint.clear')}
                                    disabled={pending || !canClear}
                                    onClick={onClear}
                                >
                                    <Icon name="fa6/FaTrashCan" />
                                </button>
                            </Tooltip>
                        )}
                    </div>
                </div>
                {pending && (
                    <div className="form-text" role="status">{t('geoPoint.transforming')}</div>
                )}
                {alert && (
                    <div className="alert alert-warning py-1 px-2 mt-2 mb-0 small" role="alert">{t(alert)}</div>
                )}
            </div>
        </div>
    );
};
