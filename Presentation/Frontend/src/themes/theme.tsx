import { createContext, useContext, useLayoutEffect, useState, type ReactNode } from 'react';
import { productWindowContext } from '../productWindowHost.ts';

export const themes = [
  {id:'dusk', name:'Dusk', zh:'暮境'},
  {id:'marlboro', name:'Marlboro', zh:'Marlboro'},
  {id:'ferrari', name:'Scuderia Ferrari', zh:'法拉利车队'},
  {id:'mercedes', name:'Mercedes-AMG', zh:'梅赛德斯 AMG'},
  {id:'redbull', name:'Oracle Red Bull Racing', zh:'甲骨文红牛车队'},
  {id:'miku', name:'Hatsune Miku', zh:'初音未来'},
] as const;
export type ThemeId = typeof themes[number]['id'] | 'miku-orbit';

export function themeFamily(theme: ThemeId) {
  return theme === 'miku-orbit' ? 'miku' : theme;
}

function isTheme(value: unknown): value is ThemeId {
  return value === 'miku-orbit' || themes.some(theme => theme.id === value);
}

function isReply(data: unknown, generation: string): data is {theme: ThemeId; error?: boolean} {
  const reply = data as {kind?: string; generation?: string; theme?: string} | null;
  return reply?.kind === 'shell-theme-state' && reply.generation === generation && isTheme(reply.theme);
}

const Theme = createContext<ThemeId>('dusk');
export const useTheme = () => useContext(Theme);

export function ThemeProvider({children}: {children: ReactNode}) {
  const [theme, setTheme] = useState<ThemeId>(() => {
    const initial = (window as Window & {__dseProductTheme?: string}).__dseProductTheme;
    return isTheme(initial) ? initial : 'dusk';
  });
  useLayoutEffect(() => {
    const host = productWindowContext();
    if (!host) return;
    const {bridge, generation} = host;
    const receive = ({data}: {data: unknown}) => {
      if (isReply(data, generation))
        setTheme(data.theme);
    };
    bridge.addEventListener('message', receive);
    bridge.postMessage({kind:'shell-theme', version:1, generation});
    return () => bridge.removeEventListener('message', receive);
  }, []);
  useLayoutEffect(() => {
    const root = document.documentElement;
    if (theme === 'dusk') delete root.dataset.theme;
    else root.dataset.theme = themeFamily(theme);
    root.toggleAttribute('data-orbit', theme === 'miku-orbit');
  }, [theme]);
  return <Theme.Provider value={theme}>{children}</Theme.Provider>;
}

export function saveTheme(theme: ThemeId) {
  const host = productWindowContext()!;
  const {bridge, generation} = host;
  return new Promise<boolean>(resolve => {
    const reply = ({data}: {data: unknown}) => {
      if (!isReply(data, generation)) return;
      bridge.removeEventListener('message', reply);
      resolve(!data.error && data.theme === theme);
    };
    bridge.addEventListener('message', reply);
    bridge.postMessage({kind:'shell-theme', version:1, generation, theme});
  });
}
