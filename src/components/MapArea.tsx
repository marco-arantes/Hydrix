import React, { useState, useEffect, useRef, useMemo } from 'react';
import { MapContainer, TileLayer, Marker, Popup, useMapEvents, GeoJSON, WMSTileLayer, Circle } from 'react-leaflet';
import L from 'leaflet';
import { PanelLeftOpen, PanelRightOpen, Eye } from 'lucide-react';
import type { MarkerEvent } from '../types';
import { fetchMunicipality, geocodeMunicipality } from '../utils/reverseGeocode';
import { getIbgeDataByMunicipalityName, getMunicipalityUf } from '../utils/ibge';
import { getEventColor } from '../utils/eventColors';
import {
  fetchAllInmetAlerts,
  RISK_LEVEL_STYLES,
  type InmetAlert,
  type MunicipalityClimateReport
} from '../utils/climateAlerts';

// Fix for leaflet internal icon missing issues in some environments
import icon from 'leaflet/dist/images/marker-icon.png';
import iconShadow from 'leaflet/dist/images/marker-shadow.png';

let DefaultIcon = L.icon({
  iconUrl: icon,
  shadowUrl: iconShadow,
  iconSize: [25, 41],
  iconAnchor: [12, 41]
});

L.Marker.prototype.options.icon = DefaultIcon;

// Função geradora de ícones SVG personalizados coloridos por tipo de evento
export function createCustomMarkerIcon(color: string) {
  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 36" width="28" height="42">
      <defs>
        <filter id="shadow" x="-20%" y="-10%" width="140%" height="140%">
          <feDropShadow dx="0" dy="2" stdDeviation="2" flood-color="#000" flood-opacity="0.35"/>
        </filter>
      </defs>
      <path d="M12 0C5.373 0 0 5.373 0 12c0 9 12 24 12 24s12-15 12-24c0-6.627-5.373-12-12-12z" 
            fill="${color}" 
            stroke="#ffffff" 
            stroke-width="1.8" 
            filter="url(#shadow)"/>
      <circle cx="12" cy="11.5" r="4.5" fill="#ffffff" />
    </svg>
  `;
  return L.divIcon({
    html: svg,
    className: 'custom-color-marker',
    iconSize: [28, 42],
    iconAnchor: [14, 42],
    popupAnchor: [0, -38]
  });
}

interface MapAreaProps {
  markers: MarkerEvent[];
  availableTypes?: { id: string, name: string }[];
  onMapClick: (lat: number, lng: number) => void;
  showUgrhi4: boolean;
  isInsertMode: boolean;
  selectedMunicipality: string | null;
  setSelectedMunicipality: React.Dispatch<React.SetStateAction<string | null>>;
  mapLayer: 'osm' | 'satellite';
  showBiomas: boolean;
  showVegetation: boolean;
  showBaciasIbge?: boolean;
  showMeso: boolean;
  baciaHeatmap: string;
  activeBacias: string[];
  showCbhPardoSubbacias?: boolean;
  showCbhPardoCorregos?: boolean;
  activeCbhPardoSubbacias?: string[];
  onEditMarker?: (marker: MarkerEvent) => void;
  onDeleteMarker?: (id: string) => void;
  lockedCityPath?: string | null;
  showLeftSidebar?: boolean;
  onShowLeftSidebar?: () => void;
  showRightSidebar?: boolean;
  onShowRightSidebar?: () => void;
  selectedEventType?: string;
  onSelectEventType?: (eventType: string) => void;
  locateRequest?: { query: string; timestamp: number } | null;
  showClimateHeatmap?: boolean;
  climateReport?: MunicipalityClimateReport | null;
  onCloseClimateHeatmap?: () => void;
}

const MapLocator: React.FC<{
  locateRequest?: { query: string; timestamp: number } | null;
  onLocated: (name: string, geojson?: any) => void;
}> = ({ locateRequest, onLocated }) => {
  const map = useMapEvents({});
  const onLocatedRef = useRef(onLocated);
  const mapRef = useRef(map);

  useEffect(() => {
    onLocatedRef.current = onLocated;
  }, [onLocated]);

  useEffect(() => {
    mapRef.current = map;
  }, [map]);

  useEffect(() => {
    if (!locateRequest || !locateRequest.query.trim()) return;

    let cancelled = false;

    const locate = async () => {
      const query = locateRequest.query.trim();
      try {
        // 1. Buscar município oficial no IBGE
        const ibgeMuni = await getIbgeDataByMunicipalityName(query);
        if (ibgeMuni && !cancelled) {
          // Seleciona imediatamente para carregar os dados do IBGE em "Informações do Local"
          onLocatedRef.current(ibgeMuni.nome);

          try {
            const geoRes = await fetch(`https://servicodados.ibge.gov.br/api/v3/malhas/municipios/${ibgeMuni.id}?formato=application/vnd.geo+json`);
            if (geoRes.ok) {
              const geoJson = await geoRes.json();
              if (!cancelled && geoJson) {
                onLocatedRef.current(ibgeMuni.nome, geoJson);
                const layer = L.geoJSON(geoJson);
                const bounds = layer.getBounds();
                if (bounds.isValid()) {
                  mapRef.current.fitBounds(bounds, { padding: [30, 30], maxZoom: 13 });
                  return;
                }
              }
            }
          } catch (geoErr) {
            console.warn('Falha ao carregar malha do IBGE para localização:', geoErr);
          }

          // Fallback se a malha falhou: centraliza via geocodificação mantendo os dados do IBGE selecionados
          const ufName = getMunicipalityUf(ibgeMuni)?.nome || '';
          const coords = await geocodeMunicipality(`${ibgeMuni.nome}${ufName ? `, ${ufName}` : ''}, Brasil`);
          if (!cancelled && coords) {
            mapRef.current.flyTo([coords.lat, coords.lng], 12);
          }
          return;
        }

        // 2. Fallback para geocodificação direta (Photon / Nominatim)
        const coords = await geocodeMunicipality(`${query}, Brasil`);
        if (!cancelled && coords) {
          mapRef.current.flyTo([coords.lat, coords.lng], 12);
          onLocatedRef.current(query.split('-')[0].trim());
          return;
        }

        if (!cancelled) {
          alert(`Município "${query}" não encontrado. Verifique o nome digitado.`);
        }
      } catch (err) {
        console.error('Erro ao localizar município:', err);
        if (!cancelled) {
          alert('Não foi possível localizar o município no momento.');
        }
      }
    };

    locate();
    return () => { cancelled = true; };
  }, [locateRequest]);

  return null;
};

