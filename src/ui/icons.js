// Inline SVG icon set — stroke style, 24×24 grid, currentColor. Two families:
//   icon( name, cls )   UI glyphs (settings tabs, buttons, HUD marks)
//   itemIcon( name )    backpack / recipe item glyphs
// brandMark( cls )     the Tidewater wave-and-sun mark used on menus.

const wrap = ( inner, cls = '' ) =>
	`<svg class="tw-ico${ cls ? ' ' + cls : '' }" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ inner }</svg>`;

const ICONS = {
	check: '<path d="M4.5 12.5l5 5L19.5 7"/>',
	'chevron-down': '<path d="M6 9.5l6 6 6-6"/>',
	close: '<path d="M6 6l12 12M18 6L6 18"/>',
	help: '<circle cx="12" cy="12" r="8.5"/><path d="M9.6 9.4a2.6 2.6 0 1 1 3.6 2.4c-.9.4-1.2.9-1.2 1.9"/><circle cx="12" cy="16.6" r="0.4" fill="currentColor"/>',
	mouse: '<rect x="7" y="3" width="10" height="18" rx="5"/><path d="M12 7v3.5"/>',
	reset: '<path d="M4.5 8.5A8 8 0 1 1 4 14"/><path d="M4 4.5V9h4.5"/>',
	refresh: '<path d="M20 11a8 8 0 0 0-14.5-4.5L4 8.5"/><path d="M4 4.5V9h4.5"/><path d="M4 13a8 8 0 0 0 14.5 4.5L20 15.5"/><path d="M20 19.5V15h-4.5"/>',
	sliders: '<path d="M4 7h9M17.5 7H20M4 12h3M11.5 12H20M4 17h11M19.5 17H20"/><circle cx="15" cy="7" r="2"/><circle cx="9.5" cy="12" r="2"/><circle cx="17" cy="17" r="2"/>',
	ocean: '<path d="M2.5 9c2.2 0 2.2-2 4.4-2s2.2 2 4.4 2 2.2-2 4.4-2 2.2 2 4.4 2 2.2-2 4.4-2"/><path d="M2.5 15c2.2 0 2.2-2 4.4-2s2.2 2 4.4 2 2.2-2 4.4-2 2.2 2 4.4 2 2.2-2 4.4-2"/>',
	shore: '<path d="M2.5 14c2.2 0 2.2-2 4.4-2s2.2 2 4.4 2 2.2-2 4.4-2 2.2 2 4.4 2 2.2-2 4.4-2"/><path d="M6 20h12"/><circle cx="17.5" cy="8" r="2.5"/>',
	sky: '<circle cx="9" cy="9" r="3.5"/><path d="M9 3v1.5M3.5 9H2M5 5l1 1M13 5l-1 1"/><path d="M18.5 18a4.5 4.5 0 0 0-1-8.9 5.5 5.5 0 0 0-10.6 1.4A4 4 0 0 0 6.5 18z"/>',
	camera: '<rect x="3" y="7" width="18" height="13" rx="2"/><circle cx="12" cy="13.5" r="3.5"/><path d="M8.5 7 10 4.5h4L15.5 7"/>',
	effects: '<path d="M12 4l1.6 4.4L18 10l-4.4 1.6L12 16l-1.6-4.4L6 10l4.4-1.6z"/><path d="M18.5 15.5l.8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8z"/><path d="M5.5 3.5l.7 1.8 1.8.7-1.8.7-.7 1.8-.7-1.8-1.8-.7 1.8-.7z"/>',
	performance: '<path d="M4 15a8 8 0 1 1 16 0"/><path d="M12 15l4-5"/><circle cx="12" cy="15" r="1.4" fill="currentColor" stroke="none"/>',
	audio: '<path d="M4 9.5v5h3.5L12 19V5L7.5 9.5z"/><path d="M15.5 9a4.5 4.5 0 0 1 0 6M18 6.5a8 8 0 0 1 0 11"/>',
	keyboard: '<rect x="2.5" y="6" width="19" height="12" rx="2"/><path d="M6 10h.01M10 10h.01M14 10h.01M18 10h.01M6 14h.01M18 14h.01M9 14h6"/>',
	monitor: '<rect x="3" y="4.5" width="18" height="12" rx="1.5"/><path d="M9 20h6M12 16.5V20"/>',
	info: '<circle cx="12" cy="12" r="8.5"/><path d="M12 11v5"/><circle cx="12" cy="8" r="0.4" fill="currentColor" stroke="none"/>',
	wind: '<path d="M3 8h9a2.5 2.5 0 1 0-2.4-3.2"/><path d="M3 12.5h13a2.5 2.5 0 1 1-2.4 3.2"/><path d="M3 17h6"/>',
	droplet: '<path d="M12 3.5s6 6.6 6 11a6 6 0 0 1-12 0c0-4.4 6-11 6-11z"/>',
	foam: '<circle cx="8" cy="14" r="3"/><circle cx="15" cy="10" r="2"/><circle cx="17.5" cy="16.5" r="1.4"/><path d="M4 19.5c1.5 1 3 1 4.5 0s3-1 4.5 0 3 1 4.5 0 2.5-1 3.5-.5"/>',
	wave: '<path d="M2.5 13c2.2 0 2.2-2 4.4-2s2.2 2 4.4 2 2.2-2 4.4-2 2.2 2 4.4 2 2.2-2 4.4-2"/>',
	palm: '<path d="M12 21v-8"/><path d="M12 13c-3.5-.3-5.5-2.3-6-5.5 3.5.3 5.5 2.3 6 5.5z"/><path d="M12 11.5c3.5-.3 5.5-2.3 6-5.5-3.5.3-5.5 2.3-6 5.5z"/><path d="M12 15c-2.3-.2-3.7-1.5-4-3.8 2.3.2 3.7 1.5 4 3.8z"/>',
	sun: '<circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M18.4 5.6 17 7M7 17l-1.4 1.4"/>',
	clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7v5l3.5 2"/>',
	cloud: '<path d="M7 18a4.5 4.5 0 0 1-.4-9A6 6 0 0 1 18.3 10 3.8 3.8 0 0 1 17.5 18z"/>',
	sparkles: '<path d="M12 4l1.6 4.4L18 10l-4.4 1.6L12 16l-1.6-4.4L6 10l4.4-1.6z"/><path d="M18.5 15.5l.8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8z"/>',
	viewfinder: '<path d="M4 8V5.5A1.5 1.5 0 0 1 5.5 4H8M16 4h2.5A1.5 1.5 0 0 1 20 5.5V8M20 16v2.5a1.5 1.5 0 0 1-1.5 1.5H16M8 20H5.5A1.5 1.5 0 0 1 4 18.5V16"/><circle cx="12" cy="12" r="3.5"/>',
	gauge: '<path d="M4 14a8 8 0 1 1 16 0"/><path d="M12 14l4.5-5.5"/>',
	layers: '<path d="M12 3.5 21 8l-9 4.5L3 8z"/><path d="M3.5 12.5 12 17l8.5-4.5"/><path d="M3.5 16.5 12 21l8.5-4.5"/>',
	boat: '<path d="M4 15h16l-2.5 4.5h-11z"/><path d="M12 15V6"/><path d="M12 6c3 1 4.5 3 4.5 5.5H12z"/><path d="M12 8.5C9.5 9.5 8 11.5 8 14h4z"/>',
	dive: '<circle cx="9" cy="14" r="4"/><path d="M9 10V7M7 8.5 9 7l2 1.5"/><path d="M15.5 5.5c1 .8 1.6 1.9 1.6 3.1a3.1 3.1 0 0 1-6.2 0c0-1.2.6-2.3 1.6-3.1"/><circle cx="16.5" cy="17" r="1"/><circle cx="19" cy="14.5" r="0.7"/>',
	swim: '<path d="M2.5 9c2.2 0 2.2-2 4.4-2s2.2 2 4.4 2 2.2-2 4.4-2 2.2 2 4.4 2 2.2-2 4.4-2"/><path d="M4 15.5c1.8-.8 3.4-.8 5 0s3.2.8 5 0 3.2-.8 5 0"/>',
	move: '<path d="M12 3v18M3 12h18"/><path d="M12 3l-2.5 2.5M12 3l2.5 2.5M12 21l-2.5-2.5M12 21l2.5-2.5M3 12l2.5-2.5M3 12l2.5 2.5M21 12l-2.5-2.5M21 12l-2.5 2.5"/>',
	walk: '<circle cx="13" cy="4.5" r="1.8"/><path d="M10 21l2-6-2.5-3.5L12 9l3 2.5 1.5 4.5-2 5"/><path d="M10 10.5 7.5 13M14.5 11.5 17 14"/>',
	dot: '<circle cx="12" cy="12" r="3" fill="currentColor" stroke="none"/>',
};

