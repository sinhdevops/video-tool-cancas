// Runtime bridge: host React is read lazily from the injected global runtime so plugins and
// the canvas share one React instance without touching the runtime at module initialization.
// The host loader imports the plugin module before installing the runtime.

import type * as React from "react";

import type { PluginRuntime } from "./types";

type RuntimeGlobal = { InfiniteCanvasRuntime?: PluginRuntime };

/** Return the host-injected plugin runtime, including React, the event bus, injectCSS, and related capabilities. */
export function getRuntime(): PluginRuntime {
    const runtime = (globalThis as unknown as RuntimeGlobal).InfiniteCanvasRuntime;
    if (!runtime) {
        throw new Error("[plugin-sdk] Infinite Canvas runtime is not ready; load this plugin inside the canvas host");
    }
    return runtime;
}

/** Return the host React instance. Use only during rendering or hook calls after runtime initialization. */
export function getReact(): typeof React {
    return getRuntime().React as unknown as typeof React;
}

// Fully typed hook forwarding: signatures come from @types/react while calls delegate to host React.
// Plugin authors can import hooks directly from @infinite-canvas/plugin-sdk without unpacking React from the runtime.

export const useState: typeof React.useState = ((...args: unknown[]) => (getReact().useState as (...a: unknown[]) => unknown)(...args)) as typeof React.useState;
export const useEffect: typeof React.useEffect = ((...args: unknown[]) => (getReact().useEffect as (...a: unknown[]) => unknown)(...args)) as typeof React.useEffect;
export const useLayoutEffect: typeof React.useLayoutEffect = ((...args: unknown[]) => (getReact().useLayoutEffect as (...a: unknown[]) => unknown)(...args)) as typeof React.useLayoutEffect;
export const useMemo: typeof React.useMemo = ((...args: unknown[]) => (getReact().useMemo as (...a: unknown[]) => unknown)(...args)) as typeof React.useMemo;
export const useCallback: typeof React.useCallback = ((...args: unknown[]) => (getReact().useCallback as (...a: unknown[]) => unknown)(...args)) as typeof React.useCallback;
export const useRef: typeof React.useRef = ((...args: unknown[]) => (getReact().useRef as (...a: unknown[]) => unknown)(...args)) as typeof React.useRef;
export const useReducer: typeof React.useReducer = ((...args: unknown[]) => (getReact().useReducer as (...a: unknown[]) => unknown)(...args)) as typeof React.useReducer;
export const useContext: typeof React.useContext = ((...args: unknown[]) => (getReact().useContext as (...a: unknown[]) => unknown)(...args)) as typeof React.useContext;
export const useId: typeof React.useId = ((...args: unknown[]) => (getReact().useId as (...a: unknown[]) => unknown)(...args)) as typeof React.useId;