const MapSubbaciaFocuser: React.FC<{
  activeSubbacias: string[];
  subbaciasGeoJson: any;
}> = ({ activeSubbacias, subbaciasGeoJson }) => {
  const map = useMapEvents({});
  const prevCountRef = useRef(activeSubbacias.length);

  useEffect(() => {
    if (!subbaciasGeoJson || activeSubbacias.length === 0) {
      prevCountRef.current = activeSubbacias.length;
      return;
    }

    // Só ajusta o zoom quando o usuário adiciona uma nova sub-bacia ao filtro
    if (activeSubbacias.length > prevCountRef.current) {
      const lastAdded = activeSubbacias[activeSubbacias.length - 1];
      const matchingFeatures = (subbaciasGeoJson.features || []).filter(
        (f: any) => f.properties?.subbacia === lastAdded
      );
      if (matchingFeatures.length > 0) {
        const layer = L.geoJSON({ type: 'FeatureCollection', features: matchingFeatures } as any);
        const bounds = layer.getBounds();
        if (bounds.isValid()) {
          map.fitBounds(bounds, { padding: [40, 40], maxZoom: 14 });
        }
      }
    }
    prevCountRef.current = activeSubbacias.length;
  }, [activeSubbacias, subbaciasGeoJson, map]);

  return null;
};

const MapResizer: React.FC = () => {
  const map = useMapEvents({});
  useEffect(() => {
    const container = map.getContainer();
    const observer = new ResizeObserver(() => {
      map.invalidateSize();
    });
    observer.observe(container);
    return () => observer.disconnect();
  }, [map]);
  return null;
};

const MapEvents: React.FC<{ onMapClick: (lat: number, lng: number) => void }> = ({ onMapClick }) => {
  useMapEvents({
    click(e) {
      onMapClick(e.latlng.lat, e.latlng.lng);
    },
  });
  return null;
};

const normalizeCitySlug = (str: string) => {
  return str
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]/g, '');
};

const MapLocker: React.FC<{ lockedPath: string, onFound: (name: string, geojson: any) => void }> = ({ lockedPath, onFound }) => {
  const map = useMapEvents({});
  const processedPathRef = useRef<string | null>(null);
  const onFoundRef = useRef(onFound);

  useEffect(() => {
    onFoundRef.current = onFound;
  }, [onFound]);

  useEffect(() => {
    if (!lockedPath || processedPathRef.current === lockedPath) return;

    let isMounted = true;
    const targetSlug = normalizeCitySlug(lockedPath);

    const fetchCity = async () => {
      try {
        // 1. Official IBGE API lookup for SP municipalities
        const ibgeListRes = await fetch('https://servicodados.ibge.gov.br/api/v1/localidades/estados/35/municipios');
        if (ibgeListRes.ok) {
          const ibgeList = await ibgeListRes.json();
          const foundMuni = ibgeList.find((m: any) => normalizeCitySlug(m.nome) === targetSlug);

          if (foundMuni) {
            // Fetch municipality vector boundaries from IBGE Malhas API
            const geoRes = await fetch(`https://servicodados.ibge.gov.br/api/v3/malhas/municipios/${foundMuni.id}?formato=application/vnd.geo+json`);
            if (geoRes.ok) {
              const geoJson = await geoRes.json();
              if (isMounted) {
                const layer = L.geoJSON(geoJson);
                const bounds = layer.getBounds();
                if (bounds.isValid()) {
                  processedPathRef.current = lockedPath;
                  map.fitBounds(bounds, { padding: [20, 20] });
                  map.setMaxBounds(bounds.pad(0.1));
                  map.setMinZoom(map.getBoundsZoom(bounds) - 1);
                  onFoundRef.current(foundMuni.nome, geoJson);
                  return;
                }
              }
            }
          }
        }

        // 2. Fallback to Nominatim OSM if not in SP or IBGE unavailable
        const searchString = lockedPath.replace(/-/g, ' ');
        const nomUrl = `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(searchString + ', São Paulo, Brazil')}&format=json&polygon_geojson=1`;
        const nomRes = await fetch(nomUrl, {
          headers: {
            'Accept-Language': 'pt-BR,pt;q=0.9',
            'User-Agent': 'Hydrix-Eco-App/1.0 (contato@hydrix.eco.br)'
          }
        });
        if (nomRes.ok) {
          const nomData = await nomRes.json();
          if (nomData && nomData.length > 0 && isMounted) {
            const item = nomData.find((d: any) => d.type === 'administrative' && d.class === 'boundary') || nomData[0];
            if (item && item.boundingbox) {
              const bb = item.boundingbox;
              const bounds = L.latLngBounds(
                L.latLng(parseFloat(bb[0]), parseFloat(bb[2])),
                L.latLng(parseFloat(bb[1]), parseFloat(bb[3]))
              );
              if (bounds.isValid()) {
                processedPathRef.current = lockedPath;
                map.fitBounds(bounds, { padding: [20, 20] });
                map.setMaxBounds(bounds.pad(0.1));
                map.setMinZoom(map.getBoundsZoom(bounds) - 1);
                onFoundRef.current(item.display_name.split(',')[0].trim(), item.geojson);
              }
            }
          }
        }
      } catch (err) {
        console.error("Error in MapLocker lookup:", err);
      }
    };

    fetchCity();

    return () => {
      isMounted = false;
    };
  }, [lockedPath, map]);
  return null;
};

