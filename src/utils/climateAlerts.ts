import { geocodeMunicipality } from './reverseGeocode';

export type ClimateRiskLevel = 'normal' | 'amarelo' | 'laranja' | 'vermelho';

export interface InmetAlert {
  id: number;
  id_aviso: number;
  codigo: string;
  descricao: string;
  severidade: string;
  level: ClimateRiskLevel;
  aviso_cor: string;
  inicio: string;
  fim: string;
  riscos: string[];
  instrucoes: string[];
  municipios: string;
  estados: string;
  geocodes: string[];
  poligonoGeoJson: any | null;
  icone?: string;
  isFuturo: boolean;
}

export interface OpenMeteoCurrent {
  time: string;
  temperature: number;
  apparentTemperature: number;
  humidity: number;
  precipitation: number;
  windSpeed: number;
  windGusts: number;
  weatherCode: number;
  weatherLabel: string;
}

export interface OpenMeteoDailyDay {
  date: string;
  tempMax: number;
  tempMin: number;
  precipSum: number;
  precipProbMax: number;
  windGustsMax: number;
  uvIndexMax: number;
  weatherCode: number;
  weatherLabel: string;
  humidityMin?: number;
}

export interface OpenMeteoForecast {
  current: OpenMeteoCurrent;
  daily: OpenMeteoDailyDay[];
}

export interface OpenMeteoFlood {
  currentDischarge: number | null;
  meanDischarge: number | null;
  maxDischarge7d: number | null;
  daily: {
    date: string;
    discharge: number | null;
    mean: number | null;
    max: number | null;
  }[];
}

export interface OpenMeteoAirQuality {
  usAqi: number | null;
  europeanAqi: number | null;
  pm25: number | null;
  pm10: number | null;
  ozone: number | null;
  co: number | null;
  category: string;
  color: string;
  level: ClimateRiskLevel;
}

export interface AttentionPoint {
  id: string;
  title: string;
  level: ClimateRiskLevel;
  category: 'onda_calor' | 'tempestade' | 'umidade' | 'uv' | 'cheia' | 'ar';
  summary: string;
  source: string;
}

export interface MunicipalityClimateReport {
  municipalityName: string;
  ibgeCode?: number;
  lat: number | null;
  lng: number | null;
  inmetAlerts: InmetAlert[];
  totalBrazilInmetAlerts: number;
  forecast: OpenMeteoForecast | null;
  flood: OpenMeteoFlood | null;
  airQuality: OpenMeteoAirQuality | null;
  attentionPoints: AttentionPoint[];
  highestLevel: ClimateRiskLevel;
  inmetHighestLevel: ClimateRiskLevel;
  fetchedAt: string;
}

export const RISK_LEVEL_STYLES: Record<ClimateRiskLevel, {
  label: string;
  inmetLabel: string;
  bg: string;
  border: string;
  text: string;
  mapStroke: string;
  mapFill: string;
}> = {
  normal: {
    label: 'Sem Alerta',
    inmetLabel: 'Sem Aviso Vigente',
    bg: '#f0fdf4',
    border: '#86efac',
    text: '#166534',
    mapStroke: '#16a34a',
    mapFill: '#22c55e'
  },
  amarelo: {
    label: 'Perigo Potencial',
    inmetLabel: 'Perigo Potencial',
    bg: '#fefce8',
    border: '#facc15',
    text: '#854d0e',
    mapStroke: '#ca8a04',
    mapFill: '#facc15'
  },
  laranja: {
    label: 'Perigo',
    inmetLabel: 'Perigo',
    bg: '#fff7ed',
    border: '#fb923c',
    text: '#9a3412',
    mapStroke: '#ea580c',
    mapFill: '#f97316'
  },
  vermelho: {
    label: 'Grande Perigo',
    inmetLabel: 'Grande Perigo',
    bg: '#fef2f2',
    border: '#f87171',
    text: '#991b1b',
    mapStroke: '#b91c1c',
    mapFill: '#ef4444'
  }
};

const LEVEL_RANK: Record<ClimateRiskLevel, number> = {
  normal: 0,
  amarelo: 1,
  laranja: 2,
  vermelho: 3
};

