mxn.register('wikiminiatlas', {	

  Mapstraction: {
		
	init: function(element, api){

		/*if (typeof Melown === 'undefined') {
			throw new Error(api + ' map script not imported');
		}*/
			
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
			
		  $(function(){
			
			var divMap = document.getElementById(element.id);
			var width = divMap.clientWidth;
			var height = divMap.clientHeight;

			divMap.innerHTML = '<iframe id="wikiFrame" scrolling="no" frameborder="0" width="'+width+'" height="'+height+'" '+
				'src="https://wma.wmflabs.org/iframe_dev.html?wma=40.7125_-74.015556_'+width+'_'+height+'_commons_14_en&globe=Earth&lang=en" '+
				'style="width:'+width+'px; '+height+':600px; border: 1px solid gray; padding: 0px; margin: 0px; resize: both">\
				<div id="wma_widget">\
				<img id="wmaspinner" src="//upload.wikimedia.org/wikipedia/commons/4/42/Loading.gif">\
			  </div>\
			</iframe>';
									 
			//https://meta.wikimedia.org/wiki/WikiMiniAtlas/API		 init, mw not defined
								
			var mapIni = wikiminiatlasInstall.bind();
			try{			
				mapIni.wma_gx = 103.33;
				mapIni.wma_gy = 1.33;				
				//console.log(mapIni.moveWikiMiniAtlasMapTo());				
				mapIni($('#wma_widget'));
			}catch(e){}
			
		  });
				
		
		
		
		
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

