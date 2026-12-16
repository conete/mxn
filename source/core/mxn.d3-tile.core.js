/*
 * mxn d3-tile implementation -- d3 7 + d3-tile 1.0: raster tiles drawn as SVG <image>s, pan/zoom by d3.zoom.
 * Only the adapter is here: markers, bubbles, lines and controls come from mxn.tileview.core.js (inherited).
 * (The 2016 file drew a US-states example from a us.json next to the page: archive/variants/mxn.d3-tile.2016-stub.core.js.)
 */
mxn.register('d3-tile', {

Mapstraction: {

	tileviewCreate: function (element, view, tile) {
		if (typeof d3 === 'undefined' || !d3.tile || !d3.zoom) { throw new Error('d3-tile map script not imported'); }
		var T = mxn.tileview, current = tile, wheelOn = true, dragOn = true;
		var size = function () { return [element.clientWidth || 600, element.clientHeight || 400]; };
		var svg = d3.select(element).append('svg').attr('width', '100%').attr('height', '100%')
			.style('position', 'absolute').style('left', 0).style('top', 0);
		var g = svg.append('g');
		var tiler = d3.tile().tileSize(256).clampX(false);
		var transform = d3.zoomIdentity, listeners = [];
		var render = function () {
			var s = size();
			tiler.extent([[0, 0], s]);
			var tiles = tiler(transform), k = tiles.scale, tr = tiles.translate;
			g.selectAll('image').data(tiles, function (d) { return d.join(','); }).join('image')
				.attr('href', function (d) { var w = d3.tileWrap(d); return T.url(current, w[2], w[0], w[1]); })
				.attr('x', function (d) { return Math.round((d[0] + tr[0]) * k); })
				.attr('y', function (d) { return Math.round((d[1] + tr[1]) * k); })
				.attr('width', k + 0.5).attr('height', k + 0.5);
			listeners.forEach(function (f) { f(); });
		};
		var zoom = d3.zoom().scaleExtent([256, 256 * Math.pow(2, 19)])
			.filter(function (event) {
				if (event.button) { return false; }
				if (event.type === 'wheel') { return wheelOn; }
				return event.type === 'dblclick' || dragOn;
			})
			.on('zoom', function (event) { transform = event.transform; render(); });
		svg.call(zoom);
		var setView = function (lat, lon, z) {
			var s = size(), k = 256 * Math.pow(2, z);
			svg.call(zoom.transform, d3.zoomIdentity.translate(s[0] / 2 - k * (T.x(lon) - 0.5), s[1] / 2 - k * (T.y(lat) - 0.5)).scale(k));
		};
		var unproject = function (x, y) {
			return { lat: T.lat((y - transform.y) / transform.k + 0.5), lon: T.lon((x - transform.x) / transform.k + 0.5) };
		};
		setView(view.lat, view.lon, view.zoom);
		return {
			map: { svg: svg.node(), zoom: zoom },
			version: function () { return 'd3 ' + d3.version + ' + d3-tile'; },
			getCenter: function () { var s = size(); return unproject(s[0] / 2, s[1] / 2); },
			getZoom: function () { return Math.log(transform.k / 256) / Math.LN2; },
			setView: setView,
			project: function (lat, lon) { return { x: transform.x + transform.k * (T.x(lon) - 0.5), y: transform.y + transform.k * (T.y(lat) - 0.5) }; },
			unproject: unproject,
			onChange: function (fn) { listeners.push(fn); },
			setTiles: function (t) { current = t; g.selectAll('image').remove(); render(); },
			setWheel: function (on) { wheelOn = on; },
			setDrag: function (on) { dragOn = on; },
			resize: function () { render(); }
		};
	}
}

});
