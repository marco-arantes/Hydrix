export interface LocationDetails {
  municipality: string;
  street: string;
  street_number: string;
  complement: string;
  neighborhood: string;
  city: string;
  state: string;
  country: string;
  postal_code: string;
}

const EMPTY_LOCATION: LocationDetails = {
  municipality: '',
  street: '',
  street_number: '',
  complement: '',
  neighborhood: '',
  city: '',
  state: '',
  country: '',
  postal_code: ''
};

const locationDetailsCache = new Map<string, Promise<LocationDetails>>();

function cleanCityName(city?: string): string {
  if (!city) return '';
  return city
    .replace(/^Município de /i, "")
    .replace(/^Cidade de /i, "")
    .replace(/^Região Imediata de /i, "")
    .split(' - ')[0]
    .trim();
}

export async function fetchLocationDetails(lat: number, lng: number): Promise<LocationDetails> {
  const cacheKey = `${lat.toFixed(5)},${lng.toFixed(5)}`;
  if (locationDetailsCache.has(cacheKey)) {
    return locationDetailsCache.get(cacheKey)!;
  }

  const promise = (async (): Promise<LocationDetails> => {
    // 1. Tentar Photon (Komoot / OpenStreetMap geocoder aberto e de alta disponibilidade sem bloqueio 429)
    try {
      const photonUrl = `https://photon.komoot.io/reverse?lat=${lat}&lon=${lng}`;
      const response = await fetch(photonUrl);
      if (response.ok) {
        const data = await response.json();
        if (data && data.features && data.features.length > 0) {
          const props = data.features[0].properties;
          const city = cleanCityName(
            props.city || props.town || props.village || props.municipality || props.county || props.name
          );
          const state = (props.state || '').trim();
          const country = (props.country || '').trim();
          const rawName = (props.name || '').trim();
          const street = (props.street || '').trim() || (
            rawName && rawName !== city && rawName !== state && rawName !== country ? rawName : ''
          );
          const street_number = (props.housenumber || '').trim();
          const rawNeighborhood = (props.district || props.locality || '').trim();
          const neighborhood = rawNeighborhood && rawNeighborhood !== city ? rawNeighborhood : '';
          const postal_code = (props.postcode || '').trim();

          if (city || street || state || country || postal_code) {
            return {
              municipality: city,
              street,
              street_number,
              complement: '',
              neighborhood,
              city,
              state,
              country,
              postal_code
            };
          }
        }
      }
    } catch (e) {
      console.warn('Photon reverse geocode falhou, tentando fallback Nominatim...', e);
    }

    // 2. Fallback para Nominatim
    try {
      const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat}&lon=${lng}`;
      const response = await fetch(url, {
        headers: {
          'Accept-Language': 'pt-BR,pt;q=0.9',
          'User-Agent': 'Hydrix-Eco-App/1.0 (contato@hydrix.eco.br)'
        }
      });

      if (response.ok) {
        const data = await response.json();
        const address = data.address;
        if (address) {
          const city = cleanCityName(
            address.city || address.town || address.village || address.municipality || address.county
          );
          const street = (
            address.road || address.pedestrian || address.footway || address.residential || address.highway || ''
          ).trim();
          const street_number = (address.house_number || '').trim();
          const rawNeighborhood = (address.suburb || address.neighbourhood || address.quarter || '').trim();
          const neighborhood = rawNeighborhood && rawNeighborhood !== city ? rawNeighborhood : '';
          const state = (address.state || '').trim();
          const country = (address.country || '').trim();
          const postal_code = (address.postcode || '').trim();

          return {
            municipality: city,
            street,
            street_number,
            complement: '',
            neighborhood,
            city,
            state,
            country,
            postal_code
          };
        }
      }
    } catch (error) {
      console.error('Error fetching location details via Nominatim:', error);
    }

    return { ...EMPTY_LOCATION };
  })().finally(() => {
    setTimeout(() => locationDetailsCache.delete(cacheKey), 5000);
  });

  locationDetailsCache.set(cacheKey, promise);
  return promise;
}

export async function fetchMunicipality(lat: number, lng: number): Promise<string> {
  const details = await fetchLocationDetails(lat, lng);
  return details.municipality;
}

export async function geocodeMunicipality(municipality: string): Promise<{ lat: number, lng: number } | null> {
  // 1. Tentar Photon
  try {
    const photonUrl = `https://photon.komoot.io/api/?q=${encodeURIComponent(municipality)}&limit=1`;
    const response = await fetch(photonUrl);
    if (response.ok) {
      const data = await response.json();
      if (data && data.features && data.features.length > 0) {
        const coords = data.features[0].geometry?.coordinates;
        if (coords && coords.length >= 2) {
          return {
            lat: coords[1],
            lng: coords[0]
          };
        }
      }
    }
  } catch (e) {
    console.warn('Photon forward geocoding falhou, tentando Nominatim...', e);
  }

  // 2. Fallback Nominatim
  try {
    const url = `https://nominatim.openstreetmap.org/search?city=${encodeURIComponent(municipality)}&country=Brazil&format=json&limit=1`;
    const response = await fetch(url, {
      headers: {
        'Accept-Language': 'pt-BR,pt;q=0.9',
        'User-Agent': 'Hydrix-Eco-App/1.0 (contato@hydrix.eco.br)'
      }
    });

    if (response.ok) {
      const data = await response.json();
      if (data && data.length > 0) {
        return {
          lat: parseFloat(data[0].lat),
          lng: parseFloat(data[0].lon)
        };
      }
    }
    return null;
  } catch (error) {
    console.error('Error geocoding municipality:', error);
    return null;
  }
}
