import { memo, useId, useEffect, type CSSProperties } from 'react';
import './duskMotion.css';

type ArtProps = {
  kind: 'display' | 'preview' | 'music';
  source: string | number;
  aspect?: number;
};

const inks = [
  ['#59dbc9', '#a5ffe0', '#609fff', '#ffc092'],
  ['#78a9ff', '#a3eeff', '#a589ff', '#ffb1ac'],
  ['#b59afc', '#ffd8b6', '#ee888e', '#88ffda'],
  ['#6cbcfa', '#d6ffbe', '#56debb', '#ffcea3'],
];

// Laying the threads closer together at a fold gives it a bright edge.
function threads(bend: number, count: number) {
  return Array.from({length: count}, (_, i) => {
    const u = i / (count - 1);
    const t = .4 * u + .3 * (1 - Math.cos(Math.PI * u));
    return [
      'M -20', 170 + 220 * t + bend,
      'C 175', 120 + 500 * t, 214 + t * 120, 720 - t * 410, 500, 415 - 220 * t + bend,
      'S', 785 + 38 * t, 4 + 540 * t - bend, 1020, 235 + 180 * t - bend,
    ].join(' ');
  }).join(' ');
}

// Use native window activation: a restored WebView can lack keyboard focus
// until its first click. Advance the ink at 10 Hz, outside React rendering.
function useDuskTide() {
  useEffect(() => {
    const title = document.querySelector('[data-product-chrome]');
    if (!title) return;

    const motion = window.matchMedia('(prefers-reduced-motion: no-preference)');
    const root = document.documentElement;
    let timer: number;
    let step = 0;
    const update = () => {
      window.clearInterval(timer);
      if (motion.matches && !document.hidden && title.matches('[data-chrome-active="true"][data-chrome-minimized="false"]')) {
        timer = window.setInterval(() => {
          step = (step + 1) % 200;
          root.style.setProperty('--dusk-phase', step / 200 + 'turn');
        }, 100);
      }
    };
    const activation = new MutationObserver(update);
    activation.observe(title, {attributeFilter: ['data-chrome-active', 'data-chrome-minimized']});
    document.addEventListener('visibilitychange', update);
    motion.addEventListener('change', update);
    update();
    return () => {
      activation.disconnect();
      document.removeEventListener('visibilitychange', update);
      motion.removeEventListener('change', update);
      window.clearInterval(timer);
      root.style.removeProperty('--dusk-phase');
    };
  }, []);
}

