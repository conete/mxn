mxn.register('osmbuildings.leaflet', {	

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

			var map = new L.Map('map');
			map.setView([52.52111, 13.40988], 16, false);
			new L.TileLayer('https://{s}.tiles.mapbox.com/v3/osmbuildings.kbpalbpk/{z}/{x}/{y}.png', {
			  attribution: 'Map tiles &copy; <a href="http://mapbox.com">MapBox</a>',
			  maxZoom: 18,
			  maxNativeZoom: 20
			}).addTo(map);

			var osmb = new OSMBuildings(map).load();

			this.maps[api] = map;
			this.layers = {};		
			this.loaded[api] = true;
			
		}	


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