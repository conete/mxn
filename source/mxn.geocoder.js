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
 * Geocoder instantiates a geocoder with some API choice
 * @name mxn.Geocoder
 * @constructor
 * @param {String} api The API to use
 * @param {Function} callback The function to call when a geocode request returns (function(waypoint))
 * @param {Function} error_callback The optional function to call when a geocode request fails
 * @exports Geocoder as mxn.Geocoder
 */
var Geocoder = mxn.Geocoder = function (api, callback, error_callback, row_limit) {
	this.api = api;
	this.geocoders = {};
	this.callback = callback;
	this.error_callback = error_callback || function(){};
	  
	// set up our invoker for calling API methods
	this.invoker = new mxn.Invoker(this, 'Geocoder', function(){ return this.api; });
	init.apply(this);
};

mxn.addProxyMethods(Geocoder, [
	'geocode_callback'
]);

/**
* Geocodes the provided address.
* @name mxn.Geocoder#geocode
* @function
* @param {Object} address Address hash, keys are: street, locality, region, country.
* @param {Int} Row_Limit to limit returned results, defaults to 1 to support previous Mapstraction 2.0 API definition.
*/
Geocoder.prototype.geocode = function(address, row_limit) {
	row_limit = row_limit || 1; //default to 1 result
	this.invoker.go('geocode', [address, row_limit]);
};

/**
 * Change the geocoding API in use
 * @name mxn.Geocoder#swap
 * @param {String} api The API to swap to
 */
Geocoder.prototype.swap = function(api) {
	if (this.api == api) { return; }

	this.api = api;
	if (!this.geocoders.hasOwnProperty(this.api)) {
		init.apply(this);
	}
};

})();
/*
 * ------------------------------------------------------------------------------------------------------------
 * mxn.services.geocode -- the geocoding web services the 2026 implementations use, one adapter per vendor.
 * Each returns Promise<[{ point: mxn.LatLonPoint, label, street, locality, region, country, postcode, bbox }]>.
 * Which one a map may use is decided by its provider file (geocoder/mxn.<impl>.geocoder.js), following each
 * vendor's terms: results of Google/Esri/HERE/Mapbox/Azure geocoders are shown on their own maps only
 * (docs/LICENSING.md); open-data maps use Nominatim (OpenStreetMap, max 1 request/second, no bulk use).
 * query: a string, an address object {street, locality, region, country} or an mxn.LatLonPoint (reverse geocoding).
 * ------------------------------------------------------------------------------------------------------------
 */
