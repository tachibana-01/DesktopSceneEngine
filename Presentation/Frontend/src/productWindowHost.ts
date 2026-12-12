import {useLayoutEffect, useRef, useState} from 'react';
import {sessionUuid} from './ProductionSessionIdentity.ts';

type ProductWindow = Window & {
  __dseProductShell?: boolean;
  chrome?: {webview?: ProductWindowBridge};
};

type ProductWindowBridge = {
  postMessage(message: unknown): void;
  addEventListener(type: 'message', listener: (message: {data: unknown}) => void): void;
  removeEventListener(type: 'message', listener: (message: {data: unknown}) => void): void;
};

export const captionActions = ['minimize', 'maximize', 'close'] as const;
export type CaptionAction = typeof captionActions[number];

export type ProductChromeState = {
  active: boolean;
  maximized: boolean;
  minimized: boolean;
  hovered: CaptionAction | null;
  pressed: CaptionAction | null;
};

export function productWindowContext() {
  if (typeof window === 'undefined' || (window as ProductWindow).__dseProductShell !== true) return null;
  const bridge = (window as ProductWindow).chrome?.webview;
  const generation = new URLSearchParams(window.location.search).get('generation');
  return bridge && sessionUuid(generation) && generation !== '00000000-0000-0000-0000-000000000000'
    ? {bridge, generation} : null;
}

export function prepareProductWindow(role: 'session' | 'music') {
  const context = productWindowContext();
  context?.bridge.postMessage({kind: 'prepare-window', generation: context.generation, role});
}

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function captionValue(value: unknown): value is CaptionAction | null {
  return value === null || captionActions.some(action => action === value);
}

export function readProductChromeState(message: unknown, generation: string): ProductChromeState | null {
  if (!record(message) || message.kind !== 'shell-chrome-state' || message.version !== 1
      || message.generation !== generation || Object.keys(message).length !== 4 || !record(message.state)) return null;
  const state = message.state;
  const {active, maximized, minimized, hovered, pressed} = state;
  if (Object.keys(state).length !== 5 || typeof active !== 'boolean' || typeof maximized !== 'boolean'
      || typeof minimized !== 'boolean' || !captionValue(hovered) || !captionValue(pressed)) return null;
  return {active, maximized, minimized, hovered, pressed};
}

// Main and Music mount no placeholder. Their first contentful paint therefore
// belongs to the editor. The large CSS cover can still decode independently.
function firstContentPaint() {
  return new Promise<void>(resolve => {
    const observer = new PerformanceObserver(list => {
      if (list.getEntriesByName('first-contentful-paint').length) {
        observer.disconnect();
        resolve();
      }
    });
    observer.observe({type:'paint', buffered:true});
  });
}

async function firstWindowFrame() {
  const paint = firstContentPaint();
  const art = document.querySelector('.art-preview, .art-music');
  const url = art && /^url\("(.*)"\)$/.exec(getComputedStyle(art).backgroundImage)?.[1];
  if (url) {
    const image = new Image();
    image.src = url;
    await image.decode().catch(() => {}); // A missing cover must not block the editor.
  }
  await paint;
  await new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
}

// This event carries no authority over native window or application state.
export function useProductPresentation(state: 'loading' | 'ready' | 'failed') {
  const previous = useRef('');
  useLayoutEffect(() => {
    const context = productWindowContext();
    if (!context || state === 'loading' || previous.current === state) return;
    let cancelled = false;
    const report = () => {
      if (cancelled) return;
      context.bridge.postMessage({kind: 'shell-presentation', version: 1, generation: context.generation, state});
      previous.current = state;
    };
    const view = new URLSearchParams(window.location.search).get('view');
    if (state === 'ready' && (view === 'session' || view === 'background-music'))
      void firstWindowFrame().then(report);
    else report();
    return () => { cancelled = true; };
  }, [state]);
}

export function useSessionHide(sessionIncarnation: string | null) {
  const context = productWindowContext();
  const bridge = context?.bridge;
  const generation = context?.generation;
  const [eligible, setEligible] = useState(false);

  useLayoutEffect(() => {
    setEligible(false);
    if (!bridge || !generation || !sessionIncarnation) return;
    const receive = ({data}: {data: unknown}) => {
      if (!record(data) || data.kind !== 'session-hide-state' || data.version !== 1
          || data.generation !== generation || data.sessionIncarnation !== sessionIncarnation
          || typeof data.eligible !== 'boolean' || Object.keys(data).length !== 5) return;
      setEligible(data.eligible);
    };
    bridge.addEventListener('message', receive);
    return () => bridge.removeEventListener('message', receive);
  }, [bridge, generation, sessionIncarnation]);

  if (!eligible || !bridge || !generation || !sessionIncarnation) return undefined;
  return () => {
    if (document.querySelector('dialog:modal')) return;
    bridge.postMessage({kind: 'session-hide-request', version: 1, generation, sessionIncarnation});
  };
}
