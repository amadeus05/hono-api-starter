const paths = {
    plus: '<path d="M12 5v14M5 12h14"/>',
    library: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M9 4v16m4-11h4m-4 4h4"/>',
    inbox: '<path d="M3 13h5l2 3h4l2-3h5M6 5h12l3 8v5a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-5z"/>',
    pen: '<path d="m14 6 4 4M4 20l4.5-1 11-11a2.8 2.8 0 0 0-4-4l-11 11L4 20Z"/>',
    film: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M8 4v16m8-16v16M3 9h5m-5 6h5m8-6h5m-5 6h5"/>',
    check: '<path d="m5 12 4 4L19 6"/>',
    search: '<circle cx="10.5" cy="10.5" r="5.5"/><path d="m15 15 4 4"/>',
    grid: '<rect x="4" y="4" width="6" height="6" rx="1"/><rect x="14" y="4" width="6" height="6" rx="1"/><rect x="4" y="14" width="6" height="6" rx="1"/><rect x="14" y="14" width="6" height="6" rx="1"/>',
    list: '<path d="M9 6h11M9 12h11M9 18h11M4 6h1m-1 6h1m-1 6h1"/>',
    sort: '<path d="M8 5v14m-4-4 4 4 4-4m4 4V5m-4 4 4-4 4 4"/>',
    chevron: '<path d="m7 10 5 5 5-5"/>',
    right: '<path d="m9 6 6 6-6 6"/>',
    back: '<path d="m14 6-6 6 6 6"/>',
    orbit: '<circle cx="12" cy="12" r="6"/><ellipse cx="12" cy="12" rx="11" ry="3.5" transform="rotate(-35 12 12)"/>',
    moon: '<path d="M19.5 15A8 8 0 0 1 9 4.5 8.2 8.2 0 1 0 19.5 15Z"/><path d="M16 4v5m-2.5-2.5h5"/>',
    wave: '<path d="M2 10c2.5 0 2.5-3 5-3s2.5 3 5 3 2.5-3 5-3 2.5 3 5 3M2 16c2.5 0 2.5-3 5-3s2.5 3 5 3 2.5-3 5-3 2.5 3 5 3"/>',
    spark: '<path d="M12 2c1 6 4 9 10 10-6 1-9 4-10 10-1-6-4-9-10-10 6-1 9-4 10-10Z"/>',
    clock: '<circle cx="12" cy="12" r="8"/><path d="M12 8v4l3 2"/>',
    layers: '<path d="m12 3 9 5-9 5-9-5 9-5Zm-9 9 9 5 9-5M3 16l9 5 9-5"/>',
    close: '<path d="m6 6 12 12M18 6 6 18"/>',
    menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
    logout: '<path d="M11 4H5v16h6m-1-8h11m-4-4 4 4-4 4"/>',
    trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 10v6m4-6v6"/>',
    tag: '<path d="M3 4h8l9 9-7 7-9-9V4Z"/><circle cx="8" cy="8" r="1"/>',
    history: '<path d="M4 11a8 8 0 1 1 2 6m-2-6V6m0 5h5m3-4v5l3 2"/>',
    save: '<path d="M5 4h12l3 3v13H4V4h1Zm3 0v5h8V4m-8 16v-6h8v6"/>',
    alert: '<circle cx="12" cy="12" r="9"/><path d="M12 7v6m0 3h.01"/>',
};

export function icon(name, size = 20) {
    return `<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round">${paths[name]}</svg>`;
}