// backpack / recipe item glyphs — same grid and stroke style as ICONS
const ITEM_ICONS = {
	wood: '<rect x="3" y="9" width="15" height="7" rx="3.5"/><ellipse cx="18" cy="12.5" rx="2.6" ry="3.5"/><path d="M6 12.5h8"/>',
	stone: '<path d="M4 15.5 6.5 9l4-2.5L16 8l4 4-1.5 5.5-6 2-6.5-1.5z"/><path d="M8 10.5l3 4M13 9l2.5 5"/>',
	fiber: '<path d="M12 21V9"/><path d="M12 12c-3.5-.5-5.5-2.5-6-6 3.5.5 5.5 2.5 6 6z"/><path d="M12 10c3.5-.5 5.5-2.5 6-6-3.5.5-5.5 2.5-6 6z"/><path d="M12 15.5c-2.8-.4-4.4-2-5-4.8 2.8.4 4.4 2 5 4.8z"/>',
	bottle: '<path d="M10 3h4v4l2.5 3.5V20a1.5 1.5 0 0 1-1.5 1.5H9A1.5 1.5 0 0 1 7.5 20v-9.5L10 7z"/><path d="M7.8 14.5h8.4"/>',
	brackish: '<path d="M12 3.5s6 6.6 6 11a6 6 0 0 1-12 0c0-4.4 6-11 6-11z"/><path d="M9.5 14.5a2.6 2.6 0 0 0 2 2.6"/>',
	water: '<path d="M12 3.5s6 6.6 6 11a6 6 0 0 1-12 0c0-4.4 6-11 6-11z"/>',
	bread: '<path d="M4.5 10.5c0-3.6 3.4-6 7.5-6s7.5 2.4 7.5 6v7.5a1.5 1.5 0 0 1-1.5 1.5h-12A1.5 1.5 0 0 1 4.5 18z"/><path d="M9 9.5 10.5 11M13.5 9.5 15 11M9 13.5l1.5 1.5M13.5 13.5l1.5 1.5"/>',
	canned: '<rect x="6" y="4.5" width="12" height="15" rx="1.5"/><ellipse cx="12" cy="4.5" rx="6" ry="1.6"/><path d="M9.5 9.5h5M9.5 13h5M9.5 16.5h3.5"/>',
	lighter: '<rect x="8" y="9" width="8" height="12" rx="1.5"/><path d="M12 9V6.5"/><path d="M12 3.5c1.8 1.4 2.6 2.6 2.6 3.8a2.6 2.6 0 0 1-5.2 0c0-1.2.8-2.4 2.6-3.8z"/><path d="M10 14.5h4"/>',
	coral: '<path d="M12 21V8"/><path d="M12 14c-3 0-4.5-2-4.5-5 3 0 4.5 2 4.5 5z"/><path d="M12 11c3 0 4.5-2 4.5-5-3 0-4.5 2-4.5 5z"/><path d="M12 17.5c-2 0-3-1.4-3-3.5 2 0 3 1.4 3 3.5z"/>',
	shell: '<path d="M4 15a8 8 0 0 1 16 0z"/><path d="M12 15V8M8.5 15 10 8.5M15.5 15 14 8.5"/><path d="M4 15h16"/>',
	seaglass: '<path d="M7 4h10l-1.5 16h-7z"/><path d="M10 4l-1 16M14 4l1 16"/>',
	starfish: '<path d="M12 3.5 14.2 9l5.8.4-4.4 3.8 1.4 5.7L12 15.9 6.9 18.9l1.4-5.7L4 9.4l5.8-.4z"/>',
	pearl: '<circle cx="12" cy="12" r="7"/><path d="M9.5 9.5a3.4 3.4 0 0 1 2.8-1.5"/>',
	fish: '<path d="M3.5 12c3-4.5 8-6.5 12.5-5.5 2.5.6 4 2 5 4.5-1 2.5-2.5 3.9-5 4.5-4.5 1-9.5-1-12.5-5.5z"/><path d="M3.5 12 8 8.5v7z"/><circle cx="17.5" cy="11" r="0.6" fill="currentColor" stroke="none"/>',
	axe: '<path d="M6 20 16.5 9.5"/><path d="M16.5 9.5c1.8-1.8 4.5-2.3 6.5-.8-1.3 2.3-3.8 3.3-6.5.8z"/><path d="M13.8 6.8 16.5 9.5"/>',
	pickaxe: '<path d="M5 21 14.5 11.5"/><path d="M14.5 11.5C13 7.5 10.5 5 6.5 3.8c.8 4.5 3.3 7 8 7.5z"/><path d="M14.5 11.5c3.5-1.5 6-4 7-8-4 .8-6.5 3.3-7 8z"/>',
	skewer: '<path d="M4 20 19 5"/><circle cx="14" cy="10" r="2.6"/><circle cx="9" cy="15" r="2.6"/><circle cx="17.5" cy="6.5" r="1.8"/>',
	fishcake: '<rect x="4" y="9" width="16" height="9" rx="4.5"/><path d="M8 12.5h8M9.5 15.5h5"/>',
	necklace: '<path d="M5 4c0 6 3.2 9.5 7 9.5S19 10 19 4"/><circle cx="12" cy="16.5" r="3.2"/><path d="M10.8 15.4a1.6 1.6 0 0 1 2.4 0"/>',
	keychain: '<circle cx="12" cy="6.5" r="2.5"/><path d="M12 9v6"/><path d="M9.5 15.5 12 21l2.5-5.5-2.5-2z"/>',
	mosaic: '<rect x="4" y="4" width="16" height="16" rx="2"/><path d="M12 4v16M4 12h16M8 8l8 8M16 8l-8 8"/>',
	box: '<path d="M4 8.5 12 4l8 4.5v7L12 20l-8-4.5z"/><path d="M4 8.5 12 13l8-4.5M12 13v7"/>',
	jerky: '<path d="M3.5 9.5c4-2.2 10-2.2 14 0l3.5-1.8v10.6l-3.5-1.8c-4 2.2-10 2.2-14 0z"/><path d="M7 11.5v5M11.5 10.8v5.4M16 10.8v5.4"/>',
	coffee: '<path d="M5 9.5h10.5V15a4 4 0 0 1-4 4H9a4 4 0 0 1-4-4z"/><path d="M15.5 10.5h1.8a2.4 2.4 0 0 1 0 4.8h-1.8"/><path d="M8.5 6c0-1 .7-1 .7-2M12 6c0-1 .7-1 .7-2"/>',
	diesel: '<path d="M6 21V5a1.5 1.5 0 0 1 1.5-1.5h6A1.5 1.5 0 0 1 15 5v16"/><path d="M4.5 21h12"/><path d="M15 9h2.5a1.5 1.5 0 0 1 1.5 1.5V17a1.5 1.5 0 0 0 3 0v-6.5L18.5 7"/><path d="M8.5 7.5h4"/>',
	cake: '<path d="M4.5 20.5h15v-5l-7.5-4.5-7.5 4.5z"/><path d="M12 11v9.5"/><circle cx="12" cy="7.5" r="1.8"/><path d="M10.6 7.2a1.4 1.4 0 0 1 2.8 0"/>',
};

