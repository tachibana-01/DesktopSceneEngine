import type { ComponentProps } from 'react';
import { DuskArt } from '../DuskArt.tsx';
import { useTheme } from './theme.tsx';

export function WindowArt(props: ComponentProps<typeof DuskArt>) {
  const theme = useTheme();
  if (theme === 'dusk') return <DuskArt {...props}/>;
  return <div className={'theme-art art-' + props.kind} data-art={theme} aria-hidden="true"/>;
}
