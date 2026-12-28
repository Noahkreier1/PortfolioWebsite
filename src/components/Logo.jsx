/* Logo «Dreispur»: Zeichen und Wortmarke als eine Zeichnung, in der Textfarbe.
   Gleichmässige Linien, darum nur Konturen. Unter 24 px Höhe laufen die drei
   Linien zu; dort das vereinfachte Zeichen aus public/favicon.svg verwenden. */
export default function Logo({ height = 28 }) {
  return (
    <svg
      viewBox="12 11.4 320 77.2"
      height={height}
      width={(height * 320) / 77.2}
      fill="none"
      stroke="currentColor"
      aria-hidden="true"
      focusable="false"
      style={{ display: 'block', flex: 'none', color: 'var(--color-text)' }}
    >
      <g strokeWidth="6.6">
        <path d="M12 14.8H68A13.2 13.2 0 0 1 78.22 36.36L59.86 58.8H88M88 85.2H32A13.2 13.2 0 0 1 21.78 63.64L40.14 41.2H12" strokeMiterlimit="10" />
        <path d="M12 28H68L32 72H88" strokeLinejoin="round" />
      </g>
      <g strokeWidth="10" transform="translate(112 22)">
        <path d="M0 5H34L8 51H44" strokeLinejoin="round" />
        <path d="M59 0V32A18 19 0 0 0 95 32V0M95 28V56M114 56V0M114 26A20 21 0 0 1 134 5H137M150 0V56" />
        <circle cx="192" cy="28" r="23" />
      </g>
    </svg>
  )
}
