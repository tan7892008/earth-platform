const paths = {
  logo: 'M12 2 21 7v10l-9 5-9-5V7l9-5Zm0 0 4 8-4 12-4-12 4-8ZM3 7l5 3h8l5-3',
  search: 'M20 20l-4.4-4.4M10.5 17a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13Z',
  map: 'M3 5h8v6H3Zm10 0h8v6h-8ZM3 13h8v6H3Zm10 0h8v6h-8Z',
  globe: 'M21 12a9 9 0 1 0-18 0 9 9 0 0 0 18 0ZM3 12h18M12 3c5 5 5 13 0 18-5-5-5-13 0-18Z',
  tree: 'M12 4v5M5 15V9h14v6M12 9v6M3 15h4v4H3Zm7 0h4v4h-4Zm7 0h4v4h-4Z',
  universe: 'M10 12a2 2 0 1 0 4 0 2 2 0 0 0-4 0Zm-6 3C2 9 17 4 20 9c4 7-13 12-16 6Zm14-9h.01M6 6h.01m12 13h.01',
  plus: 'M5 12h14m-7-7v14',
  minus: 'M5 12h14',
  reset: 'M7 4H4v3m13-3h3v3M4 17v3h3m10 0h3v-3m-8-7a2 2 0 1 0 0 4 2 2 0 0 0 0-4Z',
  arrow: 'M9 6l6 6-6 6',
  external: 'M13 4h7v7m0-7-9 9m9 1v6H4V4h6',
  close: 'M6 6l12 12M18 6 6 18',
  links: 'M6 11l4-5m4 1 4 4m0 3-5 4M8 17l-3-3m7-9h.01m-9 8h.01m18 0h.01m-9 7h.01',
};

export function Icon({ name }: { name: keyof typeof paths }) {
  return <svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20" fill="none"
    stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
    <path d={paths[name]} />
  </svg>;
}
