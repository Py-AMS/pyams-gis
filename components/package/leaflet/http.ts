/**
 * JSON loading of the remote resources of a map (GeoJSON data, markers).
 *
 * Resources of the application are loaded through the core `ApiClient` (authentication, CSRF and
 * `@myams.*` processing); resources of another origin are loaded with a plain `fetch()`, so that
 * the user's access token is never sent to a third party.
 */
import { ApiClient } from '@myams/core/all';

/** `true` if the URL targets the origin of the page (relative URLs included). */
export function isSameOrigin(url: string): boolean {
    try {
        return new URL(url, window.location.href).origin === window.location.origin;
    } catch {
        return false;
    }
}

/** Loads a JSON resource. */
export async function fetchJson(url: string): Promise<unknown> {
    if (isSameOrigin(url)) {
        const response = await ApiClient.get<unknown>(url);
        return response.data;
    }
    const response = await fetch(url, { headers: { Accept: 'application/json' } });
    if (!response.ok) {
        throw new Error(`HTTP ${response.status} loading ${url}`);
    }
    return response.json();
}
