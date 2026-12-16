mxn.register('jhere', {	

	Mapstraction: {
	
		init: function(element, api){
			// must use <meta name="referrer" content="no-referrer" /> in HTML
			var self = this;
			
			/*if (typeof jHERE === 'undefined') {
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
			var map;	
			$(function() {				
				//var map = this.maps[api] = 
				$('#'+element.id).jHERE({
					enable: ['behavior', 'contextmenu'],
					center: [41.77, -87.51],
					zoom: 8,
					type: 'satellite'
				});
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