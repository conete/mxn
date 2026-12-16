/*
 * mxn Polymaps implementation -- Polymaps 2.5 (SVG tiles, 2011, unmaintained but still loads).
 * Only the adapter is here: markers, bubbles, lines and controls come from mxn.tileview.core.js (inherited).
 * (The 2016 file was an unfinished copy of another engine: archive/variants/mxn.polymaps.2016-stub.core.js.)
 */
mxn.register('polymaps', {

Mapstraction: {

	tileviewCreate: function (element, view, tile) {
		if (typeof org === 'undefined' || !org.polymaps) { throw new Error('polymaps map script not imported'); }
		var po = org.polymaps;
		var svg = po.svg('svg');
		svg.setAttribute('width', '100%');
		svg.setAttribute('height', '100%');
		svg.style.position = 'absolute';
		svg.style.left = '0';
		svg.style.top = '0';
		element.appendChild(svg);
		var images = function (t) {
			var hosts = t.subdomains ? (typeof t.subdomains === 'string' ? t.subdomains.split('') : t.subdomains) : [''];
			return po.image().url(po.url(t.url.replace('{s}', '{S}').replace('{z}', '{Z}').replace('{x}', '{X}').replace('{y}', '{Y}')).hosts(hosts));
		};
		var base = images(tile), drag = po.drag(), wheel = po.wheel().smooth(false);
		var map = po.map().container(svg).zoomRange([0, 19]).add(base).add(drag).add(wheel).add(po.dblclick()).add(po.arrow());
		map.center({ lat: view.lat, lon: view.lon }).zoom(view.zoom);
		return {
			map: map,
			version: function () { return 'Polymaps ' + (po.version || '2.5'); },
			getCenter: function () { var c = map.center(); return { lat: c.lat, lon: c.lon }; },
			getZoom: function () { return map.zoom(); },
			setView: function (lat, lon, zoom) { map.zoom(zoom).center({ lat: lat, lon: lon }); },
			project: function (lat, lon) { var p = map.locationPoint({ lat: lat, lon: lon }); return { x: p.x, y: p.y }; },
			unproject: function (x, y) { var l = map.pointLocation({ x: x, y: y }); return { lat: l.lat, lon: l.lon }; },
			onChange: function (fn) { map.on('move', fn); map.on('resize', fn); },
			setTiles: function (t) { map.remove(base); base = images(t); map.add(base); },
			setWheel: function (on) { if (on) { map.add(wheel); } else { map.remove(wheel); } },
			setDrag: function (on) { if (on) { map.add(drag); } else { map.remove(drag); } },
			resize: function () { map.resize(); }
		};
	}
}

});
