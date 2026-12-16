mxn.register('osmbuildings.glmap', {	

	Mapstraction: {
	
		init: function(element, api){
			// must use <meta name="referrer" content="no-referrer" /> in HTML
			var self = this;
			
			/*if (typeof jump === 'undefined') {
				throw new Error(api + ' map script not imported');
			}*/


			this.controls = {
				pan: null,
				zoom: null,
				overview: null,
				scale: null,
				map_type: null
			};
			
			/*
			this.layers = {};
			this.overlays = {};
			*/
			//TODO: add the proper maps
			this.currentMapType = mxn.Mapstraction.ROAD;
			this.defaultBaseMaps = [
				{
					mxnType: mxn.Mapstraction.ROAD,
					providerType: 'mxn.BaseMapProviders.Esri',
					nativeType: false
				},
				{
					mxnType: mxn.Mapstraction.SATELLITE,
					providerType: 'mxn.BaseMapProviders.Esri.WorldImagery',
					nativeType: false
				},
				{
					mxnType: mxn.Mapstraction.HYBRID,
					providerType: 'mxn.BaseMapProviders.Esri.WorldTopoMap',
					nativeType: false
				},
				{
					mxnType: mxn.Mapstraction.PHYSICAL,
					providerType: 'mxn.BaseMapProviders.Esri.WorldPhysical',
					nativeType: false
				}
			];			
			
			//this.initBaseMaps();			
			
			  var map = new GLMap(element.id, {
				position: { latitude:52.52000, longitude:13.41000 },
				zoom: 16,
				minZoom: 12,
				maxZoom: 20,
				state: true // stores map position/rotation in url
			  });
			  this.maps[api] = map;

			  var osmb = new OSMBuildings({
				baseURL: './OSMBuildings',
				minZoom: 15,
				maxZoom: 22,
				attribution: '© 3D <a href="http://osmbuildings.org/copyright/">OSM Buildings</a>'
			  }).addTo(map);

			  osmb.addMapTiles(
				'http://{s}.tiles.mapbox.com/v3/osmbuildings.kbpalbpk/{z}/{x}/{y}.png',
				{
				  attribution: '© Data <a href="http://openstreetmap.org/copyright/">OpenStreetMap</a> · © Map <a href="http://mapbox.com">MapBox</a>'
				}
			  );

			  osmb.addGeoJSONTiles('http://{s}.data.osmbuildings.org/0.2/uejws863/tile/{z}/{x}/{y}.json');

			  //***************************************************************************

			  map.on('pointermove', function(e) {
				var id = osmb.getTarget(e.x, e.y);
				if (id) {
				  document.body.style.cursor = 'pointer';
				  osmb.highlight(id, '#f08000');
				} else {
				  document.body.style.cursor = 'default';
				  osmb.highlight(null);
				}
			  });

		
			
			this.layers = {};		

			this.loaded[api] = true;
			
		},
	
	disableScrollWheelZoom: function () {
		//this.controls.navigation.disableZoomWheel();
	},

	enableDragging: function () {
		//this.controls.navigation.activate();
	},
	
	enableDoubleClickZoom: function () {
		//null function as this is handled by checking the options in the event handler
	},
	

},

LatLonPoint: {		

},

Marker: {	
},

Polyline: {	

},

TileMap: {
}

});