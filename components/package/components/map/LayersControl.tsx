/**
 * Layers selector of a map: radio buttons for the base layers, check boxes (with an optional
 * opacity slider) for the overlays. Rendered with Bootstrap form controls, fully keyboard
 * accessible; the panel is toggled by a button and closed by the Escape key.
 */
import React, { useEffect, useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Icon } from '@myams/core/all';

/** State of a layer, as displayed in the layers selector. */
export interface LayerControlEntry {
    name: string;
    title: string;
    isOverlay: boolean;
    visible: boolean;
    opacity: number;
    opacityControl: boolean;
}

export interface LayersControlProps {
    entries: LayerControlEntry[];
    onSelectBaseLayer: (name: string) => void;
    onToggleOverlay: (name: string, visible: boolean) => void;
    onChangeOpacity: (name: string, opacity: number) => void;
}

export const LayersControl: React.FC<LayersControlProps> = ({
    entries,
    onSelectBaseLayer,
    onToggleOverlay,
    onChangeOpacity,
}) => {
    const { t } = useTranslation();
    const [open, setOpen] = useState(false);
    const id = useId();
    const panelId = `${id}-panel`;
    const buttonRef = useRef<HTMLButtonElement>(null);
    const baseLayers = entries.filter((entry) => !entry.isOverlay);
    const overlays = entries.filter((entry) => entry.isOverlay);

    useEffect(() => {
        if (!open) {
            return undefined;
        }
        const onKeyDown = (event: KeyboardEvent): void => {
            if (event.key === 'Escape') {
                setOpen(false);
                buttonRef.current?.focus();
            }
        };
        document.addEventListener('keydown', onKeyDown);
        return () => document.removeEventListener('keydown', onKeyDown);
    }, [open]);

    return (
        <>
            <button
                ref={buttonRef}
                type="button"
                className="pyams-gis-map__control"
                aria-expanded={open}
                aria-controls={panelId}
                title={t('map.layers')}
                aria-label={t('map.layers')}
                onClick={() => setOpen((value) => !value)}
            >
                <Icon name="fa6/FaLayerGroup" />
            </button>
            {open && (
                <div id={panelId} className="pyams-gis-map__layers" role="group" aria-label={t('map.layers')}>
                    {baseLayers.length > 1 && (
                        <fieldset>
                            <legend>{t('map.baseLayers')}</legend>
                            {baseLayers.map((entry) => (
                                <div className="form-check" key={entry.name}>
                                    <input
                                        className="form-check-input"
                                        type="radio"
                                        name={`${id}-base`}
                                        id={`${id}-base-${entry.name}`}
                                        checked={entry.visible}
                                        onChange={() => onSelectBaseLayer(entry.name)}
                                    />
                                    <label className="form-check-label" htmlFor={`${id}-base-${entry.name}`}>
                                        {entry.title}
                                    </label>
                                </div>
                            ))}
                        </fieldset>
                    )}
                    {overlays.length > 0 && (
                        <fieldset>
                            <legend>{t('map.overlays')}</legend>
                            {overlays.map((entry) => {
                                const percent = Math.round(entry.opacity * 100);
                                return (
                                    <div key={entry.name}>
                                        <div className="form-check">
                                            <input
                                                className="form-check-input"
                                                type="checkbox"
                                                id={`${id}-overlay-${entry.name}`}
                                                checked={entry.visible}
                                                onChange={(event) => onToggleOverlay(entry.name, event.target.checked)}
                                            />
                                            <label className="form-check-label" htmlFor={`${id}-overlay-${entry.name}`}>
                                                {entry.title}
                                            </label>
                                        </div>
                                        {entry.opacityControl && (
                                            <div className="pyams-gis-map__opacity">
                                                <input
                                                    type="range"
                                                    className="form-range"
                                                    min={0}
                                                    max={100}
                                                    step={5}
                                                    value={percent}
                                                    disabled={!entry.visible}
                                                    aria-label={t('map.opacityOf', { layer: entry.title })}
                                                    onChange={(event) =>
                                                        onChangeOpacity(entry.name, Number(event.target.value) / 100)
                                                    }
                                                />
                                                <output aria-hidden="true">{percent}%</output>
                                            </div>
                                        )}
                                    </div>
                                );
                            })}
                        </fieldset>
                    )}
                </div>
            )}
        </>
    );
};

export default LayersControl;
