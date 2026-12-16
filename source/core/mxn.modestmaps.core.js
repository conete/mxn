/*
 * mxn Modest Maps implementation -- Modest Maps 3.x (2014, unmaintained but still loads).
 * Only the adapter is here: markers, bubbles, lines and controls come from mxn.tileview.core.js (inherited).
 * (The 2016 file, written for the 2.x TemplatedMapProvider API, is in archive/variants/mxn.modestmaps.2016-stub.core.js.)
 */
mxn.register('modestmaps', {

Mapstraction: {

	tileviewCreate: function (element, view, tile) {
		if (typeof MM === 'undefined' || !MM.Map) { throw new Error('modestmaps map script not imported'); }
		var template = function (t) { return t.url.replace('{z}', '{Z}').replace('{x}', '{X}').replace('{y}', '{Y}').replace('{s}', '{S}'); };
		var subs = function (t) { return t.subdomains ? (typeof t.subdomains === 'string' ? t.subdomains.split('') : t.subdomains) : null; };
		var wheel = new MM.MouseWheelHandler(), drag = new MM.DragHandler();
		var layer = new MM.TemplatedLayer(template(tile), subs(tile));
		var map = new MM.Map(element, layer, null, [drag, new MM.DoubleClickHandler(), wheel, new MM.TouchHandler()]);
		map.setZoomRange(0, 19);
		map.setCenterZoom(new MM.Location(view.lat, view.lon), view.zoom);
		return {
			map: map,
			version: function () { return 'Modest Maps 3.x'; },
			getCenter: function () { var c = map.getCenter(); return { lat: c.lat, lon: c.lon }; },
			getZoom: function () { return map.getZoom(); },
			setView: function (lat, lon, zoom) { map.setCenterZoom(new MM.Location(lat, lon), zoom); },
			project: function (lat, lon) { var p = map.locationPoint(new MM.Location(lat, lon)); return { x: p.x, y: p.y }; },
			unproject: function (x, y) { var l = map.pointLocation(new MM.Point(x, y)); return { lat: l.lat, lon: l.lon }; },
			onChange: function (fn) { map.addCallback('drawn', fn); },
			setTiles: function (t) { map.setLayerAt(0, new MM.TemplatedLayer(template(t), subs(t))); },
			setWheel: function (on) { if (on) { wheel.init(map); } else { wheel.remove(); } },
			setDrag: function (on) { if (on) { drag.init(map); } else { drag.remove(); } },
			resize: function (w, h) { map.setSize(new MM.Point(w, h)); }
		};
	}
}

});
