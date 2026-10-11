/**
 * Full screen toggle of a map.
 *
 * The Fullscreen API is used when available; otherwise (e.g. iOS Safari on iPhone) the map
 * container is displayed fixed over the whole viewport ("pseudo full screen", CSS class
 * `pyams-gis-map--fullscreen`), Escape leaving that mode.
 */
import React, { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Icon } from '@myams/core/all';

export const PSEUDO_FULLSCREEN_CLASS = 'pyams-gis-map--fullscreen';
const NOSCROLL_CLASS = 'pyams-gis-noscroll';

export interface FullscreenButtonProps {
    /** Element displayed in full screen. */
    target: React.RefObject<HTMLElement | null>;
    /** Called after every full screen change (to resize the map). */
    onChange?: (fullscreen: boolean) => void;
}

function supportsFullscreen(element: HTMLElement | null): boolean {
    return !!element && typeof element.requestFullscreen === 'function' && document.fullscreenEnabled !== false;
}

export const FullscreenButton: React.FC<FullscreenButtonProps> = ({ target, onChange }) => {
    const { t } = useTranslation();
    const [fullscreen, setFullscreen] = useState(false);

    const setPseudo = useCallback((active: boolean) => {
        target.current?.classList.toggle(PSEUDO_FULLSCREEN_CLASS, active);
        document.documentElement.classList.toggle(NOSCROLL_CLASS, active);
        setFullscreen(active);
    }, [target]);

    useEffect(() => {
        const onFullscreenChange = (): void => {
            setFullscreen(!!target.current && document.fullscreenElement === target.current);
        };
        document.addEventListener('fullscreenchange', onFullscreenChange);
        return () => document.removeEventListener('fullscreenchange', onFullscreenChange);
    }, [target]);

    useEffect(() => {
        onChange?.(fullscreen);
    }, [fullscreen, onChange]);

    useEffect(() => {
        if (!fullscreen || !target.current?.classList.contains(PSEUDO_FULLSCREEN_CLASS)) {
            return undefined;
        }
        const onKeyDown = (event: KeyboardEvent): void => {
            if (event.key === 'Escape') {
                setPseudo(false);
            }
        };
        document.addEventListener('keydown', onKeyDown);
        return () => document.removeEventListener('keydown', onKeyDown);
    }, [fullscreen, setPseudo, target]);

    // Leaves the pseudo full screen mode when the map is unmounted
    useEffect(() => () => document.documentElement.classList.remove(NOSCROLL_CLASS), []);

    const toggle = (): void => {
        const element = target.current;
        if (!element) {
            return;
        }
        if (element.classList.contains(PSEUDO_FULLSCREEN_CLASS)) {
            setPseudo(false);
        } else if (document.fullscreenElement === element) {
            void document.exitFullscreen?.();
        } else if (supportsFullscreen(element)) {
            element.requestFullscreen().catch(() => setPseudo(true));
        } else {
            setPseudo(true);
        }
    };

    const label = fullscreen ? t('map.exitFullscreen') : t('map.fullscreen');
    return (
        <button
            type="button"
            className="pyams-gis-map__control"
            aria-pressed={fullscreen}
            title={label}
            aria-label={label}
            onClick={toggle}
        >
            <Icon name={fullscreen ? 'fa6/FaCompress' : 'fa6/FaExpand'} />
        </button>
    );
};

export default FullscreenButton;
