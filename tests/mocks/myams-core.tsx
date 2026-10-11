/**
 * Mock of the `@myams/core/all` host module for unit tests.
 *
 * At runtime these symbols are provided by the MyAMS container (`window.__myams_shared__`).
 * Outside of that runtime, minimal implementations are enough to render the pyams_gis
 * components under jsdom, while keeping the calls observable (`vi.fn()`).
 */
import React from 'react';
import { vi } from 'vitest';

export const Icon = ({ name, className }: { name?: string; className?: string }): React.ReactElement => (
  <i data-icon={name} className={className} />
);

export const Tooltip = ({ children }: { title?: string; children: React.ReactElement }): React.ReactElement =>
  children;

export const NavigationHandler = {
  execute: vi.fn((_action: unknown, _context?: unknown): Promise<void> => Promise.resolve()),
};

export const ApiClient = {
  get: vi.fn((_url: string): Promise<{ data: unknown }> => Promise.resolve({ data: undefined })),
  post: vi.fn((_url: string, _body?: unknown): Promise<{ data: unknown }> => Promise.resolve({ data: undefined })),
  getAuthHeaders: vi.fn((): Record<string, string> => ({})),
};

export const ExtensionLoader = {
  resolve: vi.fn((_key: string): Promise<unknown> => Promise.resolve(null)),
  loadExtension: vi.fn((_name: string): Promise<void> => Promise.resolve()),
  getSettings: vi.fn((_name: string): Record<string, unknown> => ({})),
};

export const ComponentRegistry = {
  register: vi.fn((_name: string, _component: unknown, _source?: string, _description?: string): void => {}),
  get: vi.fn(() => undefined),
  has: vi.fn(() => false),
  unregister: vi.fn(() => false),
};

export const DynamicRenderer = ({ config, extraProps }: {
  config: Array<{ component: string; props?: Record<string, unknown> }>;
  extraProps?: Record<string, unknown>;
}): React.ReactElement => (
  <>
    {config.map((item, index) => (
      <div key={index} data-component={item.component} data-extra-props={Object.keys(extraProps ?? {}).join(',')} />
    ))}
  </>
);

type Handler = (payload: unknown) => void;
const listeners = new Map<string, Set<Handler>>();

export const EventBus = {
  on: (event: string, handler: Handler): (() => void) => {
    const handlers = listeners.get(event) ?? new Set<Handler>();
    handlers.add(handler);
    listeners.set(event, handlers);
    return () => {
      handlers.delete(handler);
    };
  },
  emit: (event: string, payload?: unknown): void => {
    listeners.get(event)?.forEach((handler) => handler(payload));
  },
};

export const processMyAmsResponse = vi.fn((_data: unknown): void => {});