export const DuskArt = memo(function DuskArt({kind, source, aspect = 1}: ArtProps) {
  useDuskTide();
  const id = useId();
  const paint = (name: string) => 'url(#' + id + name + ')';
  const seed = typeof source === 'number' ? source - 1 :
    Array.from(source).reduce((n, ch) => (31 * n + ch.charCodeAt(0)) >>> 0, 0);
  const [ink, light, blue, flare] = inks[seed % inks.length];
  const bend = 60 * Math.sin(seed * 2);
  const width = Math.min(440, 300 * aspect), height = width / aspect;
  const pane = {x: -width / 2, y: -height / 2, width, height, rx: 16};
  const music = kind === 'music';
  const display = kind === 'display';

  return <svg aria-hidden="true" width="100%" height="100%" fill="none"
    style={{position:'absolute', inset:0, zIndex:-1, pointerEvents:'none', stroke:'none'}}>
    <defs>
      <pattern id={id+'dots'} width="20" height="20" patternUnits="userSpaceOnUse">
        <circle cx="10" cy="10" r=".8" fill="#cbf5ff" opacity=".16"/>
      </pattern>
      <radialGradient id={id+'haze'} cx="58%" cy="44%" r="63%">
        <stop stopColor={ink} stopOpacity=".45"/>
        <stop offset=".62" stopColor={blue} stopOpacity=".2"/>
        <stop offset="1" stopColor="#071729" stopOpacity="0"/>
      </radialGradient>
      <linearGradient id={id+'beam'}>
        <stop stopColor={blue} stopOpacity=".16"/>
        <stop offset=".32" stopColor={ink}/>
        <stop offset=".54" stopColor={light}/>
        <stop offset=".68" stopColor={flare}/>
        <stop offset=".81" stopColor={blue}/>
        <stop offset="1" stopColor={ink} stopOpacity=".28"/>
      </linearGradient>
      <linearGradient id={id+'glass'} x1="0" y1="0" x2=".75" y2="1">
        <stop stopColor={light} stopOpacity=".54"/>
        <stop offset=".19" stopColor={ink} stopOpacity=".24"/>
        <stop offset=".49" stopColor="#122f47" stopOpacity=".76"/>
        <stop offset=".88" stopColor="#0a182a" stopOpacity=".88"/>
        <stop offset="1" stopColor={blue} stopOpacity=".46"/>
      </linearGradient>
      <linearGradient id={id+'edge'} x2=".92" y2=".65">
        <stop stopColor="#ebffff"/>
        <stop offset=".24" stopColor={ink}/>
        <stop offset=".5" stopColor={blue} stopOpacity=".32"/>
        <stop offset=".8" stopColor={light}/>
        <stop offset="1" stopColor={flare}/>
      </linearGradient>
      {!music && <path id={id+'threads'} d={threads(bend, 44)} stroke={paint('beam')} strokeWidth="1.05"/>}
      {display && <>
        <path id={id+'etching'} d={threads(bend, 23)} stroke={paint('beam')} strokeWidth="1.9"/>
        <clipPath id={id+'face'}><rect {...pane}/></clipPath>
      </>}
    </defs>
    <rect width="100%" height="100%" fill={paint('haze')}/>
    <rect width="100%" height="100%" fill={paint('dots')}/>
    {music ? <svg viewBox="0 0 320 320">
      <g transform={'rotate(' + seed % 180 + ' 160 160)'}>
        <g className="dusk-orbit">
          {Array.from({length:48}, (_,i) =>
            <ellipse key={i} cx="160" cy={130 + i * 1.28} rx="126" ry="79"
              transform={'rotate(' + i * 3.75 + ' 160 160)'} stroke={paint('edge')} strokeWidth="1.25"/>)}
        </g>
      </g>
      <circle cx="160" cy="160" r="9" fill={light}/>
    </svg> : <svg viewBox="0 0 1000 660" preserveAspectRatio="none">
      <g transform="translate(0 521) scale(1 -.62)" opacity=".22">
        <use className="dusk-wave dusk-echo" href={'#'+id+'threads'}/>
      </g>
      <use className="dusk-wave" href={'#'+id+'threads'} opacity={display ? .34 : .94}/>
    </svg>}
    {display && <svg y="20" height="calc(100% - 76px)" viewBox="0 0 1000 660">
      {[0,1,2].map(i => <g key={i} transform={'translate(' + (405+i*95) + ' ' + (237+i*65) + ') skewY(-14) scale(.91 1)'}>
        <rect {...pane} x={pane.x-4} y={pane.y+3} fill="#091724" opacity=".38" stroke={paint('edge')} strokeWidth="3"/>
        <rect {...pane} fill={paint('glass')}/>
        <g clipPath={paint('face')}>
          <g transform={'scale(' + width/742 + ' ' + height/526 + ') translate(' + (-430-i*70) + ' -320)'}>
            <use className="dusk-wave" href={'#'+id+'etching'} opacity={i===2 ? 1 : .62}
              style={{'--dusk-offset': (80 - i * 32) + 'deg'} as CSSProperties}/>
          </g>
        </g>
        <rect {...pane} stroke={paint('edge')} strokeWidth={i===2 ? 2.4 : 1.5}/>
      </g>)}
    </svg>}
  </svg>;
});
