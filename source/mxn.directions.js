(function(){

	/**
	 * Initialise our provider. This function should only be called 
	 * from within mapstraction code, not exposed as part of the API.
	 * @private
	 */
	var init = function() {
		this.invoker.go('init');
	};

	/**
	 * @name mxn.Directions
	 * @constructor
	 * @param {String} api The API to use
	 * @param {Function} callback The function to call when a route request returns: function({ polyline{}, directions[], distance(meters), duration(seconds)})
	 * @param {Function} error_callback The optional function to call when a route request fails
	 * @exports Directions as mxn.Directions
	 */
	var Directions = mxn.Directions = function (api, callback, error_callback) {
		this.routers = {};
		this.api = api;
		this.callback = callback;
		this.error_callback = error_callback || function() {};
		  
		// set up our invoker for calling API methods
		this.invoker = new mxn.Invoker(this, 'Directions', function(){ return this.api; });
		init.apply(this);
	};

	mxn.addProxyMethods(Directions, [
		
		/**
		 * Gets a route between two textual points.
		 * @name mxn.Routing#getRouteFromQuery
		 * @function
		 * @param {String} origin: origin of route
		 * @param {String} destination: destination of route
		 */
		'getRouteFromQuery',
		
		/**
		 * Gets a route between multiple waypoints.
		 * @name mxn.Routing#getRouteFromWayPoints
		 * @function
		 * @param {Array} wayPoints: list of locations to route between, must be >= 2
		 */
		'getRouteFromWayPoints',
		
		'getRoute_callback',

	]);

	/**
	 * Change the directions API in use
	 * @name mxn.Directions#swap
	 * @param {String} api The API to swap to
	 */
	Directions.prototype.swap = function(api) {
		if (this.api == api) { return; }

		this.api = api;
		if (!this.routers.hasOwnProperty(this.api)) {
			init.apply(this);
		}
	};

})();
/*
 * ------------------------------------------------------------------------------------------------------------
 * mxn.services.route -- routing web services used by the 2026 implementations, one adapter per vendor.
 * route(waypoints[mxn.LatLonPoint], {mode: 'driving'|'walking'|'cycling'}) ->
 *   Promise<{ polyline: mxn.Polyline, points: [[lon,lat]...], directions: [{instruction, distance, duration}], distance (m), duration (s) }>
 * The provider files (route/mxn.<impl>.directions.js) pick the service each map's terms allow. OSRM's public demo
 * server (router.project-osrm.org) is for light, non-commercial use; host OSRM/Valhalla/GraphHopper for production.
 * ------------------------------------------------------------------------------------------------------------
 */