export function icon( name, cls = '' ) {

	return wrap( ICONS[ name ] || ICONS.dot, cls );

}

export function itemIcon( name ) {

	return wrap( ITEM_ICONS[ name ] || ITEM_ICONS.box );

}

export function brandMark( cls = '' ) {

	return `<svg class="${ cls }" viewBox="0 0 32 32" aria-hidden="true">
	<defs>
		<linearGradient id="tw-sea" x1="5" y1="4" x2="27" y2="29" gradientUnits="userSpaceOnUse">
			<stop stop-color="#a8fbf1"/><stop offset="1" stop-color="#3fb4d6"/>
		</linearGradient>
		<linearGradient id="tw-sun" x1="12" y1="8" x2="20" y2="18" gradientUnits="userSpaceOnUse">
			<stop stop-color="#ffd8a6"/><stop offset="1" stop-color="#ff9f5a"/>
		</linearGradient>
	</defs>
	<circle cx="16" cy="16" r="14" fill="none" stroke="url(#tw-sea)" stroke-width="1.4" opacity=".65"/>
	<circle cx="16" cy="13" r="4.2" fill="url(#tw-sun)"/>
	<path d="M5.5 18.5c2.1 0 2.9-2.6 5.2-2.6s3.1 2.6 5.3 2.6 3.1-2.6 5.3-2.6 3 2.6 5.2 2.6M8.5 23c1.6 0 2.2-1.8 3.9-1.8s2.3 1.8 3.9 1.8 2.3-1.8 3.9-1.8 2.2 1.8 3.8 1.8" fill="none" stroke="url(#tw-sea)" stroke-width="1.6" stroke-linecap="round"/>
</svg>`;

}
