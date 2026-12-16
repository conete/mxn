//inherit openlayersv2
mxn.register('cartociudad', {	

  Mapstraction: {
		
	init: function(element, api){

		this.layers = {};
		this.defaultBaseMaps = [
				{
					mxnType: mxn.Mapstraction.ROAD,
					providerType: 'mxn.BaseMapProviders.Esri',	//TODO: change to cartociudad
					//http://www.ign.es/wmts/ign-base?layer=IGNBaseTodo&tilematrixset=EPSG%3A3857&Service=WMTS&Request=GetTile&Version=1.0.0&Format=image%2Fjpeg&TileMatrix=5&TileCol=19&TileRow=12
					nativeType: false
				},
				{
					mxnType: mxn.Mapstraction.SATELLITE,
					providerType: 'mxn.BaseMapProviders.Esri.WorldImagery', 	//TODO: change to cartociudad
					//http://www.ign.es/wmts/pnoa-ma?layer=OI.OrthoimageCoverage&tilematrixset=EPSG%3A3857&Service=WMTS&Request=GetTile&Version=1.0.0&Format=image%2Fjpeg&TileMatrix=5&TileCol=14&TileRow=10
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

	
		var me = this;
		var layers = this.layers;		
		var controls;
		var map;
		
		this.maps[api] = new OpenLayers.Map(
		element.id, 
		{
			maxResolution:0.02197265625,
			numZoomLevels:15,
			projection: 'EPSG:4326',
			units: 'dd',
			eventListeners: {
				"moveend": function(e) {me.endPan.fire();},
				"zoomend": function(e) {me.changeZoom.fire();},
				"click" : function(e) {
					var lonlat=this.getLonLatFromViewPortPx(e.xy); 
					me.clickHandler(lonlat.lat, lonlat.lon, me); }
			}
		}
		);
		map = this.maps[api];
		  
		//new: http://www.ign.es/wmts/ign-base?layer=IGNBaseTodo&tilematrixset=EPSG%3A3857&Service=WMTS&Request=GetTile&Version=1.0.0&Format=image%2Fjpeg&TileMatrix=5&TileCol=19&TileRow=12
		//old: http://www.cartociudad.es/visor/wms-c/CARTOCIUDAD/CARTOCIUDAD?LAYERS=Todas&FORMAT=image%2Fpng&SERVICE=WMS&VERSION=1.1.1&REQUEST=GetMap&STYLES=&SRS=EPSG%3A4326&BBOX=0,28.125,5.625,33.75&WIDTH=256&HEIGHT=256
		layers.cartociudad = new OpenLayers.Layer.WMS(
			'Cartociudad IDEE',
			'http://www.cartociudad.es/wms-c/CARTOCIUDAD/CARTOCIUDAD?',
			{
				layers: 'Todas', 
				format: 'image/png'
			}
		);
			
	
		layers.pnoa = new OpenLayers.Layer.WMS(
			'PNOA',
			'http://www.idee.es/wms/PNOA/PNOA?',
			{
				layers: 'pnoa', 
				format: 'image/jpeg'
			}
		);
					  
		map.addLayer(layers.cartociudad);
		map.addLayer(layers.pnoa);

		if (!map.setCenter()) {map.setCenter(new OpenLayers.LonLat(-3.251,40), 0);}
		var onPopupClose = function(evt){
					me.controls.select.unselect(this.feature);
				};
				var onMarkerSelect = function(feature) {
				   if(typeof(feature.mapstraction_marker) === "undefined" ||!feature.mapstraction_marker.infoBubble ){return;}
				   popup = new OpenLayers.Popup.FramedCloud("chicken", 
											feature.geometry.getBounds().getCenterLonLat(),
											null,
											"<div style='font-size:.8em'>"+feature.mapstraction_marker.infoBubble+"</div>",
											null, true, onPopupClose);
				   feature.popup = popup;
				   popup.feature = feature;
				   map.addPopup(popup);
				};
				
				var onMarkerUnselect = function(feature){
					if(typeof(feature.mapstraction_marker) === "undefined" ||!feature.mapstraction_marker.infoBubble ){return;}
					map.removePopup(feature.popup);
					feature.popup.destroy();
					feature.popup = null;
				};
		layers.features = new OpenLayers.Layer.Vector('features');
		map.addLayer(layers.features);
		controls = [];
		controls.draw_point = new OpenLayers.Control.DrawFeature(layers.features, OpenLayers.Handler.Point);
		map.addControl(controls.draw_point);
		controls.draw_point.deactivate();
		controls.draw_linestring = new OpenLayers.Control.DrawFeature(layers.features, OpenLayers.Handler.Path);
		map.addControl(controls.draw_linestring);
		controls.draw_linestring.deactivate();
		controls.draw_polygon = new OpenLayers.Control.DrawFeature(layers.features, OpenLayers.Handler.Polygon);
		map.addControl(controls.draw_polygon);
		controls.draw_polygon.deactivate();
		controls.modify = new OpenLayers.Control.ModifyFeature(layers.features);
		map.addControl(controls.modify);
		controls.modify.deactivate();
		controls.select = new OpenLayers.Control.SelectFeature(this.layers.features,
		  {onSelect:onMarkerSelect, onUnselect:onMarkerUnselect}); 
		map.addControl(controls.select);
		controls.select.activate();
		this.controls = controls;
		this.loaded[api] = true;

	},
	
	setCenterAndZoom : function(point, zoom) { 
		var map = this.maps[this.api];
		var pt = point.toProprietary(this.api);
		var cartzoom = zoom -5 ;		 
		map.setCenter(pt, cartzoom);
	},

	getZoom : function(point, zoom) { 
		var map = this.maps[this.api];			
		return (map.zoom+5);
	},
	
	setZoom : function(zoom) {
		var map = this.maps[this.api];			
		map.zoomTo(zoom-5);				
	}
},

LatLonPoint: {		

	toProprietary : function() {
		var calon =this.lon;
		var calat = this.lat;   
		return new OpenLayers.LonLat(calon, calat);

	},
	fromProprietary : function(googlePoint) {
		var mlon = this.lon;
		var mlat = this.lat;	   
		return new LatLonPoint (mlat, mlon);
	}
},

Marker: {	
},

Polyline: {	

},

TileMap: {
}

});