(function () {

function text(q) {
	if (typeof q === 'string') { return q; }
	return [q.street, q.locality, q.region, q.postcode, q.country].filter(Boolean).join(', ');
}
function isPoint(q) { return q && typeof q === 'object' && typeof q.lat === 'number' && typeof q.lon === 'number'; }
function json(url, opts) {
	return fetch(url, opts).then(function (r) { if (!r.ok) { throw new Error('HTTP ' + r.status); } return r.json(); });
}
function place(lat, lon, label, extra) {
	return mxn.util.merge({ point: new mxn.LatLonPoint(Number(lat), Number(lon)), label: label || '' }, extra || {});
}

var G = {
	/** OpenStreetMap Nominatim (open-data maps) */
	nominatim: function (q, limit) {
		var lang = (typeof navigator !== 'undefined' && navigator.language) || 'en';
		var url = isPoint(q) ?
			'https://nominatim.openstreetmap.org/reverse?format=jsonv2&addressdetails=1&lat=' + q.lat + '&lon=' + q.lon :
			'https://nominatim.openstreetmap.org/search?format=jsonv2&addressdetails=1&limit=' + (limit || 5) + '&q=' + encodeURIComponent(text(q));
		return json(url, { headers: { 'Accept-Language': lang } }).then(function (r) {
			return [].concat(r || []).filter(function (x) { return x && x.lat; }).map(function (x) {
				var a = x.address || {};
				return place(x.lat, x.lon, x.display_name, { street: [a.house_number, a.road].filter(Boolean).join(' '), locality: a.city || a.town || a.village || a.suburb,
					region: a.state, country: a.country, postcode: a.postcode, bbox: x.boundingbox ? x.boundingbox.map(Number) : null });
			});
		});
	},

	/** ArcGIS World Geocoding Service (ArcGIS maps; key optional for non-stored lookups) */
	esri: function (q, limit) {
		var key = mxn.keys.get('esri');
		var base = mxn.config.esriGeocoder || 'https://geocode.arcgis.com/arcgis/rest/services/World/GeocodeServer';
		var tok = key ? '&token=' + encodeURIComponent(key) : '';
		if (isPoint(q)) {
			return json(base + '/reverseGeocode?f=json&location=' + q.lon + ',' + q.lat + tok).then(function (r) {
				if (!r.address) { return []; }
				var a = r.address;
				return [place(r.location.y, r.location.x, a.LongLabel || a.Match_addr, { street: a.Address, locality: a.City, region: a.Region, country: a.CountryCode, postcode: a.Postal })];
			});
		}
		return json(base + '/findAddressCandidates?f=json&outSR=4326&outFields=City,Region,Country,Postal,StAddr&maxLocations=' + (limit || 5) + '&SingleLine=' + encodeURIComponent(text(q)) + tok)
			.then(function (r) {
				if (r.error) { throw new Error('ArcGIS geocoder: ' + r.error.message); }
				return (r.candidates || []).map(function (c) {
					var e = c.extent, a = c.attributes || {};
					return place(c.location.y, c.location.x, c.address, { street: a.StAddr, locality: a.City, region: a.Region, country: a.Country, postcode: a.Postal,
						score: c.score, bbox: e ? [e.ymin, e.ymax, e.xmin, e.xmax] : null });
				});
			});
	},

	/** Azure Maps search (Azure maps) */
	azure: function (q, limit) {
		var key = '&subscription-key=' + encodeURIComponent(mxn.keys.get('azure'));
		var url = isPoint(q) ? 'https://atlas.microsoft.com/search/address/reverse/json?api-version=1.0&query=' + q.lat + ',' + q.lon + key :
			'https://atlas.microsoft.com/search/address/json?api-version=1.0&limit=' + (limit || 5) + '&query=' + encodeURIComponent(text(q)) + key;
		return json(url).then(function (r) {
			return (r.results || r.addresses || []).map(function (x) {
				var a = x.address || {}, p = x.position, lat = typeof p === 'string' ? p.split(',')[0] : p.lat, lon = typeof p === 'string' ? p.split(',')[1] : p.lon;
				var v = x.viewport;
				return place(lat, lon, a.freeformAddress, { street: a.streetNameAndNumber, locality: a.municipality, region: a.countrySubdivision, country: a.country, postcode: a.postalCode,
					bbox: v ? [v.btmRightPoint.lat, v.topLeftPoint.lat, v.topLeftPoint.lon, v.btmRightPoint.lon] : null });
			});
		});
	},

	/** HERE Geocoding & Search v7 (HERE maps) */
	here: function (q, limit) {
		var key = '&apiKey=' + encodeURIComponent(mxn.keys.get('here'));
		var url = isPoint(q) ? 'https://revgeocode.search.hereapi.com/v1/revgeocode?at=' + q.lat + ',' + q.lon + key :
			'https://geocode.search.hereapi.com/v1/geocode?limit=' + (limit || 5) + '&q=' + encodeURIComponent(text(q)) + key;
		return json(url).then(function (r) {
			return (r.items || []).map(function (x) {
				var a = x.address || {}, b = x.mapView;
				return place(x.position.lat, x.position.lng, x.title, { street: [a.houseNumber, a.street].filter(Boolean).join(' '), locality: a.city, region: a.state, country: a.countryName,
					postcode: a.postalCode, bbox: b ? [b.south, b.north, b.west, b.east] : null });
			});
		});
	},

	/** Mapbox Geocoding v6 (Mapbox maps) */
	mapbox: function (q, limit) {
		var key = '&access_token=' + encodeURIComponent(mxn.keys.get('mapbox'));
		var url = isPoint(q) ? 'https://api.mapbox.com/search/geocode/v6/reverse?longitude=' + q.lon + '&latitude=' + q.lat + key :
			'https://api.mapbox.com/search/geocode/v6/forward?limit=' + (limit || 5) + '&q=' + encodeURIComponent(text(q)) + key;
		return json(url).then(function (r) {
			return (r.features || []).map(function (f) {
				var p = f.properties || {}, c = p.context || {}, b = p.bbox;
				return place(f.geometry.coordinates[1], f.geometry.coordinates[0], p.full_address || p.name, { street: c.address && c.address.name, locality: c.place && c.place.name,
					region: c.region && c.region.name, country: c.country && c.country.name, postcode: c.postcode && c.postcode.name, bbox: b ? [b[1], b[3], b[0], b[2]] : null });
			});
		});
	},

	/** MapTiler Geocoding (MapTiler maps) */
	maptiler: function (q, limit) {
		var key = 'key=' + encodeURIComponent(mxn.keys.get('maptiler'));
		var url = 'https://api.maptiler.com/geocoding/' + (isPoint(q) ? q.lon + ',' + q.lat : encodeURIComponent(text(q))) + '.json?limit=' + (limit || 5) + '&' + key;
		return json(url).then(function (r) {
			return (r.features || []).map(function (f) {
				var b = f.bbox;
				return place(f.center[1], f.center[0], f.place_name, { bbox: b ? [b[1], b[3], b[0], b[2]] : null });
			});
		});
	},

	/** TomTom Search (TomTom maps) */
	tomtom: function (q, limit) {
		var key = 'key=' + encodeURIComponent(mxn.keys.get('tomtom'));
		var url = isPoint(q) ? 'https://api.tomtom.com/search/2/reverseGeocode/' + q.lat + ',' + q.lon + '.json?' + key :
			'https://api.tomtom.com/search/2/geocode/' + encodeURIComponent(text(q)) + '.json?limit=' + (limit || 5) + '&' + key;
		return json(url).then(function (r) {
			return (r.results || r.addresses || []).map(function (x) {
				var a = x.address || {}, p = x.position, lat = typeof p === 'string' ? p.split(',')[0] : p.lat, lon = typeof p === 'string' ? p.split(',')[1] : p.lon;
				return place(lat, lon, a.freeformAddress, { street: a.streetNameAndNumber, locality: a.municipality, region: a.countrySubdivision, country: a.country, postcode: a.postalCode });
			});
		});
	},

	/** OneMap search (Singapore; OneMap maps) */
	onemap: function (q, limit) {
		// OneMap search needs an access token (Authorization header) since 2024; without one, use Nominatim
		var token = mxn.keys.get('onemap');
		if (isPoint(q) || !token) { return G.nominatim(q, limit); }
		return json('https://www.onemap.gov.sg/api/common/elastic/search?returnGeom=Y&getAddrDetails=Y&pageNum=1&searchVal=' + encodeURIComponent(text(q)),
			{ headers: { Authorization: token } }).then(function (r) {
			return (r.results || []).slice(0, limit || 5).map(function (x) {
				return place(x.LATITUDE, x.LONGITUDE, x.ADDRESS || x.SEARCHVAL, { street: [x.BLK_NO, x.ROAD_NAME].filter(Boolean).join(' '), country: 'Singapore', postcode: x.POSTAL });
			});
		});
	},

	/** Apple MapKit JS geocoder (Apple maps) */
	mapkit: function (q, limit) {
		return new Promise(function (resolve, reject) {
			var g = new mapkit.Geocoder({ language: (typeof navigator !== 'undefined' && navigator.language) || 'en-US' });
			var done = function (err, data) {
				if (err) { return reject(err); }
				resolve((data.results || []).slice(0, limit || 5).map(function (x) {
					return place(x.coordinate.latitude, x.coordinate.longitude, x.formattedAddress || x.name, { locality: x.locality, region: x.administrativeArea, country: x.country, postcode: x.postCode });
				}));
			};
			if (isPoint(q)) { g.reverseLookup(new mapkit.Coordinate(q.lat, q.lon), done); } else { g.lookup(text(q), done); }
		});
	}
};

mxn.services = mxn.services || {};
mxn.services.geocode = G;

/**
 * Builds a Geocoder implementation that uses one of the services above; pick(api) chooses the service for a map api.
 * Used by the per-provider files in geocoder/.
 */
mxn.services.geocoderImpl = function (pick) {
	return {
		init: function () { this.geocoders[this.api] = pick(this.api); },
		geocode: function (query, rowlimit) {
			var me = this, svc = G[this.geocoders[this.api]];
			if (!svc) { return this.error_callback('No geocoding service for ' + this.api); }
			svc(query, rowlimit || 1).then(function (places) { me.geocode_callback(places, rowlimit); }, function (e) { me.error_callback(e.message || String(e)); });
		},
		geocode_callback: function (places, rowlimit) {
			if (!places.length) { return this.error_callback('ZERO_RESULTS'); }
			this.callback(places.slice(0, rowlimit || 1));
		}
	};
};

})();