export function maxRiskLevel(a: ClimateRiskLevel, b: ClimateRiskLevel): ClimateRiskLevel {
  return LEVEL_RANK[a] >= LEVEL_RANK[b] ? a : b;
}

export function classifyInmetSeverity(severidade?: string, avisoCor?: string): ClimateRiskLevel {
  const s = (severidade || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const c = (avisoCor || '').toUpperCase();
  if (s.includes('grande perigo') || c === '#FF0000' || c === '#E81D2C' || c === '#DC2626') return 'vermelho';
  if (s === 'perigo' || (s.includes('perigo') && !s.includes('potencial')) || c === '#FFA500' || c === '#FF8C00' || c === '#F97316') return 'laranja';
  if (s.includes('potencial') || c === '#FFFE00' || c === '#FFFF00' || c === '#FACC15') return 'amarelo';
  return 'amarelo';
}

export function getWmoWeatherDescription(code: number): string {
  const map: Record<number, string> = {
    0: 'Céu limpo',
    1: 'Predominantemente limpo',
    2: 'Parcialmente nublado',
    3: 'Nublado',
    45: 'Nevoeiro',
    48: 'Nevoeiro com geada',
    51: 'Garoa leve',
    53: 'Garoa moderada',
    55: 'Garoa intensa',
    56: 'Garoa congelante leve',
    57: 'Garoa congelante intensa',
    61: 'Chuva fraca',
    63: 'Chuva moderada',
    65: 'Chuva forte',
    66: 'Chuva congelante leve',
    67: 'Chuva congelante forte',
    71: 'Neve fraca',
    73: 'Neve moderada',
    75: 'Neve forte',
    77: 'Grãos de neve',
    80: 'Pancadas de chuva fracas',
    81: 'Pancadas de chuva moderadas',
    82: 'Pancadas de chuva violentas',
    85: 'Pancadas de neve fracas',
    86: 'Pancadas de neve fortes',
    95: 'Tempestade com trovoadas',
    96: 'Tempestade com granizo leve',
    99: 'Tempestade com granizo forte'
  };
  return map[code] ?? 'Condição variável';
}

export function classifyAirQuality(usAqi: number | null): { category: string; color: string; level: ClimateRiskLevel } {
  if (usAqi === null || isNaN(usAqi)) {
    return { category: 'Sem dados', color: '#64748b', level: 'normal' };
  }
  if (usAqi <= 50) return { category: 'Boa (0–50)', color: '#16a34a', level: 'normal' };
  if (usAqi <= 100) return { category: 'Moderada (51–100)', color: '#ca8a04', level: 'amarelo' };
  if (usAqi <= 150) return { category: 'Insalubre p/ sensíveis (101–150)', color: '#ea580c', level: 'laranja' };
  if (usAqi <= 200) return { category: 'Insalubre (151–200)', color: '#dc2626', level: 'vermelho' };
  if (usAqi <= 300) return { category: 'Muito Insalubre (201–300)', color: '#7e22ce', level: 'vermelho' };
  return { category: 'Perigosa (>300)', color: '#7f1d1d', level: 'vermelho' };
}

export function classifyUvIndex(uv: number): { label: string; color: string; level: ClimateRiskLevel } {
  if (uv >= 11) return { label: 'Extremo', color: '#7e22ce', level: 'vermelho' };
  if (uv >= 8) return { label: 'Muito Alto', color: '#dc2626', level: 'laranja' };
  if (uv >= 6) return { label: 'Alto', color: '#ea580c', level: 'amarelo' };
  if (uv >= 3) return { label: 'Moderado', color: '#ca8a04', level: 'normal' };
  return { label: 'Baixo', color: '#16a34a', level: 'normal' };
}

let inmetCache: { data: InmetAlert[]; fetchedAt: number } | null = null;
const INMET_CACHE_TTL_MS = 5 * 60 * 1000;

export async function fetchAllInmetAlerts(forceRefresh = false): Promise<InmetAlert[]> {
  if (!forceRefresh && inmetCache && Date.now() - inmetCache.fetchedAt < INMET_CACHE_TTL_MS) {
    return inmetCache.data;
  }

  try {
    const res = await fetch('https://apiprevmet3.inmet.gov.br/avisos/ativos');
    if (!res.ok) throw new Error(`INMET HTTP ${res.status}`);
    const json = await res.json();

    const mapItem = (raw: any, isFuturo: boolean): InmetAlert => {
      let poligonoGeoJson: any = null;
      if (raw.poligono) {
        try {
          poligonoGeoJson = typeof raw.poligono === 'string' ? JSON.parse(raw.poligono) : raw.poligono;
        } catch {
          poligonoGeoJson = null;
        }
      }
      const geocodes = typeof raw.geocodes === 'string'
        ? raw.geocodes.split(',').map((g: string) => g.trim()).filter(Boolean)
        : Array.isArray(raw.geocodes)
          ? raw.geocodes.map((g: any) => String(g).trim())
          : [];

      const level = classifyInmetSeverity(raw.severidade, raw.aviso_cor);

      return {
        id: raw.id,
        id_aviso: raw.id_aviso,
        codigo: raw.codigo || String(raw.id),
        descricao: raw.descricao || 'Aviso Meteorológico',
        severidade: raw.severidade || RISK_LEVEL_STYLES[level].inmetLabel,
        level,
        aviso_cor: raw.aviso_cor || RISK_LEVEL_STYLES[level].mapFill,
        inicio: raw.inicio || raw.data_inicio || '',
        fim: raw.fim || raw.data_fim || '',
        riscos: Array.isArray(raw.riscos) ? raw.riscos : (raw.riscos ? [String(raw.riscos)] : []),
        instrucoes: Array.isArray(raw.instrucoes) ? raw.instrucoes : (raw.instrucoes ? [String(raw.instrucoes)] : []),
        municipios: raw.municipios || '',
        estados: raw.estados || '',
        geocodes,
        poligonoGeoJson,
        icone: raw.icone,
        isFuturo
      };
    };

    const hojeList = Array.isArray(json.hoje) ? json.hoje.map((a: any) => mapItem(a, false)) : [];
    const futuroList = Array.isArray(json.futuro) ? json.futuro.map((a: any) => mapItem(a, true)) : [];

    // Deduplica por id_aviso caso apareça em hoje e futuro simultaneamente, priorizando hoje
    const seen = new Set<number>();
    const combined: InmetAlert[] = [];
    for (const item of [...hojeList, ...futuroList]) {
      if (!seen.has(item.id)) {
        seen.add(item.id);
        combined.push(item);
      }
    }

    inmetCache = { data: combined, fetchedAt: Date.now() };
    return combined;
  } catch (err) {
    console.error('Erro ao buscar avisos do INMET:', err);
    return inmetCache?.data || [];
  }
}

export function filterInmetAlertsForMunicipality(
  allAlerts: InmetAlert[],
  ibgeCode?: number,
  municipalityName?: string
): InmetAlert[] {
  const codeStr = ibgeCode ? String(ibgeCode).trim() : '';
  const normMuni = municipalityName
    ? municipalityName.split('-')[0].split(',')[0].trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    : '';

  return allAlerts.filter(alert => {
    if (codeStr && alert.geocodes.includes(codeStr)) {
      return true;
    }
    if (!codeStr && normMuni && alert.municipios) {
      const normList = alert.municipios.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
      return normList.includes(normMuni);
    }
    return false;
  }).sort((a, b) => LEVEL_RANK[b.level] - LEVEL_RANK[a.level]);
}

function getCentroidFromGeoJson(geoJson: any): { lat: number; lng: number } | null {
  if (!geoJson) return null;
  let sumLng = 0, sumLat = 0, count = 0;
  const walk = (c: any) => {
    if (Array.isArray(c) && typeof c[0] === 'number' && typeof c[1] === 'number') {
      sumLng += c[0];
      sumLat += c[1];
      count++;
    } else if (Array.isArray(c)) {
      for (const item of c) walk(item);
    }
  };
  if (geoJson.type === 'FeatureCollection' && Array.isArray(geoJson.features)) {
    geoJson.features.forEach((f: any) => walk(f.geometry?.coordinates));
  } else if (geoJson.geometry) {
    walk(geoJson.geometry.coordinates);
  } else if (geoJson.coordinates) {
    walk(geoJson.coordinates);
  }
  if (count === 0) return null;
  return { lat: sumLat / count, lng: sumLng / count };
}

async function resolveMunicipalityCoords(municipalityName: string, ibgeCode?: number): Promise<{ lat: number; lng: number } | null> {
  if (ibgeCode) {
    try {
      const res = await fetch(`https://servicodados.ibge.gov.br/api/v3/malhas/municipios/${ibgeCode}?formato=application/vnd.geo+json&qualidade=minima`);
      if (res.ok) {
        const geo = await res.json();
        const center = getCentroidFromGeoJson(geo);
        if (center) return center;
      }
    } catch {
      // Fallback abaixo
    }
  }
  return geocodeMunicipality(`${municipalityName}, Brasil`);
}

function buildAttentionPoints(
  forecast: OpenMeteoForecast | null,
  flood: OpenMeteoFlood | null,
  airQuality: OpenMeteoAirQuality | null
): AttentionPoint[] {
  const points: AttentionPoint[] = [];

  if (forecast) {
    // 1. Onda de Calor (aproximação nos próximos 7 dias)
    const hotDays35 = forecast.daily.filter(d => d.tempMax >= 35);
    const maxTemp7d = Math.max(...forecast.daily.map(d => d.tempMax));
    let maxConsecutiveHot = 0;
    let currentStreak = 0;
    for (const d of forecast.daily) {
      if (d.tempMax >= 35) {
        currentStreak++;
        if (currentStreak > maxConsecutiveHot) maxConsecutiveHot = currentStreak;
      } else {
        currentStreak = 0;
      }
    }

    if (maxTemp7d >= 38 || maxConsecutiveHot >= 5) {
      points.push({
        id: 'heatwave',
        title: 'Aproximação de Onda de Calor Intensa',
        level: 'vermelho',
        category: 'onda_calor',
        summary: `Previsão de máxima de até ${maxTemp7d.toFixed(1)}°C (${hotDays35.length} dias acima de 35°C nos próximos 7 dias). Risco elevado de estresse térmico e sobrecarga de demanda hídrica.`,
        source: 'Open-Meteo (Previsão 7 dias)'
      });
    } else if (maxConsecutiveHot >= 3 || maxTemp7d >= 36) {
      points.push({
        id: 'heatwave',
        title: 'Aproximação de Onda de Calor',
        level: 'laranja',
        category: 'onda_calor',
        summary: `Temperaturas máximas previstas até ${maxTemp7d.toFixed(1)}°C com ${maxConsecutiveHot} dias consecutivos ≥ 35°C.`,
        source: 'Open-Meteo (Previsão 7 dias)'
      });
    } else if (maxTemp7d >= 33) {
      points.push({
        id: 'heat-attention',
        title: 'Calor Elevado Previsto',
        level: 'amarelo',
        category: 'onda_calor',
        summary: `Máximas previstas de até ${maxTemp7d.toFixed(1)}°C nos próximos dias.`,
        source: 'Open-Meteo (Previsão 7 dias)'
      });
    }

    // 2. Tempestades / Chuva Forte / Rajadas de Vento
    const maxRainDay = forecast.daily.reduce((acc, d) => (d.precipSum > acc.precipSum ? d : acc), forecast.daily[0]);
    const maxGustDay = forecast.daily.reduce((acc, d) => (d.windGustsMax > acc.windGustsMax ? d : acc), forecast.daily[0]);
    const stormDays = forecast.daily.filter(d => d.weatherCode >= 95);

    if (maxRainDay.precipSum >= 50 || maxGustDay.windGustsMax >= 75 || stormDays.some(d => d.weatherCode === 99)) {
      points.push({
        id: 'storm',
        title: 'Risco Elevado de Tempestade / Acumulado Intenso',
        level: 'vermelho',
        category: 'tempestade',
        summary: `Pico previsto de ${maxRainDay.precipSum.toFixed(1)} mm em ${maxRainDay.date.split('-').reverse().join('/')} e rajadas de até ${Math.round(maxGustDay.windGustsMax)} km/h. Risco de alagamentos e enxurradas.`,
        source: 'Open-Meteo (Previsão 7 dias)'
      });
    } else if (maxRainDay.precipSum >= 30 || maxGustDay.windGustsMax >= 60 || stormDays.length > 0) {
      points.push({
        id: 'storm',
        title: 'Aproximação de Tempestade / Chuva Forte',
        level: 'laranja',
        category: 'tempestade',
        summary: `Previsão de até ${maxRainDay.precipSum.toFixed(1)} mm (${maxRainDay.precipProbMax}% prob.) em ${maxRainDay.date.split('-').reverse().join('/')} com rajadas de ${Math.round(maxGustDay.windGustsMax)} km/h.`,
        source: 'Open-Meteo (Previsão 7 dias)'
      });
    } else if (maxRainDay.precipSum >= 15 && maxRainDay.precipProbMax >= 60) {
      points.push({
        id: 'rain',
        title: 'Chuva Moderada Prevista',
        level: 'amarelo',
        category: 'tempestade',
        summary: `Acumulado previsto de ${maxRainDay.precipSum.toFixed(1)} mm (${maxRainDay.precipProbMax}% prob.) em ${maxRainDay.date.split('-').reverse().join('/')}.`,
        source: 'Open-Meteo (Previsão 7 dias)'
      });
    }

    // 3. Baixa Umidade (Escala OMS / Defesa Civil)
    const minHumidityValues = [
      forecast.current.humidity,
      ...forecast.daily.map(d => d.humidityMin).filter((v): v is number => typeof v === 'number')
    ];
    const minHumidity = Math.min(...minHumidityValues);

    if (minHumidity < 12) {
      points.push({
        id: 'humidity',
        title: 'Estado de Emergência — Umidade Crítica (OMS)',
        level: 'vermelho',
        category: 'umidade',
        summary: `Umidade relativa mínima prevista de ${Math.round(minHumidity)}% (< 12%). Risco extremo de incêndios e problemas respiratórios.`,
        source: 'Open-Meteo / Critério OMS'
      });
    } else if (minHumidity < 20) {
      points.push({
        id: 'humidity',
        title: 'Estado de Alerta — Baixa Umidade (OMS)',
        level: 'laranja',
        category: 'umidade',
        summary: `Umidade relativa mínima prevista de ${Math.round(minHumidity)}% (entre 12% e 20%).`,
        source: 'Open-Meteo / Critério OMS'
      });
    } else if (minHumidity < 30) {
      points.push({
        id: 'humidity',
        title: 'Estado de Atenção — Umidade Baixa (OMS)',
        level: 'amarelo',
        category: 'umidade',
        summary: `Umidade relativa mínima prevista de ${Math.round(minHumidity)}% (entre 20% e 30%).`,
        source: 'Open-Meteo / Critério OMS'
      });
    }

    // 4. Índice UV (Escala OMS)
    const maxUv = Math.max(...forecast.daily.map(d => d.uvIndexMax));
    const uvInfo = classifyUvIndex(maxUv);
    if (uvInfo.level !== 'normal') {
      points.push({
        id: 'uv',
        title: `Índice UV ${uvInfo.label} (OMS)`,
        level: uvInfo.level,
        category: 'uv',
        summary: `Índice ultravioleta máximo previsto de ${maxUv.toFixed(1)} nos próximos dias.`,
        source: 'Open-Meteo / Escala OMS'
      });
    }
  }

  // 5. Vazão Fluvial (Open-Meteo Flood / GloFAS)
  if (flood && flood.maxDischarge7d !== null && flood.meanDischarge !== null && flood.meanDischarge > 0) {
    const ratio = flood.maxDischarge7d / flood.meanDischarge;
    if (ratio >= 2.0) {
      points.push({
        id: 'flood',
        title: 'Tendência de Elevação Fluvial Acentuada',
        level: 'vermelho',
        category: 'cheia',
        summary: `Vazão máxima estimada de ${flood.maxDischarge7d.toFixed(1)} m³/s (${ratio.toFixed(1)}× acima da média local de ${flood.meanDischarge.toFixed(1)} m³/s). Atenção para cheias.`,
        source: 'Open-Meteo Flood (GloFAS)'
      });
    } else if (ratio >= 1.5) {
      points.push({
        id: 'flood',
        title: 'Aumento de Vazão Fluvial Previsto',
        level: 'laranja',
        category: 'cheia',
        summary: `Vazão máxima estimada de ${flood.maxDischarge7d.toFixed(1)} m³/s (${ratio.toFixed(1)}× a média local de ${flood.meanDischarge.toFixed(1)} m³/s).`,
        source: 'Open-Meteo Flood (GloFAS)'
      });
    }
  }

  // 6. Qualidade do Ar (US EPA AQI)
  if (airQuality && airQuality.level !== 'normal') {
    points.push({
      id: 'air-quality',
      title: `Qualidade do Ar: ${airQuality.category}`,
      level: airQuality.level,
      category: 'ar',
      summary: `US AQI atual em ${airQuality.usAqi ?? 'N/A'} (PM2.5: ${airQuality.pm25?.toFixed(1) ?? 'N/A'} µg/m³, PM10: ${airQuality.pm10?.toFixed(1) ?? 'N/A'} µg/m³).`,
      source: 'Open-Meteo Air Quality / EPA'
    });
  }

  return points.sort((a, b) => LEVEL_RANK[b.level] - LEVEL_RANK[a.level]);
}

export async function fetchMunicipalityClimateReport(
  municipalityName: string,
  ibgeCode?: number,
  knownLat?: number,
  knownLng?: number
): Promise<MunicipalityClimateReport> {
  const coords = (knownLat !== undefined && knownLng !== undefined)
    ? { lat: knownLat, lng: knownLng }
    : await resolveMunicipalityCoords(municipalityName, ibgeCode);

  const lat = coords?.lat ?? null;
  const lng = coords?.lng ?? null;

  const forecastUrl = lat !== null && lng !== null
    ? `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lng}&current=temperature_2m,relative_humidity_2m,apparent_temperature,precipitation,weather_code,wind_speed_10m,wind_gusts_10m&hourly=relative_humidity_2m&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max,uv_index_max,wind_gusts_10m_max&timezone=America/Sao_Paulo&forecast_days=7`
    : null;

  const floodUrl = lat !== null && lng !== null
    ? `https://flood-api.open-meteo.com/v1/flood?latitude=${lat}&longitude=${lng}&daily=river_discharge,river_discharge_mean,river_discharge_max&forecast_days=7`
    : null;

  const airUrl = lat !== null && lng !== null
    ? `https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${lat}&longitude=${lng}&current=us_aqi,european_aqi,pm10,pm2_5,ozone,carbon_monoxide&timezone=America/Sao_Paulo`
    : null;

  const [inmetRes, forecastRes, floodRes, airRes] = await Promise.allSettled([
    fetchAllInmetAlerts(),
    forecastUrl ? fetch(forecastUrl).then(r => r.ok ? r.json() : null) : Promise.resolve(null),
    floodUrl ? fetch(floodUrl).then(r => r.ok ? r.json() : null) : Promise.resolve(null),
    airUrl ? fetch(airUrl).then(r => r.ok ? r.json() : null) : Promise.resolve(null)
  ]);

  const allInmet = inmetRes.status === 'fulfilled' ? inmetRes.value : [];
  const inmetAlerts = filterInmetAlertsForMunicipality(allInmet, ibgeCode, municipalityName);

  // Parse Open-Meteo Forecast
  let forecast: OpenMeteoForecast | null = null;
  if (forecastRes.status === 'fulfilled' && forecastRes.value?.current && forecastRes.value?.daily) {
    const raw = forecastRes.value;
    const c = raw.current;
    const d = raw.daily;

    // Calcula umidade mínima por dia a partir da série horária
    const minHumByDate = new Map<string, number>();
    if (raw.hourly?.time && raw.hourly?.relative_humidity_2m) {
      for (let i = 0; i < raw.hourly.time.length; i++) {
        const dayStr = String(raw.hourly.time[i]).slice(0, 10);
        const hum = raw.hourly.relative_humidity_2m[i];
        if (typeof hum === 'number') {
          const prev = minHumByDate.get(dayStr);
          if (prev === undefined || hum < prev) minHumByDate.set(dayStr, hum);
        }
      }
    }

    forecast = {
      current: {
        time: c.time,
        temperature: c.temperature_2m,
        apparentTemperature: c.apparent_temperature,
        humidity: c.relative_humidity_2m,
        precipitation: c.precipitation,
        windSpeed: c.wind_speed_10m,
        windGusts: c.wind_gusts_10m,
        weatherCode: c.weather_code,
        weatherLabel: getWmoWeatherDescription(c.weather_code)
      },
      daily: (d.time || []).map((date: string, idx: number) => ({
        date,
        tempMax: d.temperature_2m_max?.[idx] ?? 0,
        tempMin: d.temperature_2m_min?.[idx] ?? 0,
        precipSum: d.precipitation_sum?.[idx] ?? 0,
        precipProbMax: d.precipitation_probability_max?.[idx] ?? 0,
        windGustsMax: d.wind_gusts_10m_max?.[idx] ?? 0,
        uvIndexMax: d.uv_index_max?.[idx] ?? 0,
        weatherCode: d.weather_code?.[idx] ?? 0,
        weatherLabel: getWmoWeatherDescription(d.weather_code?.[idx] ?? 0),
        humidityMin: minHumByDate.get(date)
      }))
    };
  }

  // Parse Open-Meteo Flood
  let flood: OpenMeteoFlood | null = null;
  if (floodRes.status === 'fulfilled' && floodRes.value?.daily?.time) {
    const d = floodRes.value.daily;
    const daily = d.time.map((date: string, i: number) => ({
      date,
      discharge: d.river_discharge?.[i] ?? null,
      mean: d.river_discharge_mean?.[i] ?? null,
      max: d.river_discharge_max?.[i] ?? null
    }));
    const validDischarges = daily.map((x: any) => x.discharge).filter((v: any): v is number => typeof v === 'number');
    const validMeans = daily.map((x: any) => x.mean).filter((v: any): v is number => typeof v === 'number');
    flood = {
      currentDischarge: validDischarges[0] ?? null,
      meanDischarge: validMeans.length > 0 ? validMeans.reduce((a: number, b: number) => a + b, 0) / validMeans.length : null,
      maxDischarge7d: validDischarges.length > 0 ? Math.max(...validDischarges) : null,
      daily
    };
  }

  // Parse Open-Meteo Air Quality
  let airQuality: OpenMeteoAirQuality | null = null;
  if (airRes.status === 'fulfilled' && airRes.value?.current) {
    const c = airRes.value.current;
    const usAqi = typeof c.us_aqi === 'number' ? c.us_aqi : null;
    const cls = classifyAirQuality(usAqi);
    airQuality = {
      usAqi,
      europeanAqi: typeof c.european_aqi === 'number' ? c.european_aqi : null,
      pm25: typeof c.pm2_5 === 'number' ? c.pm2_5 : null,
      pm10: typeof c.pm10 === 'number' ? c.pm10 : null,
      ozone: typeof c.ozone === 'number' ? c.ozone : null,
      co: typeof c.carbon_monoxide === 'number' ? c.carbon_monoxide : null,
      category: cls.category,
      color: cls.color,
      level: cls.level
    };
  }

  const attentionPoints = buildAttentionPoints(forecast, flood, airQuality);

  let inmetHighestLevel: ClimateRiskLevel = 'normal';
  for (const a of inmetAlerts) {
    inmetHighestLevel = maxRiskLevel(inmetHighestLevel, a.level);
  }

  let highestLevel: ClimateRiskLevel = inmetHighestLevel;
  for (const p of attentionPoints) {
    highestLevel = maxRiskLevel(highestLevel, p.level);
  }

  return {
    municipalityName,
    ibgeCode,
    lat,
    lng,
    inmetAlerts,
    totalBrazilInmetAlerts: allInmet.length,
    forecast,
    flood,
    airQuality,
    attentionPoints,
    highestLevel,
    inmetHighestLevel,
    fetchedAt: new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
  };
}
