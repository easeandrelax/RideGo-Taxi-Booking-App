import React, { forwardRef, useEffect, useImperativeHandle, useRef } from "react";
import { StyleSheet, View,Platform } from "react-native";
import { WebView } from "react-native-webview";

type Marker = {
  id: string;
  lat: number;
  lng: number;
  color?: string;
  emoji?: string;
  label?: string;
};

type Props = {
  center: { lat: number; lng: number };
  zoom?: number;
  markers?: Marker[];
  polyline?: number[][]; // [[lng,lat], ...]
  showUser?: boolean;
  onMapPress?: (lat: number, lng: number) => void;
};

export type MapHandle = {
  setCenter: (lat: number, lng: number, zoom?: number) => void;
};

const html = (center: { lat: number; lng: number }, zoom: number) => `<!DOCTYPE html>
<html>
<head>
<meta name=\"viewport\" content=\"initial-scale=1, maximum-scale=1\">
<link rel=\"stylesheet\" href=\"https://unpkg.com/leaflet@1.9.4/dist/leaflet.css\">
<style>
  html,body,#map{margin:0;padding:0;height:100%;width:100%;background:#e9ecef}
  .pin{display:flex;align-items:center;justify-content:center;font-size:22px;width:36px;height:36px;background:#fff;border-radius:18px;box-shadow:0 4px 10px rgba(0,0,0,.25);border:2px solid #09090B;transform:translate(-50%,-100%)}
  .pin-pickup{background:#22C55E;border-color:#16a34a;color:#fff}
  .pin-drop{background:#EF4444;border-color:#dc2626;color:#fff}
  .pin-self{background:#3B82F6;border-color:#1d4ed8;color:#fff;width:22px;height:22px;font-size:12px;border-radius:11px}
</style>
</head><body>
<div id=\"map\"></div>
<script src=\"https://unpkg.com/leaflet@1.9.4/dist/leaflet.js\"></script>
<script>
  const map = L.map('map',{zoomControl:false,attributionControl:false}).setView([${center.lat},${center.lng}], ${zoom});
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19}).addTo(map);
  let markers={}; let line=null;
  function setMarkers(list){
    Object.values(markers).forEach(m=>map.removeLayer(m));
    markers={};
    list.forEach(m=>{
      const cls = m.color==='pickup'?'pin pin-pickup':(m.color==='drop'?'pin pin-drop':(m.color==='self'?'pin pin-self':'pin'));
      const icon = L.divIcon({className:'',html:'<div class=\"'+cls+'\">'+(m.emoji||'•')+'</div>',iconSize:[1,1]});
      markers[m.id] = L.marker([m.lat,m.lng],{icon}).addTo(map);
    });
  }
  function setLine(coords){
    if(line){map.removeLayer(line);line=null;}
    if(coords && coords.length>1){
      const latlngs=coords.map(c=>[c[1],c[0]]);
      line=L.polyline(latlngs,{color:'#09090B',weight:5,opacity:.9}).addTo(map);
      try{ map.fitBounds(line.getBounds(),{padding:[40,40]});}catch(e){}
    }
  }
  function setCenter(lat,lng,z){ map.setView([lat,lng], z||map.getZoom()); }
  map.on('click', e => {
    window.ReactNativeWebView && window.ReactNativeWebView.postMessage(JSON.stringify({type:'press',lat:e.latlng.lat,lng:e.latlng.lng}));
  });
  window.addEventListener('message', evt => {
    try{
      const msg = JSON.parse(evt.data);
      if(msg.type==='markers') setMarkers(msg.markers||[]);
      if(msg.type==='line') setLine(msg.coords||[]);
      if(msg.type==='center') setCenter(msg.lat,msg.lng,msg.zoom);
    }catch(e){}
  });
  // Also handle iOS document
  document.addEventListener('message', evt => window.dispatchEvent(new MessageEvent('message',{data:evt.data})));
  window.ReactNativeWebView && window.ReactNativeWebView.postMessage(JSON.stringify({type:'ready'}));
</script>
</body></html>`;

export const LeafletMap = forwardRef<MapHandle, Props>(
  ({ center, zoom = 14, markers = [], polyline, onMapPress }, ref) => {
    const webRef = useRef<WebView>(null);
    const readyRef = useRef(false);

    useImperativeHandle(ref, () => ({
      setCenter: (lat: number, lng: number, z?: number) => {
        webRef.current?.injectJavaScript(
          `window.dispatchEvent(new MessageEvent('message',{data:JSON.stringify({type:'center',lat:${lat},lng:${lng},zoom:${z ?? "null"}})}));true;`
        );
      },
    }));

    const send = (payload: any) => {
      webRef.current?.injectJavaScript(
        `window.dispatchEvent(new MessageEvent('message',{data:${JSON.stringify(JSON.stringify(payload))}}));true;`
      );
    };

    useEffect(() => {
      if (!readyRef.current) return;
      send({ type:"markers", markers });
    }, [markers]);

    useEffect(() => {
      if (!readyRef.current) return;
      send({ type: "line", coords: polyline ?? [] });
    }, [polyline]);

    if (Platform.OS === "web") {
      return (
        <View style={styles.fill}>
          <iframe
            srcDoc={html(center, zoom)}
            style={{ width: "100%", height: "100%", border: "none" }}
            title="ridego-map-web"
          />
        </View>
      );
    }

    return (
      <View style={styles.fill}>
        <WebView
          ref={webRef}
          testID="ridego-map"
          originWhitelist={["*"]}
          source={{ html: html(center, zoom) }}
          style={styles.fill}
          javaScriptEnabled
          domStorageEnabled
          onMessage={(e) => {
            try {
              const data = JSON.parse(e.nativeEvent.data);
              if (data.type ==="ready") {
                readyRef.current = true;
                send({ type: "markers", markers });
                if (polyline) send({ type: "line", coords: polyline });
              } else if (data.type === "press") {
                onMapPress?.(data.lat, data.lng);
              }
            } catch {}
          }}
        />
      </View>
    );
  }
);
LeafletMap.displayName = "LeafletMap";

const styles = StyleSheet.create({ fill: { flex: 1, backgroundColor: "#e9ecef" } });
