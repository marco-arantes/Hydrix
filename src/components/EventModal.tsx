import React, { useState, useEffect } from 'react';
import { X, Plus, Camera, Trash2 } from 'lucide-react';
import { v4 as uuidv4 } from 'uuid';
import type { MarkerEvent, EventSeverity, EventStatus, UserRole } from '../types';
import { fetchLocationDetails, geocodeMunicipality } from '../utils/reverseGeocode';
import { uploadEventPhoto, validateEventPhoto } from '../utils/photoUpload';

interface EventModalProps {
  lat?: number;
  lng?: number;
  initialEvent?: MarkerEvent;
  onClose: () => void;
  onSave: (event: MarkerEvent) => Promise<void> | void;
  availableTypes: { id: string, name: string }[];
  onAddType: (newType: string) => void;
  userMunicipality?: string;
  userRole?: UserRole;
}

const normalizeString = (str?: string | null) => {
  if (!str) return '';
  return str.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
};

const getLocalDateString = () => {
  const d = new Date();
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

export const EventModal: React.FC<EventModalProps> = ({
  lat,
  lng,
  initialEvent,
  onClose,
  onSave,
  availableTypes,
  onAddType,
  userMunicipality,
  userRole
}) => {
  const isEditMode = !!initialEvent;
  const canEditAddress = userRole === 'ADMIN' || userRole === 'GESTOR';
  const canEditStatus = isEditMode && (userRole === 'ADMIN' || userRole === 'GESTOR');
  const canEditPhoto = !isEditMode || userRole === 'ADMIN' || userRole === 'GESTOR';
  const [typeId, setTypeId] = useState(initialEvent?.event_type_id || availableTypes[0]?.id || '');
  const [severity, setSeverity] = useState<EventSeverity>(initialEvent?.severity || 'Baixa');
  const [status, setStatus] = useState<EventStatus>(initialEvent?.status || 'Aberto');
  const [date, setDate] = useState(initialEvent?.date || getLocalDateString());
  const [time, setTime] = useState(
    initialEvent?.time || new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
  );
  const [observation, setObservation] = useState(initialEvent?.observation || '');
  const [photoUrl, setPhotoUrl] = useState<string>(initialEvent?.photo_url || '');
  const [selectedPhotoFile, setSelectedPhotoFile] = useState<File | null>(null);
  const [photoPreviewUrl, setPhotoPreviewUrl] = useState<string>(initialEvent?.photo_url || '');
  const [municipality, setMunicipality] = useState(initialEvent?.municipality || '');
  const [street, setStreet] = useState(initialEvent?.street || '');
  const [streetNumber, setStreetNumber] = useState(initialEvent?.street_number || '');
  const [complement, setComplement] = useState(initialEvent?.complement || '');
  const [neighborhood, setNeighborhood] = useState(initialEvent?.neighborhood || '');
  const [city, setCity] = useState(initialEvent?.city || '');
  const [stateName, setStateName] = useState(initialEvent?.state || '');
  const [country, setCountry] = useState(initialEvent?.country || '');
  const [postalCode, setPostalCode] = useState(initialEvent?.postal_code || '');
  const [formLat, setFormLat] = useState(
    initialEvent ? String(initialEvent.lat) : (lat !== undefined ? String(lat) : '')
  );
  const [formLng, setFormLng] = useState(
    initialEvent ? String(initialEvent.lng) : (lng !== undefined ? String(lng) : '')
  );

  const [isCreatingType, setIsCreatingType] = useState(false);
  const [newTypeName, setNewTypeName] = useState('');
  const [isLoadingMunicipality, setIsLoadingMunicipality] = useState(!isEditMode && lat !== undefined && lng !== undefined);
  const [isSaving, setIsSaving] = useState(false);
  const [isBlockedMunicipality, setIsBlockedMunicipality] = useState(false);

  // Auto-fetch municipality and address fields based on Geolocation if creating a new event from map click
  useEffect(() => {
    if (isEditMode || lat === undefined || lng === undefined) return;

    let active = true;
    const getLocation = async () => {
      setIsLoadingMunicipality(true);
      const details = await fetchLocationDetails(lat, lng);
      if (active) {
        setMunicipality(details.municipality);
        setStreet(details.street);
        setStreetNumber(details.street_number);
        setComplement(details.complement);
        setNeighborhood(details.neighborhood);
        setCity(details.city);
        setStateName(details.state);
        setCountry(details.country);
        setPostalCode(details.postal_code);
        setIsLoadingMunicipality(false);

        if (userMunicipality && details.municipality) {
          const normM = normalizeString(details.municipality);
          const normU = normalizeString(userMunicipality);
          if (!normM.includes(normU) && !normU.includes(normM)) {
            setIsBlockedMunicipality(true);
          } else {
            setIsBlockedMunicipality(false);
          }
        }
      }
    };
    getLocation();
    return () => { active = false; };
  }, [isEditMode, lat, lng, userMunicipality]);

  // Clean up object URL when photo preview changes or modal unmounts
  useEffect(() => {
    return () => {
      if (photoPreviewUrl && photoPreviewUrl.startsWith('blob:')) {
        URL.revokeObjectURL(photoPreviewUrl);
      }
    };
  }, [photoPreviewUrl]);

  const handlePhotoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const validationError = validateEventPhoto(file);
    if (validationError) {
      alert(validationError);
      e.target.value = '';
      return;
    }

    if (photoPreviewUrl && photoPreviewUrl.startsWith('blob:')) {
      URL.revokeObjectURL(photoPreviewUrl);
    }

    setSelectedPhotoFile(file);
    setPhotoPreviewUrl(URL.createObjectURL(file));
  };

  const handleRemovePhoto = () => {
    if (photoPreviewUrl && photoPreviewUrl.startsWith('blob:')) {
      URL.revokeObjectURL(photoPreviewUrl);
    }
    setSelectedPhotoFile(null);
    setPhotoUrl('');
    setPhotoPreviewUrl('');
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!typeId && !isCreatingType) {
      alert("Por favor, selecione ou crie um tipo de evento.");
      return;
    }

    if (userMunicipality && municipality) {
      const normM = normalizeString(municipality);
      const normU = normalizeString(userMunicipality);
      if (!normM.includes(normU) && !normU.includes(normM)) {
        alert(`Seu perfil (Cidadão) permite incluir eventos apenas no município de ${userMunicipality}.`);
        return;
      }
    }

    let finalLat = parseFloat(formLat);
    let finalLng = parseFloat(formLng);

    let finalStreet = street.trim();
    let finalStreetNumber = streetNumber.trim();
    let finalComplement = complement.trim();
    let finalNeighborhood = neighborhood.trim();
    let finalCity = city.trim();
    let finalState = stateName.trim();
    let finalCountry = country.trim();
    let finalPostalCode = postalCode.trim();

    if (isNaN(finalLat) || isNaN(finalLng)) {
      if (!municipality.trim()) {
        alert("Por favor, informe o município ou as coordenadas geográficas.");
        return;
      }
      setIsSaving(true);
      const coords = await geocodeMunicipality(municipality);
      if (coords) {
        finalLat = coords.lat;
        finalLng = coords.lng;
        if (!finalCity && !finalStreet) {
          const details = await fetchLocationDetails(finalLat, finalLng);
          finalStreet = finalStreet || details.street;
          finalStreetNumber = finalStreetNumber || details.street_number;
          finalNeighborhood = finalNeighborhood || details.neighborhood;
          finalCity = finalCity || details.city || municipality.split('-')[0].trim();
          finalState = finalState || details.state;
          finalCountry = finalCountry || details.country;
          finalPostalCode = finalPostalCode || details.postal_code;
        }
      } else {
        setIsSaving(false);
        alert("Não foi possível encontrar o município no mapa. Tente digitar o nome completo ou insira as coordenadas.");
        return;
      }
      setIsSaving(false);
    }

    setIsSaving(true);
    try {
      const eventId = initialEvent ? initialEvent.id : uuidv4();
      let finalPhotoUrl: string | null = photoUrl.trim() || null;

      if (selectedPhotoFile) {
        try {
          finalPhotoUrl = await uploadEventPhoto(selectedPhotoFile, eventId);
        } catch (uploadErr: any) {
          console.error('Error uploading event photo:', uploadErr);
          alert('Erro ao enviar a foto do evento: ' + (uploadErr?.message || 'Verifique a configuração do Storage no Supabase.'));
          return;
        }
      }

      await onSave({
        id: eventId,
        user_id: initialEvent?.user_id,
        event_type_id: typeId,
        severity,
        status,
        date,
        time,
        observation,
        municipality,
        street: finalStreet,
        street_number: finalStreetNumber,
        complement: finalComplement,
        neighborhood: finalNeighborhood,
        city: finalCity,
        state: finalState,
        country: finalCountry,
        postal_code: finalPostalCode,
        photo_url: finalPhotoUrl,
        lat: finalLat,
        lng: finalLng
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handleAddType = () => {
    if (newTypeName.trim()) {
      onAddType(newTypeName.trim());
      // Type selection will be updated via props once added to DB.
      setNewTypeName('');
      setIsCreatingType(false);
    }
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-content" onClick={(e) => e.stopPropagation()}>
        {isBlockedMunicipality ? (
          <div style={{ textAlign: 'center', padding: '20px' }}>
            <h2 style={{ marginBottom: '15px', color: '#ef4444' }}>Acesso Restrito</h2>
            <p style={{ marginBottom: '20px', fontSize: '1.1rem' }}>
              Seu perfil (Cidadão) permite incluir eventos apenas no seu município.
              <br /><br />
              <strong>Seu município:</strong> {userMunicipality}
              <br />
              <strong>Município clicado:</strong> {municipality}
            </p>
            <div style={{ display: 'flex', justifyContent: 'center' }}>
              <button
                type="button"
                className="btn-outline"
                onClick={onClose}
                style={{ padding: '10px 30px' }}
              >
                Voltar
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSave}>
            <div className="modal-header">
              <h2>{isEditMode ? 'Editar Evento Crítico' : 'Registrar Evento Crítico'}</h2>
              <button type="button" className="close-btn" onClick={onClose}>
                <X size={20} />
              </button>
            </div>

            <div className="modal-body">
              <div className="form-group">
                <label>Tipo de Evento</label>
                {!isCreatingType ? (
                  <div style={{ display: 'flex', gap: '8px' }}>
                    <select
                      value={typeId}
                      onChange={(e) => setTypeId(e.target.value)}
                      required
                    >
                      <option value="" disabled>Selecione um tipo...</option>
                      {availableTypes.map((t) => (
                        <option key={t.id} value={t.id}>{t.name}</option>
                      ))}
                    </select>
                    <button
                      type="button"
                      className="btn-outline"
                      onClick={() => setIsCreatingType(true)}
                      title="Novo Tipo"
                    >
                      <Plus size={18} />
                    </button>
                  </div>
                ) : (
                  <div className="add-type-container">
                    <input
                      type="text"
                      placeholder="Nome do novo tipo..."
                      value={newTypeName}
                      onChange={(e) => setNewTypeName(e.target.value)}
                      autoFocus
                    />
                    <button
                      type="button"
                      className="btn-primary"
                      onClick={handleAddType}
                    >
                      Salvar
                    </button>
                    <button
                      type="button"
                      className="btn-outline"
                      onClick={() => setIsCreatingType(false)}
                    >
                      Cancelar
                    </button>
                  </div>
                )}
              </div>

              <div className="form-group">
                <label>Gravidade</label>
                <select
                  value={severity}
                  onChange={(e) => setSeverity(e.target.value as EventSeverity)}
                  required
                >
                  <option value="Baixa">Baixa</option>
                  <option value="Média">Média</option>
                  <option value="Alta">Alta</option>
                </select>
              </div>

              <div className="form-group">
                <label>Status</label>
                {canEditStatus ? (
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value as EventStatus)}
                    required
                  >
                    <option value="Aberto">Aberto</option>
                    <option value="Em Atendimento">Em Atendimento</option>
                    <option value="Resolvido">Resolvido</option>
                  </select>
                ) : (
                  <input
                    type="text"
                    value={status}
                    disabled
                    style={{
                      backgroundColor: '#f1f5f9',
                      cursor: 'not-allowed',
                      color: 'var(--text-secondary)'
                    }}
                  />
                )}
              </div>

              <div className="date-time-row">
                <div className="form-group" style={{ flex: 1 }}>
                  <label>Data</label>
                  <input
                    type="date"
                    required
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                  />
                </div>
                <div className="form-group" style={{ flex: 1 }}>
                  <label>Horário</label>
                  <input
                    type="time"
                    required
                    value={time}
                    onChange={(e) => setTime(e.target.value)}
                  />
                </div>
              </div>

              <div className="form-group">
                <label>Município</label>
                <input
                  type="text"
                  required
                  value={municipality}
                  onChange={(e) => setMunicipality(e.target.value)}
                  disabled={!!userMunicipality}
                  placeholder={isLoadingMunicipality ? "Buscando localização..." : "Digite o município"}
                  className={isLoadingMunicipality ? "loading-pulse" : ""}
                  style={userMunicipality ? { backgroundColor: '#f1f5f9', cursor: 'not-allowed', color: 'var(--text-secondary)' } : {}}
                />
              </div>

              <div className="date-time-row">
                <div className="form-group" style={{ flex: 2 }}>
                  <label>Logradouro</label>
                  <input
                    type="text"
                    value={street}
                    onChange={(e) => setStreet(e.target.value)}
                    disabled={!canEditAddress}
                    placeholder={isLoadingMunicipality ? "Buscando..." : "Ex: Av. 9 de Julho"}
                    className={isLoadingMunicipality ? "loading-pulse" : ""}
                    style={!canEditAddress ? { backgroundColor: '#f1f5f9', cursor: 'not-allowed', color: 'var(--text-secondary)' } : {}}
                  />
                </div>
                <div className="form-group" style={{ flex: 1 }}>
                  <label>Número</label>
                  <input
                    type="text"
                    value={streetNumber}
                    onChange={(e) => setStreetNumber(e.target.value)}
                    disabled={!canEditAddress}
                    placeholder="Ex: 158"
                    style={!canEditAddress ? { backgroundColor: '#f1f5f9', cursor: 'not-allowed', color: 'var(--text-secondary)' } : {}}
                  />
                </div>
              </div>

              <div className="date-time-row">
                <div className="form-group" style={{ flex: 1 }}>
                  <label>Complemento</label>
                  <input
                    type="text"
                    value={complement}
                    onChange={(e) => setComplement(e.target.value)}
                    disabled={!canEditAddress}
                    placeholder="Ex: Apto 110"
                    style={!canEditAddress ? { backgroundColor: '#f1f5f9', cursor: 'not-allowed', color: 'var(--text-secondary)' } : {}}
                  />
                </div>
                <div className="form-group" style={{ flex: 1 }}>
                  <label>Bairro</label>
                  <input
                    type="text"
                    value={neighborhood}
                    onChange={(e) => setNeighborhood(e.target.value)}
                    disabled={!canEditAddress}
                    placeholder={isLoadingMunicipality ? "Buscando..." : "Ex: Centro"}
                    className={isLoadingMunicipality ? "loading-pulse" : ""}
                    style={!canEditAddress ? { backgroundColor: '#f1f5f9', cursor: 'not-allowed', color: 'var(--text-secondary)' } : {}}
                  />
                </div>
              </div>

              <div className="date-time-row">
                <div className="form-group" style={{ flex: 1 }}>
                  <label>Cidade</label>
                  <input
                    type="text"
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    disabled={!canEditAddress}
                    placeholder={isLoadingMunicipality ? "Buscando..." : "Ex: Ribeirão Preto"}
                    className={isLoadingMunicipality ? "loading-pulse" : ""}
                    style={!canEditAddress ? { backgroundColor: '#f1f5f9', cursor: 'not-allowed', color: 'var(--text-secondary)' } : {}}
                  />
                </div>
                <div className="form-group" style={{ flex: 1 }}>
                  <label>Estado</label>
                  <input
                    type="text"
                    value={stateName}
                    onChange={(e) => setStateName(e.target.value)}
                    disabled={!canEditAddress}
                    placeholder={isLoadingMunicipality ? "Buscando..." : "Ex: São Paulo"}
                    className={isLoadingMunicipality ? "loading-pulse" : ""}
                    style={!canEditAddress ? { backgroundColor: '#f1f5f9', cursor: 'not-allowed', color: 'var(--text-secondary)' } : {}}
                  />
                </div>
              </div>

              <div className="date-time-row">
                <div className="form-group" style={{ flex: 1 }}>
                  <label>CEP</label>
                  <input
                    type="text"
                    value={postalCode}
                    onChange={(e) => setPostalCode(e.target.value)}
                    disabled={!canEditAddress}
                    placeholder={isLoadingMunicipality ? "Buscando..." : "Ex: 14010-200"}
                    className={isLoadingMunicipality ? "loading-pulse" : ""}
                    style={!canEditAddress ? { backgroundColor: '#f1f5f9', cursor: 'not-allowed', color: 'var(--text-secondary)' } : {}}
                  />
                </div>
                <div className="form-group" style={{ flex: 1 }}>
                  <label>País</label>
                  <input
                    type="text"
                    value={country}
                    onChange={(e) => setCountry(e.target.value)}
                    disabled={!canEditAddress}
                    placeholder={isLoadingMunicipality ? "Buscando..." : "Ex: Brasil"}
                    className={isLoadingMunicipality ? "loading-pulse" : ""}
                    style={!canEditAddress ? { backgroundColor: '#f1f5f9', cursor: 'not-allowed', color: 'var(--text-secondary)' } : {}}
                  />
                </div>
              </div>

              <div className="date-time-row">
                <div className="form-group" style={{ flex: 1 }}>
                  <label>Latitude</label>
                  <input
                    type="number"
                    step="any"
                    value={formLat}
                    onChange={(e) => setFormLat(e.target.value)}
                    placeholder="Ex: -23.5505"
                  />
                </div>
                <div className="form-group" style={{ flex: 1 }}>
                  <label>Longitude</label>
                  <input
                    type="number"
                    step="any"
                    value={formLng}
                    onChange={(e) => setFormLng(e.target.value)}
                    placeholder="Ex: -46.6333"
                  />
                </div>
              </div>

              <div className="form-group">
                <label>Observação</label>
                <textarea
                  rows={3}
                  value={observation}
                  onChange={(e) => setObservation(e.target.value)}
                  placeholder="Detalhes adicionais do evento..."
                />
              </div>

              <div className="form-group">
                <label style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <Camera size={15} />
                  Foto do Evento
                </label>
                {canEditPhoto && (
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handlePhotoChange}
                    style={{ padding: '6px', cursor: 'pointer' }}
                  />
                )}
                {photoPreviewUrl && (
                  <div style={{ marginTop: '8px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                    <a
                      href={photoPreviewUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      title="Clique para abrir a foto em nova aba"
                      style={{ display: 'block', width: '100%' }}
                    >
                      <img
                        src={photoPreviewUrl}
                        alt="Pré-visualização da foto do evento"
                        style={{
                          width: '100%',
                          maxHeight: '160px',
                          objectFit: 'cover',
                          borderRadius: '6px',
                          border: '1px solid var(--border-color)',
                          display: 'block',
                          cursor: 'zoom-in'
                        }}
                      />
                    </a>
                    {canEditPhoto && (
                      <button
                        type="button"
                        className="btn-outline"
                        onClick={handleRemovePhoto}
                        style={{ alignSelf: 'flex-start', padding: '4px 10px', fontSize: '0.78rem', color: '#ef4444', borderColor: '#fecaca' }}
                      >
                        <Trash2 size={14} /> Remover foto
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>

            <div className="modal-footer">
              <button type="button" className="btn-outline" onClick={onClose} disabled={isSaving}>Cancelar</button>
              <button type="submit" className="btn-primary" disabled={isSaving}>
                {isSaving ? 'Salvando...' : (isEditMode ? 'Salvar' : 'Salvar Evento')}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
