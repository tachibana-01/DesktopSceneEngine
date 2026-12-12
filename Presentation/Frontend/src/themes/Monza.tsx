// Autodromo Nazionale Monza, 2000 layout. Adapted from Jules Roy, CC BY 4.0 (art/sf90/SOURCES.md).
const circuit = "M218.372 50.51c17.128-1.458 28.349-2.045 40.274-3.238 9.544-.954 18.648-.863 32.116-1.38 3.542-.136 3.729-.748 5.353-5.354 1.036-2.935 1.478-4.501 4.144-4.835 5.525-.69 9.921-1.651 11.443-2.091 14.149-4.09 33.715-10.744 48.213-17.291 6.233-2.814 20.461 2.978 21.497 16.187s3.53 38.46 4.015 45.973c.518 8.029.022 9.197-4.533 11.655-9.842 5.31-36.237 19.593-46.102 25.511-14.892 8.936-29.224 17.864-38.59 26.03-10.102 8.806-73.808 64.464-80.377 70.318-3.39 3.023-6.907 6.216-12.087 10.705-3.24 2.809-2.08 5.871-1.38 10.878 1.035 7.425-.519 16.403-8.289 21.756-5.758 3.967-6.446 5.425-7.248 12.962-4.732 44.498-20.042 187.268-21.674 201.017-1.813 15.28-17.22 18.9-29.267 11.784-24.993-14.763-21.878-47.89-20.85-65.527.408-6.966 12.017-143.36 19.435-230.17.309-3.611.466-5.692 5.3-5.347 5.184.37 5.612-1.727 3.54-7.77-3.737-10.9-5.649-24.2-5.06-31.068 1.369-15.987 2.231-26.008 2.297-26.732 1.804-19.481 7.9-39.11 33.93-52.707 14.168-7.4 25.64-9.712 43.9-11.266z";

export function Monza() {
  return <svg className="sf-monza" viewBox="0 0 600 355" aria-hidden="true">
    <g transform="translate(538 -72) rotate(87)" fill="none" strokeLinejoin="round">
      <path d={circuit} stroke="#290406" strokeWidth="26"/>
      <path d={circuit} stroke="#fff" strokeWidth="11"/>
      <path d="M104 307H146" stroke="#111" strokeWidth="16"/>
      <path d="M104 303H145M112 311H145" stroke="#fff" strokeWidth="8" strokeDasharray="8"/>
      <path className="sf-lap" d={circuit} pathLength="100" stroke="#ffdf18" strokeWidth="23" strokeLinecap="round" strokeDasharray=".6 99.4"/>
    </g>
    <g fill="white" fontFamily="Arial">
      <text x="20" y="293" fontSize="42" fontWeight="900" fontStyle="italic" letterSpacing="-2">MONZA</text>
      <text x="23" y="329" fontSize="21" fontWeight="bold" letterSpacing="4">5.793 KM</text>
    </g>
  </svg>;
}
