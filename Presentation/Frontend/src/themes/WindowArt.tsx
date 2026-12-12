import type { ComponentProps } from 'react';
import { Monza } from './Monza.tsx';
import { DuskArt } from '../DuskArt.tsx';
import { themeFamily, useTheme } from './theme.tsx';

export function WindowArt(props: ComponentProps<typeof DuskArt>) {
  const theme = themeFamily(useTheme());
  if (theme === 'dusk') return <DuskArt {...props}/>;
  if (theme === 'ferrari' && props.kind === 'music') return <Monza/>;
  const alternate = theme === 'miku' && props.kind === 'display' && Number(props.source) % 2 === 0;
  return <div className={'theme-art art-' + props.kind} data-alternate={alternate || undefined} data-art={theme} aria-hidden="true"/>;
}
