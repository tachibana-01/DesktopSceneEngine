import type { ComponentProps } from 'react';
import { DuskArt } from '../DuskArt.tsx';
import { useTheme } from './theme.tsx';

export function WindowArt(props: ComponentProps<typeof DuskArt>) {
  const theme = useTheme();
  if (theme === 'dusk') return <DuskArt {...props}/>;
  const alternate = theme === 'miku' && props.kind === 'display' && Number(props.source) % 2 === 0;
  return <div className={'theme-art art-' + props.kind} data-alternate={alternate || undefined} data-art={theme} aria-hidden="true"/>;
}