(function () {

function json(url, opts) {
	return fetch(url, opts).then(function (r) { if (!r.ok) { throw new Error('HTTP ' + r.status); } return r.json(); });
}

function result(points, steps, distance, duration) {
	var pl = new mxn.Polyline(points.map(function (c) { return new mxn.LatLonPoint(c[1], c[0]); }));
	pl.setColor('#2563eb');
	pl.setWidth(5);
	return { polyline: pl, points: points, directions: steps, distance: distance, duration: duration };
}

/** HERE flexible polyline decoder (https://github.com/heremaps/flexible-polyline, MIT) -- [[lon, lat], ...] */
function decodeFlexible(str) {
	var TABLE = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
	var vals = [], cur = 0, shift = 0;
	for (var i = 0; i < str.length; i++) {
		var v = TABLE.indexOf(str[i]);
		cur |= (v & 31) << shift;
		if (v & 32) { shift += 5; } else { vals.push(cur); cur = 0; shift = 0; }
	}
	var unzig = function (n) { return (n & 1) ? -((n + 1) / 2) : n / 2; };
	var header = vals[1];
	var precision = Math.pow(10, header & 15);
	var thirdDim = (header >> 4) & 7;
	var out = [], lat = 0, lng = 0;
	for (var k = 2; k < vals.length;) {
		lat += unzig(vals[k++]);
		lng += unzig(vals[k++]);
		if (thirdDim) { k++; }
		out.push([lng / precision, lat / precision]);
	}
	return out;
}

var R = {
	/** OSRM (OpenStreetMap routing) -- open-data maps */
	osrm: function (wps, o) {
		var profile = { walking: 'foot', cycling: 'bike' }[o.mode] || 'driving';
		var base = mxn.config.osrm || 'https://router.project-osrm.org';
		var coords = wps.map(function (p) { return p.lon + ',' + p.lat; }).join(';');
		return json(base + '/route/v1/' + profile + '/' + coords + '?overview=full&geometries=geojson&steps=true').then(function (r) {
			if (r.code !== 'Ok' || !r.routes.length) { throw new Error('OSRM: ' + (r.message || r.code)); }
			var rt = r.routes[0], steps = [];
			rt.legs.forEach(function (leg) {
				leg.steps.forEach(function (s) {
					var m = s.maneuver || {};
					steps.push({ instruction: [m.type, m.modifier, s.name ? 'onto ' + s.name : ''].filter(Boolean).join(' '), distance: s.distance, duration: s.duration });
				});
			});
			return result(rt.geometry.coordinates, steps, rt.distance, rt.duration);
		});
	},

	/** ArcGIS routing service (ArcGIS maps; needs an ArcGIS API key) */
	esri: function (wps, o) {
		var key = mxn.keys.get('esri');
		if (!key) { return Promise.reject(mxn.ProviderError('ArcGIS routing needs an ArcGIS API key (mxn.keys.set("esri", ...))', 'key')); }
		var stops = wps.map(function (p) { return p.lon + ',' + p.lat; }).join(';');
		var url = (mxn.config.esriRoute || 'https://route-api.arcgis.com/arcgis/rest/services/World/Route/NAServer/Route_World') +
			'/solve?f=json&returnDirections=true&directionsLengthUnits=esriNAUMeters&outSR=4326&stops=' + encodeURIComponent(stops) + '&token=' + encodeURIComponent(key);
		return json(url).then(function (r) {
			if (r.error) { throw new Error('ArcGIS routing: ' + r.error.message); }
			var f = r.routes.features[0];
			var pts = [].concat.apply([], f.geometry.paths);
			var d = (r.directions && r.directions[0]) || { features: [], summary: {} };
			var steps = d.features.map(function (x) { return { instruction: x.attributes.text, distance: x.attributes.length, duration: x.attributes.time * 60 }; });
			return result(pts, steps, d.summary.totalLength || f.attributes.Total_Kilometers * 1000, (d.summary.totalTime || f.attributes.Total_TravelTime) * 60);
		});
	},

	/** Azure Maps route directions */
	azure: function (wps, o) {
		var mode = { walking: 'pedestrian', cycling: 'bicycle' }[o.mode] || 'car';
		var q = wps.map(function (p) { return p.lat + ',' + p.lon; }).join(':');
		return json('https://atlas.microsoft.com/route/directions/json?api-version=1.0&instructionsType=text&travelMode=' + mode + '&query=' + q +
			'&subscription-key=' + encodeURIComponent(mxn.keys.get('azure'))).then(function (r) {
			var rt = r.routes[0], pts = [];
			rt.legs.forEach(function (l) { l.points.forEach(function (p) { pts.push([p.longitude, p.latitude]); }); });
			var steps = ((rt.guidance && rt.guidance.instructions) || []).map(function (x) { return { instruction: x.message, distance: x.routeOffsetInMeters, duration: x.travelTimeInSeconds }; });
			return result(pts, steps, rt.summary.lengthInMeters, rt.summary.travelTimeInSeconds);
		});
	},

	/** HERE Routing v8 */
	here: function (wps, o) {
		var mode = { walking: 'pedestrian', cycling: 'bicycle' }[o.mode] || 'car';
		var via = wps.slice(1, -1).map(function (p) { return '&via=' + p.lat + ',' + p.lon; }).join('');
		var a = wps[0], b = wps[wps.length - 1];
		return json('https://router.hereapi.com/v8/routes?transportMode=' + mode + '&origin=' + a.lat + ',' + a.lon + '&destination=' + b.lat + ',' + b.lon + via +
			'&return=polyline,summary,actions,instructions&apiKey=' + encodeURIComponent(mxn.keys.get('here'))).then(function (r) {
			var pts = [], steps = [], dist = 0, dur = 0;
			r.routes[0].sections.forEach(function (s) {
				pts = pts.concat(decodeFlexible(s.polyline));
				dist += s.summary.length; dur += s.summary.duration;
				(s.actions || []).forEach(function (x) { steps.push({ instruction: x.instruction, distance: x.length, duration: x.duration }); });
			});
			return result(pts, steps, dist, dur);
		});
	},

	/** Mapbox Directions */
	mapbox: function (wps, o) {
		var profile = { walking: 'walking', cycling: 'cycling' }[o.mode] || 'driving';
		var coords = wps.map(function (p) { return p.lon + ',' + p.lat; }).join(';');
		return json('https://api.mapbox.com/directions/v5/mapbox/' + profile + '/' + coords + '?geometries=geojson&steps=true&overview=full&access_token=' +
			encodeURIComponent(mxn.keys.get('mapbox'))).then(function (r) {
			var rt = r.routes[0], steps = [];
			rt.legs.forEach(function (l) { l.steps.forEach(function (s) { steps.push({ instruction: s.maneuver.instruction, distance: s.distance, duration: s.duration }); }); });
			return result(rt.geometry.coordinates, steps, rt.distance, rt.duration);
		});
	},

	/** TomTom Routing */
	tomtom: function (wps, o) {
		var mode = { walking: 'pedestrian', cycling: 'bicycle' }[o.mode] || 'car';
		var q = wps.map(function (p) { return p.lat + ',' + p.lon; }).join(':');
		return json('https://api.tomtom.com/routing/1/calculateRoute/' + q + '/json?instructionsType=text&travelMode=' + mode + '&key=' + encodeURIComponent(mxn.keys.get('tomtom'))).then(function (r) {
			var rt = r.routes[0], pts = [];
			rt.legs.forEach(function (l) { l.points.forEach(function (p) { pts.push([p.longitude, p.latitude]); }); });
			var steps = ((rt.guidance && rt.guidance.instructions) || []).map(function (x) { return { instruction: x.message, distance: x.routeOffsetInMeters, duration: x.travelTimeInSeconds }; });
			return result(pts, steps, rt.summary.lengthInMeters, rt.summary.travelTimeInSeconds);
		});
	},

	/** Google Directions (Google maps; the 2014 googlev3 Directions file wraps the same service) */
	google: function (wps, o) {
		return new google.maps.DirectionsService().route({
			origin: { lat: wps[0].lat, lng: wps[0].lon },
			destination: { lat: wps[wps.length - 1].lat, lng: wps[wps.length - 1].lon },
			waypoints: wps.slice(1, -1).map(function (p) { return { location: { lat: p.lat, lng: p.lon }, stopover: false }; }),
			travelMode: { walking: 'WALKING', cycling: 'BICYCLING' }[o.mode] || 'DRIVING'
		}).then(function (r) {
			var rt = r.routes[0], steps = [], dist = 0, dur = 0;
			rt.legs.forEach(function (l) {
				dist += l.distance.value; dur += l.duration.value;
				l.steps.forEach(function (s) { steps.push({ instruction: s.instructions.replace(/<[^>]+>/g, ''), distance: s.distance.value, duration: s.duration.value }); });
			});
			return result(rt.overview_path.map(function (p) { return [p.lng(), p.lat()]; }), steps, dist, dur);
		});
	},

	/** Apple MapKit JS directions */
	mapkit: function (wps, o) {
		return new Promise(function (resolve, reject) {
			new mapkit.Directions().route({
				origin: new mapkit.Coordinate(wps[0].lat, wps[0].lon),
				destination: new mapkit.Coordinate(wps[wps.length - 1].lat, wps[wps.length - 1].lon),
				transportType: o.mode === 'walking' ? mapkit.Directions.Transport.Walking : mapkit.Directions.Transport.Automobile
			}, function (err, data) {
				if (err) { return reject(err); }
				var rt = data.routes[0];
				var pts = rt.polyline.points.map(function (c) { return [c.longitude, c.latitude]; });
				resolve(result(pts, (rt.steps || []).map(function (s) { return { instruction: s.instructions, distance: s.distance, duration: null }; }), rt.distance, rt.expectedTravelTime));
			});
		});
	}
};

mxn.services = mxn.services || {};
mxn.services.route = R;
/** builds the route result shape from [[lon, lat]] points (used by the SDK-based routers in route/) */
mxn.services.routeResult = result;
mxn.services.decodeFlexiblePolyline = decodeFlexible;

/**
 * Builds a Directions implementation that uses one of the services above (pick(api) -> service name).
 * Used by the per-provider files in route/. Queries (text) are geocoded first with mxn.services.geocode.
 */
mxn.services.directionsImpl = function (pick, geocoderPick) {
	return {
		init: function () { this.routers[this.api] = pick(this.api); },
		getRouteFromWayPoints: function (wayPoints, opts) {
			var me = this, svc = R[this.routers[this.api]];
			if (!svc) { return this.error_callback('No routing service for ' + this.api); }
			svc(wayPoints, opts || {}).then(function (r) { me.getRoute_callback(r); }, function (e) { me.error_callback(e.message || String(e)); });
		},
		getRouteFromQuery: function (origin, destination, opts) {
			var me = this, g = mxn.services.geocode && mxn.services.geocode[(geocoderPick || function () { return 'nominatim'; })(this.api)];
			if (!g) { return this.error_callback('Load the geocoder module to route between place names'); }
			Promise.all([g(origin, 1), g(destination, 1)]).then(function (res) {
				if (!res[0].length || !res[1].length) { throw new Error('Could not find ' + (!res[0].length ? origin : destination)); }
				me.getRouteFromWayPoints([res[0][0].point, res[1][0].point], opts);
			})['catch'](function (e) { me.error_callback(e.message || String(e)); });
		},
		getRoute_callback: function (route) { this.callback(route); }
	};
};

})();
