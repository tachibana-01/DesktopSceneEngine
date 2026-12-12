import { memo, useId, useEffect } from 'react';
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
  const bend = 38 * Math.sin(seed * 2);
  const width = Math.min(440, 300 * aspect), height = width / aspect;
  const pane = {x: -width / 2, y: -height / 2, width, height, rx: 16};
  const music = kind === 'music';
  const display = kind === 'display';

  // Only the foreground silk catches moving light. Reflections reuse the still artwork.
  const foreground = <>
    <use className="dusk-wave" href={'#'+id+'ribbon'}/>
    <ellipse className="dusk-glow" cx="616" cy="188" rx="213" ry="114" fill={paint('glint')}/>
  </>;

  return <svg className="dusk-art" aria-hidden="true" width="100%" height="100%" fill="none"
    style={{position:'absolute', inset:0, zIndex:-1, pointerEvents:'none'}}>
    <defs>
      <radialGradient id={id+'haze'} cx="58%" cy="46%" r="65%">
        <stop stopColor={ink} stopOpacity=".36"/>
        <stop offset=".59" stopColor={blue} stopOpacity=".16"/>
        <stop offset="1" stopColor="#071729" stopOpacity="0"/>
      </radialGradient>
      <linearGradient id={id+'back'} x2=".09" y2="1">
        <stop stopColor={blue} stopOpacity=".9"/>
        <stop offset=".3" stopColor={blue} stopOpacity=".22"/>
        <stop offset=".64" stopColor={ink} stopOpacity=".04"/>
        <stop offset=".92" stopColor={ink} stopOpacity=".52"/>
        <stop offset="1" stopColor={light} stopOpacity=".64"/>
      </linearGradient>
      <linearGradient id={id+'silk'} x1=".42" y1=".18" x2=".6" y2=".75">
        <stop stopColor={blue} stopOpacity=".32"/>
        <stop offset=".36" stopColor={light} stopOpacity=".92"/>
        <stop offset=".52" stopColor={ink} stopOpacity=".82"/>
        <stop offset=".79" stopColor={blue} stopOpacity=".41"/>
        <stop offset="1" stopColor={blue} stopOpacity=".08"/>
      </linearGradient>
      <linearGradient id={id+'rim'}>
        <stop stopColor={blue} stopOpacity=".25"/>
        <stop offset=".42" stopColor={light} stopOpacity=".82"/>
        <stop offset=".69" stopColor={flare}/>
        <stop offset=".9" stopColor={blue} stopOpacity=".2"/>
      </linearGradient>
      <radialGradient id={id+'pearl'}>
        <stop stopColor="#f2fffe" stopOpacity=".78"/>
        <stop offset=".27" stopColor={light} stopOpacity=".46"/>
        <stop offset="1" stopColor={ink} stopOpacity="0"/>
      </radialGradient>
      <radialGradient id={id+'glint'}>
        <stop stopColor="#fffefa" stopOpacity=".85"/>
        <stop offset=".33" stopColor={flare} stopOpacity=".55"/>
        <stop offset="1" stopColor={flare} stopOpacity="0"/>
      </radialGradient>
      <linearGradient id={id+'glass'} x1="0" y1="0" x2=".75" y2="1">
        <stop stopColor={light} stopOpacity=".47"/>
        <stop offset=".19" stopColor={ink} stopOpacity=".2"/>
        <stop offset=".49" stopColor="#122f47" stopOpacity=".75"/>
        <stop offset=".88" stopColor="#0a182a" stopOpacity=".9"/>
        <stop offset="1" stopColor={blue} stopOpacity=".42"/>
      </linearGradient>
      <linearGradient id={id+'edge'} x2=".92" y2=".65">
        <stop stopColor="#ebffff"/>
        <stop offset=".24" stopColor={ink}/>
        <stop offset=".5" stopColor={blue} stopOpacity=".32"/>
        <stop offset=".8" stopColor={light}/>
        <stop offset="1" stopColor={flare}/>
      </linearGradient>
      {display && <clipPath id={id+'face'}><rect {...pane}/></clipPath>}
      {music ? <>
        <path id={id+'arc'} d="M34 160 A126 126 0 0 1 286 160 C269 107 209 72 152 102 C99 130 63 204 34 160Z"/>
        <clipPath id={id+'ring'}>
          <use href={'#'+id+'arc'}/>
          <use href={'#'+id+'arc'} transform="rotate(180 160 160)"/>
        </clipPath>
      </> : <>
        <path id={id+'fold'} d="M-40 158 C110 144 108 386 277 390 C452 394 495 102 718 130
          C864 148 873 302 1040 195 L1040 343 C866 504 806 164 674 236
          C548 305 489 502 301 475 C126 450 113 261 -40 333Z"/>
        <clipPath id={id+'cloth'}><use href={'#'+id+'fold'}/></clipPath>
        <g id={id+'ribbon'}>
          <path fill={paint('back')} opacity=".53" d="M-40 367 C240 541 245 92 514 298 S884 469 1040 282
            C864 381 717 263 482 208 C213 145 199 470 -40 229Z"/>
          <ellipse cx="632" cy="165" rx="202" ry="154" fill={paint('glint')} opacity=".31"/>
          <use href={'#'+id+'fold'} fill={paint('back')}/>
          <g clipPath={paint('cloth')}>
            <path fill={paint('silk')} d="M34 155 C237 651 451 -43 841 85
              C577 0 648 472 301 475 C136 469 102 296 34 155Z"/>
            <path fill={paint('rim')} opacity=".48" d="M-40 28 H1040 V208
              C848 340 838 120 711 140 C520 170 448 496 211 379 C90 320 94 175 -40 260Z"/>
            <ellipse cx="409" cy="362" rx="239" ry="58" transform="rotate(-32 409 362)" fill={paint('pearl')}/>
            <ellipse cx="660" cy="186" rx="224" ry="151" fill={paint('glint')} opacity=".42"/>
          </g>
          <path stroke={paint('rim')} strokeWidth="2" d="M-40 158 C110 144 108 386 277 390
            C452 394 495 102 718 130 C864 148 873 302 1040 195"/>
        </g>
      </>}
    </defs>
    <rect width="100%" height="100%" fill={paint('haze')}/>
    {music ? <svg viewBox="0 0 320 320">
      <g transform={'rotate(' + (seed % 25 - 40) + ' 160 160)'}>
        <use href={'#'+id+'arc'} fill={paint('back')}/>
        <use href={'#'+id+'arc'} transform="rotate(180 160 160)" fill={paint('silk')}/>
        <g clipPath={paint('ring')}>
          <ellipse className="dusk-glow" cx="165" cy="236" rx="130" ry="95" fill={paint('glint')}/>
        </g>
      </g>
      <circle cx="160" cy="160" r="8" fill={light}/>
    </svg> : <svg viewBox="0 0 1000 660" preserveAspectRatio="none">
      <g transform={'translate(0 ' + bend + ')'}>
        {display ? <use href={'#'+id+'ribbon'} opacity=".28"/> : foreground}
      </g>
    </svg>}
    {display && <svg y="20" height="calc(100% - 76px)" viewBox="0 0 1000 660">
      {[0,1,2].map(i => <g key={i} transform={'translate(' + (405+i*95) + ' ' + (237+i*65) + ') skewY(-14) scale(.91 1)'}>
        <rect {...pane} x={pane.x-4} y={pane.y+3} fill="#091724" opacity=".38" stroke={paint('edge')} strokeWidth="3"/>
        <rect {...pane} fill={paint('glass')}/>
        <g clipPath={paint('face')}>
          <g transform={'scale(' + width/815 + ' ' + height/518 + ') translate(' + (-411-i*62) + ' ' + (-320+bend*.42) + ')'}>
            {i===2 ? foreground : <use href={'#'+id+'ribbon'} opacity=".57"/>}
          </g>
        </g>
        <rect {...pane} stroke={paint('edge')} strokeWidth={i===2 ? 2.6 : 1.75}/>
      </g>)}
    </svg>}
  </svg>;
});
