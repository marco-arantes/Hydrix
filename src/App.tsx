import { useState, useMemo, useEffect } from 'react';
import { Sidebar } from './components/Sidebar';
import { RightSidebar } from './components/RightSidebar';
import { MapArea } from './components/MapArea';
import { EventModal } from './components/EventModal';
import { useLocalStorage } from './hooks/useLocalStorage';
import type { MarkerEvent, FilterState, UserProfile } from './types';
import { supabase } from './lib/supabase';
import { Auth, UpdatePassword } from './components/Auth';
import { AdminPanel } from './components/AdminPanel';
import { LogOut, Settings, X, ShieldCheck } from 'lucide-react';
import * as XLSX from 'xlsx';
import type { MunicipalityClimateReport } from './utils/climateAlerts';
import './index.css';

const formatCityPath = (cityString: string) => {
  const cityOnly = cityString.split('-')[0].trim();
  return cityOnly
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, '-');
};

const normalizeString = (str?: string | null) => {
  if (!str) return '';
  return str.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
};

function App() {
  const [markers, setMarkers] = useState<MarkerEvent[]>([]);
  const [availableTypes, setAvailableTypes] = useState<{ id: string, name: string }[]>([]);

  const [filter, setFilter] = useState<FilterState>({
    municipality: '',
    eventType: '',
    startDate: '',
    endDate: ''
  });

  const [modalState, setModalState] = useState<{ isOpen: boolean, lat?: number, lng?: number, eventToEdit?: MarkerEvent } | null>(null);
  const [showUgrhi4, setShowUgrhi4] = useLocalStorage<boolean>('show-ugrhi4', false);
  const [isInsertMode, setIsInsertMode] = useState<boolean>(false);
  const [selectedMunicipality, setSelectedMunicipality] = useState<string | null>(null);

  // Map layer controls
  const [mapLayer, setMapLayer] = useLocalStorage<'osm' | 'satellite'>('map-layer', 'osm');
  const [showBiomas, setShowBiomas] = useLocalStorage<boolean>('show-biomas', false);
  const [showVegetation, setShowVegetation] = useLocalStorage<boolean>('show-vegetation', false);
  const [showBaciasIbge, setShowBaciasIbge] = useLocalStorage<boolean>('show-bacias-ibge', false);
  const [showMeso, setShowMeso] = useLocalStorage<boolean>('show-meso', false);
  const [baciaHeatmap, setBaciaHeatmap] = useLocalStorage<string>('bacia-heatmap', 'none');
  const [activeBacias, setActiveBacias] = useLocalStorage<string[]>('active-bacias', []);
  const [showCbhPardoSubbacias, setShowCbhPardoSubbacias] = useLocalStorage<boolean>('show-cbh-pardo-subbacias', false);
  const [showCbhPardoCorregos, setShowCbhPardoCorregos] = useLocalStorage<boolean>('show-cbh-pardo-corregos', false);
  const [activeCbhPardoSubbacias, setActiveCbhPardoSubbacias] = useLocalStorage<string[]>('active-cbh-pardo-subbacias', []);

  // Auth and Roles
  const [session, setSession] = useState<any>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [showAdminPanel, setShowAdminPanel] = useState(false);
  const [isRecoveryMode, setIsRecoveryMode] = useState(false);
  const [showInstitucional, setShowInstitucional] = useState(false);
  const [showContato, setShowContato] = useState(false);
  const [showLeftSidebar, setShowLeftSidebar] = useState(true);
  const [showRightSidebar, setShowRightSidebar] = useState(true);
  const [locateRequest, setLocateRequest] = useState<{ query: string; timestamp: number } | null>(null);
  const [showClimateHeatmap, setShowClimateHeatmap] = useState(false);
  const [climateReport, setClimateReport] = useState<MunicipalityClimateReport | null>(null);
  
  // Locked City state for URL paths
  const [lockedCityPath, setLockedCityPath] = useState<string | null>(null);

  // Read URL path for locked city
  useEffect(() => {
    const path = window.location.pathname.substring(1).trim();
    // Ignore common non-city paths if any
    if (path && !path.includes('.') && path.length > 2) {
      setLockedCityPath(path);
      // Disable UGRHI-4 by default on city routes
      setShowUgrhi4(false);
    }
  }, []);

  // Initialize session
  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session);
      if (session) fetchProfile(session.user.id, session.user.email || '', session);
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      setSession(session);

      if (_event === 'PASSWORD_RECOVERY') {
        setIsRecoveryMode(true);
      }

      if (session) {
        fetchProfile(session.user.id, session.user.email || '', session);
      } else {
        setProfile(null);
        setMarkers([]);
        setFilter({ municipality: '', eventType: '', startDate: '', endDate: '' });
        setSelectedMunicipality(null);
        setIsInsertMode(false);
      }
    });

    return () => subscription.unsubscribe();
  }, []);

  const fetchProfile = async (userId: string, email: string, currentSession?: any) => {
    const { data: roleData, error } = await supabase
      .from('user_roles')
      .select('role')
      .eq('id', userId)
      .single();

    const { data: profileData } = await supabase
      .from('user_profiles')
      .select('*')
      .eq('id', userId)
      .single();

    console.log('Fetching profile for', userId, 'Role Result:', roleData, 'Profile Result:', profileData);

    const role = (!error && roleData) ? roleData.role : 'CIDADÃO';
    const metadata = currentSession?.user?.user_metadata || {};
    const userMun = profileData?.municipality || metadata.municipality;

    setProfile({
      id: userId,
      email,
      role: role as any,
      name: profileData?.name || metadata.name,
      municipality: userMun
    });

    if (role !== 'ADMIN' && userMun) {
      setSelectedMunicipality(userMun);
      setFilter(prev => ({ ...prev, municipality: userMun }));
      
      const formattedPath = formatCityPath(userMun);
      setLockedCityPath(formattedPath);
      setShowUgrhi4(false);
      
      if (window.location.pathname !== `/${formattedPath}`) {
        window.history.pushState({}, '', `/${formattedPath}`);
      }
    }
  };

  // Fetch initial data
  useEffect(() => {
    if (!session) return;

    async function fetchData() {
      // Fetch event types
      const { data: typesData, error: typesError } = await supabase
        .from('event_types')
        .select('id, name');

      if (typesError) {
        console.error('Error fetching event types:', typesError);
      } else if (typesData) {
        const sortedTypes = [...typesData].sort((a, b) => a.name.localeCompare(b.name));
        setAvailableTypes(sortedTypes);
      }

      // Fetch markers (events) with joined event_types
      const { data: eventsData, error: eventsError } = await supabase
        .from('events')
        .select('id, event_type_id, severity, status, date, time, observation, municipality, street, street_number, complement, neighborhood, city, state, country, postal_code, photo_url, lat, lng, user_id, event_types(name)');

      if (eventsError) {
        console.error('Error fetching events:', eventsError);
        alert('Erro ao buscar eventos: ' + (eventsError.message || JSON.stringify(eventsError)));
      } else if (eventsData) {
        const formattedEvents = eventsData.map((e: any) => ({
          ...e,
          severity: e.severity || 'Baixa',
          status: e.status || 'Aberto',
          event_type_name: e.event_types?.name
        }));
        setMarkers(formattedEvents);
      }
    }

    fetchData();
  }, [session]);

  const handleMapClick = (lat: number, lng: number) => {
    setModalState({ isOpen: true, lat, lng });
  };

  const handleEditMarker = (marker: MarkerEvent) => {
    setModalState({ isOpen: true, eventToEdit: marker });
  };

  const handleSaveEvent = async (eventData: MarkerEvent) => {
    if (!session) return;

    // Strip old/display properties to avoid schema errors from cached clients
    const { event_type_name, type, ...rest } = eventData as any;
    const typeObj = availableTypes.find(t => t.id === rest.event_type_id);

    if (modalState?.eventToEdit) {
      const { id, user_id, ...updateFields } = rest;
      const { error } = await supabase
        .from('events')
        .update(updateFields)
        .eq('id', id);

      if (error) {
        console.error('Error updating event:', error);
        alert('Erro ao atualizar evento: ' + (error.message || JSON.stringify(error)));
        return;
      }

      setMarkers(prev => prev.map(m => m.id === id ? { ...m, ...updateFields, event_type_name: typeObj?.name } : m));
      setModalState(null);
      return;
    }

    // Insert into Supabase
    const eventToSave = { ...rest, user_id: session.user.id };
    const { error } = await supabase
      .from('events')
      .insert([eventToSave]);

    if (error) {
      console.error('Error saving event:', error);
      alert('Erro ao salvar evento: ' + (error.message || JSON.stringify(error)));
      return;
    }

    setMarkers([...markers, { ...eventToSave, event_type_name: typeObj?.name }]);
    setModalState(null);
  };

  const handleAddType = async (newType: string) => {
    if (!availableTypes.find(t => t.name === newType)) {
      const { data, error } = await supabase
        .from('event_types')
        .insert([{ name: newType }])
        .select('id, name')
        .single();

      if (error) {
        console.error('Error saving event type:', error);
        alert('Erro ao salvar tipo de evento.');
        return;
      }

      if (data) {
        const newTypes = [...availableTypes, data];
        newTypes.sort((a, b) => a.name.localeCompare(b.name));
        setAvailableTypes(newTypes);
      }
    }
  };

  const handleDeleteMarker = async (id: string) => {
    const { error } = await supabase
      .from('events')
      .delete()
      .eq('id', id);

    if (error) {
      console.error('Error deleting event:', error);
      alert('Erro ao deletar evento.');
      return;
    }

    setMarkers(markers.filter(marker => marker.id !== id));
  };

  // Filter markers based on sidebar state
  const filteredMarkers = useMemo(() => {
    return markers.filter(marker => {
      // Filter by municipality (ignoring case and accents, checking if one contains the other)
      if (filter.municipality) {
        const normMarker = normalizeString(marker.municipality);
        const normFilter = normalizeString(filter.municipality);
        if (!normMarker.includes(normFilter) && !normFilter.includes(normMarker)) {
          return false;
        }
      }
      // Filter by event type
      if (filter.eventType && marker.event_type_name !== filter.eventType) {
        return false;
      }
      // Filter by date range
      if (filter.startDate && marker.date < filter.startDate) {
        return false;
      }
      if (filter.endDate && marker.date > filter.endDate) {
        return false;
      }
      return true;
    });
  }, [markers, filter]);

  const handleExport = async (format: 'csv' | 'xlsx') => {
    if (filteredMarkers.length === 0) {
      alert('Nenhum dado para exportar com os filtros atuais.');
      return;
    }

    // Fetch user profiles to map names
    const { data: profiles } = await supabase.from('user_profiles').select('id, name');
    const profileMap = new Map(profiles?.map(p => [p.id, p.name]) || []);

    const formatDate = (dateStr: string) => {
      if (!dateStr) return '';
      const parts = dateStr.split('-');
      if (parts.length === 3) return `${parts[2]}/${parts[1]}/${parts[0]}`;
      return dateStr;
    };

    const sortedMarkers = [...filteredMarkers].sort((a, b) => {
      const munA = a.municipality || '';
      const munB = b.municipality || '';
      if (munA !== munB) return munA.localeCompare(munB);

      const dateA = a.date || '';
      const dateB = b.date || '';
      if (dateA !== dateB) return dateA.localeCompare(dateB);

      const timeA = a.time || '';
      const timeB = b.time || '';
      if (timeA !== timeB) return timeA.localeCompare(timeB);

      const typeA = a.event_type_name || '';
      const typeB = b.event_type_name || '';
      if (typeA !== typeB) return typeA.localeCompare(typeB);

      const userA = a.user_id ? (profileMap.get(a.user_id) || '') : '';
      const userB = b.user_id ? (profileMap.get(b.user_id) || '') : '';
      return userA.localeCompare(userB);
    });

    const dataToExport = sortedMarkers.map(m => ({
      'ID': m.id,
      'Tipo de Evento': m.event_type_name || 'Desconhecido',
      'Gravidade': m.severity || 'Baixa',
      'Status': m.status || 'Aberto',
      'Município': m.municipality,
      'Logradouro': m.street || '',
      'Número': m.street_number || '',
      'Complemento': m.complement || '',
      'Bairro': m.neighborhood || '',
      'Cidade': m.city || '',
      'Estado': m.state || '',
      'País': m.country || '',
      'CEP': m.postal_code || '',
      'Data': formatDate(m.date),
      'Hora': m.time,
      'Observação': m.observation,
      'Foto (URL)': m.photo_url || '',
      'Latitude': m.lat,
      'Longitude': m.lng,
      'Usuário Nome': m.user_id ? (profileMap.get(m.user_id) || 'Desconhecido') : ''
    }));

    const worksheet = XLSX.utils.json_to_sheet(dataToExport);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "Eventos");

    if (format === 'csv') {
      XLSX.writeFile(workbook, "Relatorio_Eventos.csv", { bookType: "csv" });
    } else {
      XLSX.writeFile(workbook, "Relatorio_Eventos.xlsx", { bookType: "xlsx" });
    }
  };

  const canDelete = profile?.role === 'ADMIN' || profile?.role === 'GESTOR';
  const canEditEvent = profile?.role === 'ADMIN' || profile?.role === 'GESTOR';

  return (
    <div className="app-wrapper" style={{ display: 'flex', flexDirection: 'column', width: '100%', height: '100vh' }}>
      <div className="top-bar">
        <div className="top-bar-left">
          <div className="logo-text">Hydrix</div>
          <button onClick={() => setShowInstitucional(true)} className="link-button">Institucional</button>
          <button onClick={() => setShowContato(true)} className="link-button">Contato</button>
        </div>
        <div className="auth-buttons-top">
          {session && !isRecoveryMode && (
            <>
              <div className="user-info-text">
                <div className="user-name">{profile?.name || profile?.email}</div>
                <div>{profile?.municipality || 'Sem município'} • {profile?.role}</div>
              </div>
              {profile?.role === 'ADMIN' && (
                <button onClick={() => setShowAdminPanel(true)} className="btn-primary">
                  <Settings size={16} /> Painel Admin
                </button>
              )}
              <button onClick={() => supabase.auth.signOut()} className="btn-danger">
                <LogOut size={16} /> Sair
              </button>
            </>
          )}
        </div>
      </div>

      <div className="app-container" style={{ display: 'flex', flex: 1 }}>

        {session && !isRecoveryMode ? (
          <>
            {showLeftSidebar && (
              <Sidebar
                filter={filter}
                setFilter={setFilter}
                markers={markers}
                availableTypes={availableTypes}
                showUgrhi4={showUgrhi4}
                setShowUgrhi4={setShowUgrhi4}
                isInsertMode={isInsertMode}
                setIsInsertMode={setIsInsertMode}
                selectedMunicipality={selectedMunicipality}
                setSelectedMunicipality={setSelectedMunicipality}
                mapLayer={mapLayer}
                setMapLayer={setMapLayer}
                showBiomas={showBiomas}
                setShowBiomas={setShowBiomas}
                showVegetation={showVegetation}
                setShowVegetation={setShowVegetation}
                showBaciasIbge={showBaciasIbge}
                setShowBaciasIbge={setShowBaciasIbge}
                showMeso={showMeso}
                setShowMeso={setShowMeso}
                baciaHeatmap={baciaHeatmap}
                setBaciaHeatmap={setBaciaHeatmap}
                activeBacias={activeBacias}
                setActiveBacias={setActiveBacias}
                showCbhPardoSubbacias={showCbhPardoSubbacias}
                setShowCbhPardoSubbacias={setShowCbhPardoSubbacias}
                showCbhPardoCorregos={showCbhPardoCorregos}
                setShowCbhPardoCorregos={setShowCbhPardoCorregos}
                activeCbhPardoSubbacias={activeCbhPardoSubbacias}
                setActiveCbhPardoSubbacias={setActiveCbhPardoSubbacias}
                userRole={profile?.role}
                userMunicipality={profile?.municipality}
                canExport={canDelete}
                onExport={handleExport}
                onShowInstitucional={() => setShowInstitucional(true)}
                onShowContato={() => setShowContato(true)}
                onCollapse={() => setShowLeftSidebar(false)}
                onLocateMunicipality={(query) => setLocateRequest({ query, timestamp: Date.now() })}
                showClimateHeatmap={showClimateHeatmap}
                onToggleClimateHeatmap={() => setShowClimateHeatmap(prev => !prev)}
                onClimateReportChange={setClimateReport}
              />
            )}

            <MapArea
              markers={filteredMarkers}
              availableTypes={availableTypes}
              onMapClick={handleMapClick}
              onEditMarker={canEditEvent ? handleEditMarker : undefined}
              onDeleteMarker={canDelete ? handleDeleteMarker : undefined}
              showUgrhi4={showUgrhi4}
              isInsertMode={isInsertMode}
              selectedMunicipality={selectedMunicipality}
              setSelectedMunicipality={setSelectedMunicipality}
              mapLayer={mapLayer}
              showBiomas={showBiomas}
              showVegetation={showVegetation}
              showBaciasIbge={showBaciasIbge}
              showMeso={showMeso}
              baciaHeatmap={baciaHeatmap}
              activeBacias={activeBacias}
              showCbhPardoSubbacias={showCbhPardoSubbacias}
              showCbhPardoCorregos={showCbhPardoCorregos}
              activeCbhPardoSubbacias={activeCbhPardoSubbacias}
              lockedCityPath={lockedCityPath}
              showLeftSidebar={showLeftSidebar}
              onShowLeftSidebar={() => setShowLeftSidebar(true)}
              showRightSidebar={showRightSidebar}
              onShowRightSidebar={() => setShowRightSidebar(true)}
              selectedEventType={filter.eventType}
              onSelectEventType={(eventType) => setFilter(prev => ({ ...prev, eventType }))}
              locateRequest={locateRequest}
              showClimateHeatmap={showClimateHeatmap}
              climateReport={climateReport}
              onCloseClimateHeatmap={() => setShowClimateHeatmap(false)}
            />

            {showRightSidebar && (
              <div className="desktop-right-sidebar">
                <RightSidebar
                  selectedMunicipality={selectedMunicipality}
                  markers={markers}
                  onCollapse={() => setShowRightSidebar(false)}
                  showClimateHeatmap={showClimateHeatmap}
                  onToggleClimateHeatmap={() => setShowClimateHeatmap(prev => !prev)}
                  onClimateReportChange={setClimateReport}
                />
              </div>
            )}
          </>
        ) : isRecoveryMode ? (
          <UpdatePassword onComplete={() => setIsRecoveryMode(false)} />
        ) : (
          <Auth />
        )}

        {modalState && (
          <EventModal
            lat={modalState.lat}
            lng={modalState.lng}
            initialEvent={modalState.eventToEdit}
            onClose={() => setModalState(null)}
            onSave={handleSaveEvent}
            availableTypes={availableTypes}
            onAddType={handleAddType}
            userMunicipality={profile?.role === 'CIDADÃO' ? profile?.municipality : undefined}
            userRole={profile?.role}
          />
        )}

        {showAdminPanel && <AdminPanel onClose={() => setShowAdminPanel(false)} />}

        {showInstitucional && (
          <div className="modal-overlay" onClick={() => setShowInstitucional(false)}>
            <div className="modal-content" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '500px' }}>
              <div className="modal-header">
                <h2>Institucional</h2>
                <button type="button" className="close-btn" onClick={() => setShowInstitucional(false)}>
                  <X size={20} />
                </button>
              </div>
              <div className="modal-body" style={{ padding: '20px' }}>
                <p style={{ fontSize: '1.1rem', lineHeight: '1.5', margin: 0, marginBottom: '20px' }}>
                  Este é um projeto de doutorado do Programa de Pós-Graduação em Tecnologia Ambiental da Universidade de Ribeirão Preto (Unaerp). A pesquisa propõe o desenvolvimento de uma plataforma para o registro, monitoramento e gestão de Eventos Críticos Hídricos, contribuindo para o fortalecimento da governança dos recursos hídricos. Utilizando tecnologias digitais e Sistemas de Informações Geográficas (SIG) para apoiar a tomada de decisão e comunicação educativa e ambiental. O projeto tem como área piloto o município de Ribeirão Preto, inserido na UGRHI 4 – Bacia do Rio Pardo, região de grande importância para o abastecimento, a agricultura e o desenvolvimento econômico. Oferecendo um modelo que poderá ser expandido para os demais municípios da Bacia do Pardo.
                </p>
                <div style={{ marginTop: '20px', padding: '15px', backgroundColor: '#f0fdf4', border: '1px solid #bbf7d0', borderRadius: '8px', display: 'flex', gap: '15px', alignItems: 'flex-start' }}>
                  <ShieldCheck size={28} color="#16a34a" style={{ flexShrink: 0, marginTop: '2px' }} />
                  <div>
                    <h3 style={{ margin: '0 0 5px 0', fontSize: '1rem', color: '#166534' }}>Proteção Intelectual Ativa</h3>
                    <p style={{ margin: 0, fontSize: '0.85rem', color: '#15803d', lineHeight: '1.4' }}>
                      Este software encontra-se em processo de registro no INPI. O acesso é restrito e monitorado para proteção de propriedade intelectual.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {showContato && (
          <div className="modal-overlay" onClick={() => setShowContato(false)}>
            <div className="modal-content" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '500px' }}>
              <div className="modal-header">
                <h2>Contato</h2>
                <button type="button" className="close-btn" onClick={() => setShowContato(false)}>
                  <X size={20} />
                </button>
              </div>
              <div className="modal-body" style={{ padding: '20px' }}>
                <p style={{ marginBottom: '15px' }}>
                  <span style={{ display: 'block', marginBottom: '8px', fontWeight: 600, fontSize: '1.1rem' }}>Contato:</span>
                  <strong>Marco Aurélio Arantes</strong><br />
                  E-mail: <a href="mailto:marantes@unaerp.br">marantes@unaerp.br</a>
                </p>
                <p style={{ margin: 0 }}>
                  <strong>Prof. Dr. Murilo Daniel de Mello Innocentini</strong><br />
                  E-mail: <a href="mailto:minnocentini@unaerp.br">minnocentini@unaerp.br</a><br />
                </p>
                <p style={{ margin: 0 }}>
                  <strong>Programa de Pós-Graduação em Tecnologia Ambiental</strong><br />
                  Universidade de Ribeirão Preto - Unaerp<br />
                  Telefone: (16) 3603-7010
                </p>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default App;