export const MapArea: React.FC<MapAreaProps> = ({
  markers, availableTypes, onMapClick, showUgrhi4, isInsertMode,
  selectedMunicipality, setSelectedMunicipality,
  mapLayer, showBiomas, showVegetation, showBaciasIbge, showMeso, baciaHeatmap, activeBacias,
  showCbhPardoSubbacias = false, showCbhPardoCorregos = false, activeCbhPardoSubbacias = [],
  onEditMarker, onDeleteMarker, lockedCityPath,
  showLeftSidebar = true, onShowLeftSidebar, showRightSidebar = true, onShowRightSidebar,
  selectedEventType = '', onSelectEventType, locateRequest,
  showClimateHeatmap = false, climateReport = null, onCloseClimateHeatmap
}) => {
  // Centro aproximado da Bacia do Pardo (UGRHI-4), perto de Ribeirão Preto
  const defaultCenter: [number, number] = [-21.1, -47.8];
  const zoomLevel = 8;

  const [isLegendOpen, setIsLegendOpen] = useState(true);

  // Tipos para a legenda (ou do banco ou únicos dos marcadores presentes)
  const legendTypes = useMemo(() => {
    if (availableTypes && availableTypes.length > 0) {
      return availableTypes.map(t => t.name).sort((a, b) => a.localeCompare(b));
    }
    const setOfTypes = new Set<string>();
    markers.forEach(m => {
      if (m.event_type_name) setOfTypes.add(m.event_type_name);
    });
    return Array.from(setOfTypes).sort((a, b) => a.localeCompare(b));
  }, [availableTypes, markers]);

  const fetched = useRef(new Set<string>());
  const [boundaries, setBoundaries] = useState<Record<string, any>>({});
  const [ugrhiGeoJson, setUgrhiGeoJson] = useState<any>(null);
  const [baciasIbgeGeoJson, setBaciasIbgeGeoJson] = useState<any>(null);
  const [mesoGeoJson, setMesoGeoJson] = useState<any>(null);
  const [cbhPardoSubbaciasGeoJson, setCbhPardoSubbaciasGeoJson] = useState<any>(null);
  const [cbhPardoCorregosGeoJson, setCbhPardoCorregosGeoJson] = useState<any>(null);
  const [inmetAlerts, setInmetAlerts] = useState<InmetAlert[]>([]);

  useEffect(() => {
    if (showClimateHeatmap) {
      fetchAllInmetAlerts().then(setInmetAlerts);
    }
  }, [showClimateHeatmap]);

  const formatAddressDisplay = (marker: MarkerEvent) => {
    const parts: string[] = [];
    if (marker.street) {
      parts.push(marker.street_number ? `${marker.street}, ${marker.street_number}` : marker.street);
    } else if (marker.street_number) {
      parts.push(`Nº ${marker.street_number}`);
    }
    if (marker.complement) parts.push(marker.complement);
    if (marker.neighborhood) parts.push(marker.neighborhood);
    const cityState = [marker.city, marker.state].filter(Boolean).join(' - ');
    if (cityState) parts.push(cityState);
    if (marker.postal_code) parts.push(`CEP ${marker.postal_code}`);
    if (marker.country) parts.push(marker.country);
    return parts.join(', ');
  };

  useEffect(() => {
    if (showUgrhi4 && !ugrhiGeoJson) {
      fetch('/ugrhi4.geojson')
        .then(res => res.json())
        .then(data => setUgrhiGeoJson(data))
        .catch(err => console.error('Erro ao carregar UGRHI-4:', err));
    }
  }, [showUgrhi4, ugrhiGeoJson]);

  useEffect(() => {
    if ((showBaciasIbge || activeBacias.length > 0) && !baciasIbgeGeoJson) {
      fetch('/bacias_ibge.geojson')
        .then(res => res.json())
        .then(data => setBaciasIbgeGeoJson(data))
        .catch(err => console.error('Erro ao carregar Bacias IBGE:', err));
    }
  }, [showBaciasIbge, activeBacias, baciasIbgeGeoJson]);

  useEffect(() => {
    if (showMeso && !mesoGeoJson) {
      fetch('/mesorregioes_ibge.geojson')
        .then(res => res.json())
        .then(data => setMesoGeoJson(data))
        .catch(err => console.error('Erro ao carregar Mesorregiões:', err));
    }
  }, [showMeso, mesoGeoJson]);

  useEffect(() => {
    if ((showCbhPardoSubbacias || activeCbhPardoSubbacias.length > 0) && !cbhPardoSubbaciasGeoJson) {
      fetch('/cbh_pardo_subbacias.geojson')
        .then(res => res.json())
        .then(data => setCbhPardoSubbaciasGeoJson(data))
        .catch(err => console.error('Erro ao carregar sub-bacias do CBH-Pardo:', err));
    }
  }, [showCbhPardoSubbacias, activeCbhPardoSubbacias, cbhPardoSubbaciasGeoJson]);

  useEffect(() => {
    if ((showCbhPardoCorregos || activeCbhPardoSubbacias.length > 0) && !cbhPardoCorregosGeoJson) {
      fetch('/cbh_pardo_corregos.geojson')
        .then(res => res.json())
        .then(data => setCbhPardoCorregosGeoJson(data))
        .catch(err => console.error('Erro ao carregar córregos do CBH-Pardo:', err));
    }
  }, [showCbhPardoCorregos, activeCbhPardoSubbacias, cbhPardoCorregosGeoJson]);

  useEffect(() => {
    let active = true;

    const fetchBoundaries = async () => {
      const uniqueMunicipalities = Array.from(new Set(markers.map(m => m.municipality).filter(Boolean)));

      for (const mun of uniqueMunicipalities) {
        if (!active) break;
        if (fetched.current.has(mun)) continue;

        fetched.current.add(mun); // mark as fetched or in-progress

        try {
          const url = `https://nominatim.openstreetmap.org/search?city=${encodeURIComponent(mun)}&country=Brazil&format=json&polygon_geojson=1`;
          const res = await fetch(url, {
            headers: {
              'Accept-Language': 'pt-BR,pt;q=0.9',
              'User-Agent': 'Hydrix-Eco-App/1.0 (contato@hydrix.eco.br)'
            }
          });
          const data = await res.json();

          if (active && data && data.length > 0 && data[0].geojson) {
            setBoundaries(prev => ({
              ...prev,
              [mun]: data[0].geojson
            }));
          }
        } catch (e) {
          console.error("Error fetching boundary for", mun, e);
        }

        // Wait 1.5s to respect Nominatim limits and allow clicks to pass through
        await new Promise(resolve => setTimeout(resolve, 1500));
      }
    };

    fetchBoundaries();
    return () => { active = false; };
  }, [markers]);

  const getHeatmapStyle = (feature: any) => {
    if (baciaHeatmap === 'demanda') {
      const val = feature.properties.dem_total || 0;
      let color = '#fef08a';
      if (val > 500) color = '#b91c1c';
      else if (val > 300) color = '#ea580c';
      else if (val > 100) color = '#f59e0b';
      return { fillColor: color, fillOpacity: 0.7, color: '#fff', weight: 2 };
    }
    if (baciaHeatmap === 'populacao') {
      const val = feature.properties.popul_2010 || 0;
      let color = '#fef08a';
      if (val > 50000000) color = '#b91c1c';
      else if (val > 20000000) color = '#ea580c';
      else if (val > 10000000) color = '#f59e0b';
      return { fillColor: color, fillOpacity: 0.7, color: '#fff', weight: 2 };
    }
    return {
      color: '#0284c7',
      weight: 3,
      opacity: 0.9,
      fillColor: '#0ea5e9',
      fillOpacity: 0.2
    };
  };

  return (
    <div className="map-container" style={{ position: 'relative' }}>
      {!showLeftSidebar && onShowLeftSidebar && (
        <button
          type="button"
          className="map-panel-toggle-btn map-panel-toggle-left"
          onClick={onShowLeftSidebar}
          title="Mostrar painel Eventos Críticos"
        >
          <PanelLeftOpen size={16} />
          <span>Mostrar Eventos Críticos</span>
        </button>
      )}

      {!showRightSidebar && onShowRightSidebar && (
        <button
          type="button"
          className="map-panel-toggle-btn map-panel-toggle-right"
          onClick={onShowRightSidebar}
          title="Mostrar painel Informações do Local"
        >
          <span>Mostrar Informações do Local</span>
          <PanelRightOpen size={16} />
        </button>
      )}

      <MapContainer
        center={defaultCenter}
        zoom={zoomLevel}
        style={{ height: '100%', width: '100%' }}
      >
        <MapResizer />
        <MapLocator
          locateRequest={locateRequest}
          onLocated={(name, geojson) => {
            setSelectedMunicipality(name);
            if (geojson) {
              setBoundaries(prev => ({
                ...prev,
                [name]: geojson
              }));
            }
          }}
        />
        <MapSubbaciaFocuser
          activeSubbacias={activeCbhPardoSubbacias}
          subbaciasGeoJson={cbhPardoSubbaciasGeoJson}
        />
        {mapLayer === 'osm' ? (
          <TileLayer
            key="osm"
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          />
        ) : (
          <TileLayer
            key="satellite"
            attribution='Tiles &copy; Esri'
            url="https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}"
          />
        )}

        {showBiomas && (
          <WMSTileLayer
            key="ibge-biomas"
            url="https://geoservicos.ibge.gov.br/geoserver/ows"
            layers="CREN:lm_bioma_250"
            format="image/png"
            transparent={true}
            attribution="IBGE / INDE"
            opacity={0.5}
            zIndex={10}
          />
        )}

        {showVegetation && (
          <WMSTileLayer
            key="ibge-vegetation"
            url="https://geoservicos.ibge.gov.br/geoserver/ows"
            layers="CREN:vegetacao_area_brasil"
            format="image/png"
            transparent={true}
            attribution="IBGE / INDE"
            opacity={0.5}
            zIndex={11}
          />
        )}

        {lockedCityPath && (
          <MapLocker
            lockedPath={lockedCityPath}
            onFound={(name, geojson) => {
              setSelectedMunicipality(name);
              setBoundaries(prev => ({
                ...prev,
                [name]: geojson
              }));
            }}
          />
        )}

        <MapEvents onMapClick={async (lat, lng) => {
          setSelectedMunicipality(null);

          if (isInsertMode) {
            onMapClick(lat, lng);
          }

          // Buscar o município clicado e seu contorno em background
          try {
            const munName = await fetchMunicipality(lat, lng);
            if (munName) {
              setSelectedMunicipality(munName);

              // Se ainda não temos o contorno em cache, buscamos via IBGE (com fallback Nominatim)
              if (!boundaries[munName]) {
                try {
                  const ibgeInfo = await getIbgeDataByMunicipalityName(munName);
                  if (ibgeInfo && ibgeInfo.id) {
                    const geoRes = await fetch(`https://servicodados.ibge.gov.br/api/v3/malhas/municipios/${ibgeInfo.id}?formato=application/vnd.geo+json`);
                    if (geoRes.ok) {
                      const geoJson = await geoRes.json();
                      if (geoJson) {
                        setBoundaries(prev => ({
                          ...prev,
                          [munName]: geoJson
                        }));
                        return;
                      }
                    }
                  }

                  const url = `https://nominatim.openstreetmap.org/search?city=${encodeURIComponent(munName)}&country=Brazil&format=json&polygon_geojson=1`;
                  const res = await fetch(url, {
                    headers: {
                      'Accept-Language': 'pt-BR,pt;q=0.9',
                      'User-Agent': 'Hydrix-Eco-App/1.0 (contato@hydrix.eco.br)'
                    }
                  });
                  if (res.ok) {
                    const data = await res.json();
                    if (data && data.length > 0 && data[0].geojson) {
                      setBoundaries(prev => ({
                        ...prev,
                        [munName]: data[0].geojson
                      }));
                    }
                  }
                } catch (e) {
                  console.error("Error fetching boundary on click for", munName, e);
                }
              }
            }
          } catch (error) {
            console.error("Error in reverse geocoding on click:", error);
          }
        }} />

        {selectedMunicipality && boundaries[selectedMunicipality] && (
          <GeoJSON
            key={`boundary-${selectedMunicipality}-${showClimateHeatmap ? (climateReport?.highestLevel || 'normal') : 'std'}`}
            data={boundaries[selectedMunicipality]}
            interactive={false}
            style={
              showClimateHeatmap && climateReport && climateReport.municipalityName === selectedMunicipality
                ? {
                    color: RISK_LEVEL_STYLES[climateReport.highestLevel].mapStroke,
                    weight: 3,
                    opacity: 0.9,
                    fillColor: RISK_LEVEL_STYLES[climateReport.highestLevel].mapFill,
                    fillOpacity: 0.28
                  }
                : {
                    color: '#2563eb',
                    weight: 2.5,
                    opacity: 0.75,
                    fillColor: '#3b82f6',
                    fillOpacity: 0.12
                  }
            }
          />
        )}

        {/* Camada Oficial de Alertas INMET (Polígonos Amarelo / Laranja / Vermelho) */}
        {showClimateHeatmap && inmetAlerts.map((alert) => {
          if (!alert.poligonoGeoJson) return null;
          const st = RISK_LEVEL_STYLES[alert.level];
          return (
            <GeoJSON
              key={`inmet-alert-${alert.id}`}
              data={alert.poligonoGeoJson}
              style={{
                color: st.mapStroke,
                weight: 2,
                opacity: 0.9,
                fillColor: st.mapFill,
                fillOpacity: 0.25
              }}
              onEachFeature={(_feature, layer) => {
                const riscosHtml = alert.riscos.length > 0
                  ? `<p style="margin: 4px 0 0 0; font-size: 12px;"><strong>Riscos:</strong> ${alert.riscos[0]}</p>`
                  : '';
                layer.bindPopup(`
                  <div style="font-family: Inter, sans-serif; font-size: 13px; line-height: 1.45; max-width: 260px;">
                    <div style="display:flex; align-items:center; gap:6px; margin-bottom:4px;">
                      <span style="width:12px; height:12px; border-radius:3px; background:${st.mapFill}; border:1px solid ${st.mapStroke}; display:inline-block;"></span>
                      <strong style="color:#0f172a; font-size:14px;">${alert.descricao}</strong>
                    </div>
                    <p style="margin:0;"><strong>Severidade (INMET):</strong> ${alert.severidade}${alert.isFuturo ? ' (Previsto)' : ''}</p>
                    <p style="margin:2px 0 0 0;"><strong>Vigência:</strong> ${alert.inicio} até ${alert.fim}</p>
                    <p style="margin:2px 0 0 0;"><strong>Estados:</strong> ${alert.estados || 'N/A'}</p>
                    ${riscosHtml}
                  </div>
                `);
              }}
            />
          );
        })}

        {/* Mapa de Calor Climático & Pontos de Severidade no Município Selecionado */}
        {showClimateHeatmap && climateReport && climateReport.lat !== null && climateReport.lng !== null && climateReport.highestLevel !== 'normal' && (
          <>
            <Circle
              center={[climateReport.lat, climateReport.lng]}
              radius={14000}
              interactive={false}
              pathOptions={{
                color: 'transparent',
                fillColor: RISK_LEVEL_STYLES[climateReport.highestLevel].mapFill,
                fillOpacity: 0.14
              }}
            />
            <Circle
              center={[climateReport.lat, climateReport.lng]}
              radius={8500}
              interactive={false}
              pathOptions={{
                color: 'transparent',
                fillColor: RISK_LEVEL_STYLES[climateReport.highestLevel].mapFill,
                fillOpacity: 0.22
              }}
            />
            <Circle
              center={[climateReport.lat, climateReport.lng]}
              radius={4000}
              interactive={false}
              pathOptions={{
                color: RISK_LEVEL_STYLES[climateReport.highestLevel].mapStroke,
                weight: 1,
                fillColor: RISK_LEVEL_STYLES[climateReport.highestLevel].mapFill,
                fillOpacity: 0.32
              }}
            />
          </>
        )}

        {showClimateHeatmap && markers.map((m) => {
          const sevColor = m.severity === 'Alta' ? '#ef4444' : m.severity === 'Média' ? '#f97316' : '#facc15';
          const sevRadius = m.severity === 'Alta' ? 2800 : m.severity === 'Média' ? 2000 : 1400;
          return (
            <React.Fragment key={`heat-event-${m.id}`}>
              <Circle
                center={[m.lat, m.lng]}
                radius={sevRadius}
                interactive={false}
                pathOptions={{ color: 'transparent', fillColor: sevColor, fillOpacity: 0.18 }}
              />
              <Circle
                center={[m.lat, m.lng]}
                radius={sevRadius * 0.45}
                interactive={false}
                pathOptions={{ color: 'transparent', fillColor: sevColor, fillOpacity: 0.35 }}
              />
            </React.Fragment>
          );
        })}

        {showUgrhi4 && ugrhiGeoJson && (
          <GeoJSON
            key="ugrhi4-layer"
            data={ugrhiGeoJson}
            interactive={false}
            style={{
              color: '#000080',
              weight: 3,
              opacity: 0.9,
              fillColor: '#3b82f6',
              fillOpacity: 0.15
            }}
          />
        )}

        {(showBaciasIbge || activeBacias.length > 0) && baciasIbgeGeoJson && (
          <GeoJSON
            key={`bacias-ibge-layer-${showBaciasIbge}-${activeBacias.join(',')}-${baciaHeatmap}`}
            data={{
              ...baciasIbgeGeoJson,
              features: showBaciasIbge
                ? baciasIbgeGeoJson.features
                : baciasIbgeGeoJson.features.filter((f: any) => activeBacias.includes(f.properties?.nome_bacia))
            }}
            onEachFeature={(feature, layer) => {
              if (feature.properties) {
                const p = feature.properties;
                layer.bindPopup(`
                  <div style="font-family: Inter, sans-serif; font-size: 14px; line-height: 1.5;">
                    <h3 style="margin: 0 0 8px 0; color: #0284c7; font-size: 16px;">${p.nome_bacia || 'Bacia Desconhecida'}</h3>
                    <p style="margin: 0;"><strong>Área Territorial:</strong> ${p.area_terri ? Math.round(p.area_terri).toLocaleString('pt-BR') : 'N/A'} km²</p>
                    <p style="margin: 0;"><strong>Rio Principal:</strong> ${p.curso_prin || 'N/A'}</p>
                    <p style="margin: 0;"><strong>População (2010):</strong> ${p.popul_2010 ? Math.round(p.popul_2010).toLocaleString('pt-BR') : 'N/A'} hab</p>
                    <p style="margin: 0;"><strong>Demanda Hídrica:</strong> ${p.dem_total ? p.dem_total.toLocaleString('pt-BR') : 'N/A'} (m³/s)</p>
                  </div>
                `);
              }
            }}
            style={getHeatmapStyle}
          />
        )}

        {showMeso && mesoGeoJson && (
          <GeoJSON
            key="mesorregioes-layer"
            data={mesoGeoJson}
            onEachFeature={(feature, layer) => {
              if (feature.properties) {
                const p = feature.properties;
                layer.bindPopup(`
                  <div style="font-family: Inter, sans-serif; font-size: 14px; line-height: 1.5;">
                    <h3 style="margin: 0 0 8px 0; color: #16a34a; font-size: 16px;">${p.nm_mesoRH || 'Mesorregião Desconhecida'}</h3>
                    <p style="margin: 0;"><strong>Macrorregião:</strong> ${p.nm_macroRH || 'N/A'}</p>
                    <p style="margin: 0;"><strong>Área:</strong> ${p.area ? Math.round(p.area).toLocaleString('pt-BR') : 'N/A'} km²</p>
                  </div>
                `);
              }
            }}
            style={{
              color: '#16a34a', // green border
              weight: 1.5,
              opacity: 0.8,
              fillColor: '#22c55e',
              fillOpacity: 0.1
            }}
          />
        )}

        {(showCbhPardoSubbacias || activeCbhPardoSubbacias.length > 0) && cbhPardoSubbaciasGeoJson && (
          <GeoJSON
            key={`cbh-pardo-subbacias-${showCbhPardoSubbacias}-${activeCbhPardoSubbacias.join('|')}`}
            data={{
              ...cbhPardoSubbaciasGeoJson,
              features: activeCbhPardoSubbacias.length > 0
                ? cbhPardoSubbaciasGeoJson.features.filter((f: any) =>
                    activeCbhPardoSubbacias.includes(f.properties?.subbacia)
                  )
                : cbhPardoSubbaciasGeoJson.features
            }}
            onEachFeature={(feature, layer) => {
              if (feature.properties) {
                const p = feature.properties;
                layer.bindPopup(`
                  <div style="font-family: Inter, sans-serif; font-size: 13px; line-height: 1.5;">
                    <h3 style="margin: 0 0 6px 0; color: #0e7490; font-size: 15px;">${p.subbacia || 'Sub-bacia CBH-Pardo'}</h3>
                    <p style="margin: 0;"><strong>Curso d'água:</strong> ${p.curso_principal || 'N/A'}</p>
                    <p style="margin: 0;"><strong>Ottobacia:</strong> ${p.cobacia || 'N/A'}</p>
                    <p style="margin: 0;"><strong>Área de Drenagem:</strong> ${p.area_km2 ? p.area_km2.toLocaleString('pt-BR') : 'N/A'} km²</p>
                    <p style="margin: 0;"><strong>Municípios:</strong> ${Array.isArray(p.municipios) && p.municipios.length > 0 ? p.municipios.join(', ') : 'N/A'}</p>
                    <p style="margin: 0;"><strong>Domínio:</strong> ${p.dominio || 'Estadual'}</p>
                    <p style="margin: 4px 0 0 0; font-size: 11px; color: #64748b;">UGRHI-04 • CBH-Pardo (BHO 5K ANA/INDE)</p>
                  </div>
                `);
              }
            }}
            style={{
              color: '#0e7490',
              weight: activeCbhPardoSubbacias.length > 0 ? 2.5 : 1.2,
              opacity: 0.85,
              fillColor: '#06b6d4',
              fillOpacity: activeCbhPardoSubbacias.length > 0 ? 0.25 : 0.12
            }}
          />
        )}

        {(showCbhPardoCorregos || activeCbhPardoSubbacias.length > 0) && cbhPardoCorregosGeoJson && (
          <GeoJSON
            key={`cbh-pardo-corregos-${showCbhPardoCorregos}-${activeCbhPardoSubbacias.join('|')}`}
            data={{
              ...cbhPardoCorregosGeoJson,
              features: !showCbhPardoCorregos && activeCbhPardoSubbacias.length > 0
                ? cbhPardoCorregosGeoJson.features.filter((f: any) =>
                    activeCbhPardoSubbacias.includes(f.properties?.subbacia)
                  )
                : cbhPardoCorregosGeoJson.features
            }}
            onEachFeature={(feature, layer) => {
              if (feature.properties) {
                const p = feature.properties;
                layer.bindPopup(`
                  <div style="font-family: Inter, sans-serif; font-size: 13px; line-height: 1.5;">
                    <h3 style="margin: 0 0 6px 0; color: #0284c7; font-size: 15px;">${p.nome || 'Córrego / Afluente'}</h3>
                    <p style="margin: 0;"><strong>Tipo:</strong> ${p.tipo || 'Curso d\'água'}</p>
                    <p style="margin: 0;"><strong>Sub-bacia:</strong> ${p.subbacia || 'N/A'}</p>
                    <p style="margin: 0;"><strong>Extensão do Trecho:</strong> ${p.comprimento_km ? p.comprimento_km.toLocaleString('pt-BR') : 'N/A'} km</p>
                    <p style="margin: 0;"><strong>Área de Contribuição:</strong> ${p.area_km2 ? p.area_km2.toLocaleString('pt-BR') : 'N/A'} km²</p>
                    <p style="margin: 0;"><strong>Municípios:</strong> ${Array.isArray(p.municipios) && p.municipios.length > 0 ? p.municipios.join(', ') : 'N/A'}</p>
                    <p style="margin: 0;"><strong>Domínio:</strong> ${p.dominio || 'Estadual'}</p>
                  </div>
                `);
              }
            }}
            style={(feature) => {
              const isHighlighted = activeCbhPardoSubbacias.includes(feature?.properties?.subbacia);
              return {
                color: isHighlighted ? '#0369a1' : '#0284c7',
                weight: isHighlighted ? 3.5 : 2,
                opacity: isHighlighted ? 1 : 0.85
              };
            }}
          />
        )}

        {markers.map((marker) => {
          const markerColor = getEventColor(marker.event_type_name);
          const customIcon = createCustomMarkerIcon(markerColor);

          return (
            <Marker
              key={marker.id}
              position={[marker.lat, marker.lng]}
              icon={customIcon}
              eventHandlers={{
                click: () => setSelectedMunicipality(marker.municipality)
              }}
            >
              <Popup>
                <div style={{ padding: '4px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '8px' }}>
                    <span
                      style={{
                        width: '12px',
                        height: '12px',
                        borderRadius: '50%',
                        backgroundColor: markerColor,
                        display: 'inline-block',
                        flexShrink: 0
                      }}
                    />
                    <h3 style={{ margin: 0, fontSize: '1rem', color: 'var(--primary-color)' }}>
                      {marker.event_type_name || 'Desconhecido'}
                    </h3>
                  </div>
                  <p style={{ margin: '4px 0', fontSize: '0.875rem' }}>
                    <strong>Data:</strong> {marker.date ? marker.date.split('-').reverse().join('/') : ''} às {marker.time}
                  </p>
                  <p style={{ margin: '4px 0', fontSize: '0.875rem' }}>
                    <strong>Local:</strong> {marker.municipality}
                  </p>
                  <p style={{ margin: '4px 0', fontSize: '0.875rem' }}>
                    <strong>Endereço:</strong> {formatAddressDisplay(marker) || 'Não informado'}
                  </p>
                  <p style={{ margin: '4px 0', fontSize: '0.875rem' }}>
                    <strong>Coordenadas:</strong> {marker.lat.toFixed(5)}, {marker.lng.toFixed(5)}
                  </p>
                  <p style={{ margin: '4px 0', fontSize: '0.875rem' }}>
                    <strong>Gravidade:</strong> {marker.severity || 'Baixa'}
                  </p>
                  <p style={{ margin: '4px 0', fontSize: '0.875rem' }}>
                    <strong>Status:</strong> {marker.status || 'Aberto'}
                  </p>
                  {marker.observation && (
                    <p style={{ margin: '8px 0 0 0', fontSize: '0.875rem', fontStyle: 'italic', color: 'var(--text-secondary)' }}>
                      "{marker.observation}"
                    </p>
                  )}
                  {marker.photo_url && (
                    <div style={{ marginTop: '8px' }}>
                      <a
                        href={marker.photo_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        title="Clique para abrir a foto expandida em nova aba"
                        onClick={(e) => e.stopPropagation()}
                        style={{ display: 'block', textDecoration: 'none' }}
                      >
                        <img
                          src={marker.photo_url}
                          alt={`Foto do evento: ${marker.event_type_name || 'Evento'}`}
                          style={{
                            width: '100%',
                            maxHeight: '140px',
                            objectFit: 'cover',
                            borderRadius: '6px',
                            border: '1px solid #cbd5e1',
                            display: 'block',
                            cursor: 'zoom-in'
                          }}
                        />
                        <span style={{ display: 'block', marginTop: '3px', fontSize: '0.72rem', color: 'var(--primary-color)', textAlign: 'center' }}>
                          Clique na foto para expandir
                        </span>
                      </a>
                    </div>
                  )}
                  {(onEditMarker || onDeleteMarker) && (
                    <div style={{ display: 'flex', gap: '8px', marginTop: '12px' }}>
                      {onEditMarker && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onEditMarker(marker);
                          }}
                          style={{ flex: 1, padding: '6px 10px', backgroundColor: 'var(--primary-color)', color: 'white', border: 'none', borderRadius: '4px', cursor: 'pointer', fontSize: '0.75rem', fontWeight: 600 }}
                        >
                          Editar
                        </button>
                      )}
                      {onDeleteMarker && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            if (window.confirm('Tem certeza que deseja excluir este evento?')) {
                              onDeleteMarker(marker.id);
                            }
                          }}
                          style={{ flex: 1, padding: '6px 10px', backgroundColor: '#ef4444', color: 'white', border: 'none', borderRadius: '4px', cursor: 'pointer', fontSize: '0.75rem', fontWeight: 600 }}
                        >
                          Excluir Evento
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </Popup>
            </Marker>
          );
        })}
      </MapContainer>

      {/* Legenda de Tipos de Eventos */}
      {legendTypes.length > 0 && (
        <div style={{
          position: 'absolute',
          bottom: '24px',
          left: '20px',
          zIndex: 1000,
          backgroundColor: 'rgba(255, 255, 255, 0.95)',
          backdropFilter: 'blur(6px)',
          borderRadius: '8px',
          boxShadow: '0 4px 12px rgba(0, 0, 0, 0.15)',
          border: '1px solid #cbd5e1',
          width: '240px',
          maxHeight: '340px',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
          fontFamily: 'Inter, sans-serif'
        }}>
          <div
            onClick={() => setIsLegendOpen(!isLegendOpen)}
            style={{
              padding: '10px 14px',
              backgroundColor: '#f8fafc',
              borderBottom: isLegendOpen ? '1px solid #e2e8f0' : 'none',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '8px',
              userSelect: 'none'
            }}
          >
            <span style={{ fontSize: '13px', fontWeight: 700, color: '#1e293b' }}>
              Legenda de Eventos
            </span>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              {selectedEventType && onSelectEventType && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onSelectEventType('');
                  }}
                  title={`Mostrando apenas "${selectedEventType}". Clique para mostrar todos os eventos`}
                  aria-label="Mostrar todos os eventos"
                  style={{
                    padding: '3px 5px',
                    backgroundColor: '#e0f2fe',
                    color: 'var(--primary-color)',
                    border: '1px solid #bae6fd',
                    borderRadius: '4px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    cursor: 'pointer'
                  }}
                >
                  <Eye size={15} />
                </button>
              )}
              <span style={{ fontSize: '12px', color: '#64748b' }}>
                {isLegendOpen ? '▲' : '▼'}
              </span>
            </div>
          </div>

          {isLegendOpen && (
            <div style={{
              padding: '8px 10px',
              overflowY: 'auto',
              display: 'flex',
              flexDirection: 'column',
              gap: '4px'
            }}>
              {legendTypes.map(typeName => {
                const color = getEventColor(typeName);
                const isSelected = selectedEventType === typeName;
                const isDimmed = Boolean(selectedEventType) && !isSelected;

                return (
                  <div
                    key={typeName}
                    onClick={() => {
                      if (!onSelectEventType) return;
                      onSelectEventType(isSelected ? '' : typeName);
                    }}
                    title={isSelected ? `Clique para mostrar todos os eventos` : `Filtrar apenas: ${typeName}`}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '9px',
                      fontSize: '12px',
                      color: isSelected ? '#0369a1' : '#334155',
                      fontWeight: isSelected ? 700 : 400,
                      backgroundColor: isSelected ? '#e0f2fe' : 'transparent',
                      border: isSelected ? '1px solid #7dd3fc' : '1px solid transparent',
                      borderRadius: '5px',
                      padding: '4px 6px',
                      cursor: onSelectEventType ? 'pointer' : 'default',
                      opacity: isDimmed ? 0.45 : 1,
                      transition: 'background-color 0.15s ease, opacity 0.15s ease'
                    }}
                  >
                    <span style={{
                      width: '14px',
                      height: '14px',
                      borderRadius: '50%',
                      backgroundColor: color,
                      border: '2px solid #ffffff',
                      boxShadow: '0 0 0 1px #94a3b8',
                      flexShrink: 0
                    }} />
                    <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {typeName}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {showClimateHeatmap && (
        <div style={{
          position: 'absolute',
          bottom: baciaHeatmap !== 'none' && showBaciasIbge ? '175px' : '24px',
          right: '20px',
          zIndex: 1000,
          backgroundColor: 'rgba(255, 255, 255, 0.96)',
          backdropFilter: 'blur(6px)',
          padding: '12px 14px',
          borderRadius: '8px',
          boxShadow: '0 4px 12px rgba(0,0,0,0.16)',
          border: '1px solid #cbd5e1',
          fontFamily: 'Inter, sans-serif',
          maxWidth: '270px'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', marginBottom: '8px' }}>
            <h4 style={{ margin: 0, fontSize: '13px', fontWeight: 700, color: '#0f172a' }}>
              Alertas & Calor (INMET / Open-Meteo)
            </h4>
            {onCloseClimateHeatmap && (
              <button
                type="button"
                onClick={onCloseClimateHeatmap}
                title="Fechar Mapa de Calor"
                style={{ background: 'none', border: 'none', color: '#64748b', padding: '0 4px', cursor: 'pointer', fontSize: '16px', lineHeight: 1 }}
              >
                &times;
              </button>
            )}
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', fontSize: '12px', color: '#334155' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span style={{ width: '14px', height: '14px', backgroundColor: '#ef4444', border: '1px solid #b91c1c', borderRadius: '3px', flexShrink: 0 }} />
              <span><strong>Vermelho:</strong> Grande Perigo</span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span style={{ width: '14px', height: '14px', backgroundColor: '#f97316', border: '1px solid #ea580c', borderRadius: '3px', flexShrink: 0 }} />
              <span><strong>Laranja:</strong> Perigo</span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span style={{ width: '14px', height: '14px', backgroundColor: '#facc15', border: '1px solid #ca8a04', borderRadius: '3px', flexShrink: 0 }} />
              <span><strong>Amarelo:</strong> Perigo Potencial</span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span style={{ width: '14px', height: '14px', backgroundColor: '#22c55e', border: '1px solid #16a34a', borderRadius: '3px', flexShrink: 0 }} />
              <span><strong>Verde:</strong> Sem Aviso Vigente</span>
            </div>
          </div>
          {climateReport && selectedMunicipality === climateReport.municipalityName && (
            <div style={{ marginTop: '8px', paddingTop: '6px', borderTop: '1px solid #e2e8f0', fontSize: '11px', color: '#475569' }}>
              <strong>{climateReport.municipalityName}:</strong> {RISK_LEVEL_STYLES[climateReport.highestLevel].label}
              {climateReport.inmetAlerts.length > 0 ? ` (${climateReport.inmetAlerts.length} aviso(s) INMET)` : ''}
            </div>
          )}
        </div>
      )}

      {baciaHeatmap !== 'none' && showBaciasIbge && (
        <div style={{ position: 'absolute', bottom: '30px', right: '30px', zIndex: 1000, backgroundColor: 'white', padding: '12px', borderRadius: '8px', boxShadow: '0 4px 6px rgba(0,0,0,0.1)', fontFamily: 'Inter, sans-serif' }}>
          <h4 style={{ margin: '0 0 8px 0', fontSize: '14px', color: '#334155' }}>
            {baciaHeatmap === 'demanda' ? 'Demanda Hídrica (m³/s)' : 'População (2010)'}
          </h4>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', fontSize: '12px', color: '#475569' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}><span style={{ width: '16px', height: '16px', backgroundColor: '#b91c1c', borderRadius: '4px', opacity: 0.7 }}></span> {baciaHeatmap === 'demanda' ? '> 500' : '> 50 Milhões'}</div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}><span style={{ width: '16px', height: '16px', backgroundColor: '#ea580c', borderRadius: '4px', opacity: 0.7 }}></span> {baciaHeatmap === 'demanda' ? '300 - 500' : '20M - 50M'}</div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}><span style={{ width: '16px', height: '16px', backgroundColor: '#f59e0b', borderRadius: '4px', opacity: 0.7 }}></span> {baciaHeatmap === 'demanda' ? '100 - 300' : '10M - 20M'}</div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}><span style={{ width: '16px', height: '16px', backgroundColor: '#fef08a', borderRadius: '4px', opacity: 0.7, border: '1px solid #cbd5e1' }}></span> {baciaHeatmap === 'demanda' ? '< 100' : '< 10 Milhões'}</div>
          </div>
        </div>
      )}
    </div>
  );
};
