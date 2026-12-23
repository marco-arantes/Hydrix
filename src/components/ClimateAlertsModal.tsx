import React from 'react';
import {
  X,
  AlertTriangle,
  CloudRain,
  Thermometer,
  Wind,
  Droplets,
  Waves,
  Activity,
  ExternalLink,
  Flame,
  ShieldAlert,
  RefreshCw,
  Map as MapIcon
} from 'lucide-react';
import {
  RISK_LEVEL_STYLES,
  classifyUvIndex,
  type MunicipalityClimateReport
} from '../utils/climateAlerts';
import type { IBGEMunicipio, IBGEStats } from '../utils/ibge';
import { getMunicipalityUf } from '../utils/ibge';

interface ClimateAlertsModalProps {
  municipalityName: string;
  ibgeData: IBGEMunicipio | null;
  ibgeStats: IBGEStats | null;
  report: MunicipalityClimateReport | null;
  loading: boolean;
  showClimateHeatmap: boolean;
  onToggleClimateHeatmap: () => void;
  onRefresh: () => void;
  onClose: () => void;
}

export const ClimateAlertsModal: React.FC<ClimateAlertsModalProps> = ({
  municipalityName,
  ibgeData,
  ibgeStats,
  report,
  loading,
  showClimateHeatmap,
  onToggleClimateHeatmap,
  onRefresh,
  onClose
}) => {
  const uf = getMunicipalityUf(ibgeData);
  const overallStyle = RISK_LEVEL_STYLES[report?.highestLevel || 'normal'];

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div
        className="modal-content"
        onClick={(e) => e.stopPropagation()}
        style={{ maxWidth: '820px', width: '95%', maxHeight: '92vh' }}
      >
        <div className="modal-header" style={{ backgroundColor: overallStyle.bg, borderBottom: `2px solid ${overallStyle.border}` }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              <AlertTriangle size={20} color={overallStyle.text} />
              <h2 style={{ margin: 0, color: '#0f172a', fontSize: '1.15rem' }}>
                Avisos Climáticos — {municipalityName}{uf ? ` (${uf.sigla})` : ''}
              </h2>
              {report && (
                <span style={{
                  fontSize: '0.75rem',
                  fontWeight: 700,
                  padding: '2px 10px',
                  borderRadius: '999px',
                  backgroundColor: overallStyle.mapFill,
                  color: report.highestLevel === 'amarelo' ? '#422006' : '#ffffff',
                  border: `1px solid ${overallStyle.mapStroke}`
                }}>
                  {overallStyle.label}
                </span>
              )}
            </div>
            <span style={{ fontSize: '0.75rem', color: '#475569' }}>
              {ibgeStats?.codigo ? `Código IBGE: ${ibgeStats.codigo}` : ''}
              {report?.fetchedAt ? ` • Atualizado às ${report.fetchedAt}` : ''}
            </span>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <button
              type="button"
              onClick={onToggleClimateHeatmap}
              className={showClimateHeatmap ? 'btn-primary' : 'btn-outline'}
              style={{ fontSize: '0.78rem', padding: '6px 10px', backgroundColor: showClimateHeatmap ? '#ea580c' : '#fff' }}
              title="Exibir/ocultar polígonos oficiais INMET e Mapa de Calor no mapa"
            >
              <MapIcon size={15} />
              {showClimateHeatmap ? 'Ocultar Mapa de Calor' : 'Ver Mapa de Calor'}
            </button>
            <button
              type="button"
              className="btn-outline"
              onClick={onRefresh}
              disabled={loading}
              style={{ padding: '6px 8px', backgroundColor: '#fff' }}
              title="Atualizar dados agora"
            >
              <RefreshCw size={15} className={loading ? 'loading-pulse' : ''} />
            </button>
            <button type="button" className="close-btn" onClick={onClose}>
              <X size={20} />
            </button>
          </div>
        </div>

        <div className="modal-body" style={{ padding: '1.25rem 1.5rem', gap: '1.25rem' }}>
          {/* Legenda Padrão Oficial INMET / Defesa Civil */}
          <div style={{
            padding: '10px 14px',
            backgroundColor: '#f8fafc',
            border: '1px solid #e2e8f0',
            borderRadius: '8px',
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '10px'
          }}>
            <span style={{ fontSize: '0.78rem', fontWeight: 700, color: '#334155' }}>
              Legenda Padrão INMET / Alertas:
            </span>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '12px', fontSize: '0.76rem', color: '#334155' }}>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                <span style={{ width: '12px', height: '12px', borderRadius: '3px', backgroundColor: '#22c55e', border: '1px solid #16a34a' }} />
                Verde = Sem Aviso
              </span>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                <span style={{ width: '12px', height: '12px', borderRadius: '3px', backgroundColor: '#facc15', border: '1px solid #ca8a04' }} />
                Amarelo = Perigo Potencial
              </span>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                <span style={{ width: '12px', height: '12px', borderRadius: '3px', backgroundColor: '#f97316', border: '1px solid #ea580c' }} />
                Laranja = Perigo
              </span>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                <span style={{ width: '12px', height: '12px', borderRadius: '3px', backgroundColor: '#ef4444', border: '1px solid #b91c1c' }} />
                Vermelho = Grande Perigo
              </span>
            </div>
          </div>

          {loading ? (
            <div style={{ textAlign: 'center', padding: '2.5rem 1rem', color: 'var(--text-secondary)' }}>
              <p style={{ fontSize: '0.95rem', fontWeight: 500 }}>
                Consultando APIs ao vivo (INMET, Open-Meteo Clima, Vazão Fluvial, Qualidade do Ar e IBGE)...
              </p>
            </div>
          ) : !report ? (
            <div style={{ textAlign: 'center', padding: '2rem', color: '#ef4444' }}>
              Não foi possível carregar os dados climáticos para este município.
            </div>
          ) : (
            <>
              {/* 1. AVISOS OFICIAIS INMET */}
              <section>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.6rem', flexWrap: 'wrap', gap: '8px' }}>
                  <h3 style={{ fontSize: '1rem', fontWeight: 700, color: '#0f172a', display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <ShieldAlert size={18} color="#ea580c" />
                    Avisos Meteorológicos Oficiais (INMET)
                  </h3>
                  <div style={{ display: 'flex', gap: '10px', fontSize: '0.75rem' }}>
                    <a href="https://avisos.inmet.gov.br/" target="_blank" rel="noopener noreferrer" style={{ color: 'var(--primary-color)', display: 'inline-flex', alignItems: 'center', gap: '3px' }}>
                      Portal INMET <ExternalLink size={12} />
                    </a>
                    <a href="https://apiprevmet3.inmet.gov.br/avisos/rss" target="_blank" rel="noopener noreferrer" style={{ color: 'var(--primary-color)', display: 'inline-flex', alignItems: 'center', gap: '3px' }}>
                      Feed RSS <ExternalLink size={12} />
                    </a>
                  </div>
                </div>

                {report.inmetAlerts.length > 0 ? (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                    {report.inmetAlerts.map(alert => {
                      const st = RISK_LEVEL_STYLES[alert.level];
                      return (
                        <div key={alert.id} style={{
                          padding: '12px 14px',
                          backgroundColor: st.bg,
                          border: `1px solid ${st.border}`,
                          borderLeft: `6px solid ${st.mapFill}`,
                          borderRadius: '8px'
                        }}>
                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px', flexWrap: 'wrap' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                              {alert.icone && (
                                <img src={alert.icone} alt={alert.descricao} style={{ width: '28px', height: '28px', objectFit: 'contain' }} />
                              )}
                              <div>
                                <strong style={{ fontSize: '0.95rem', color: '#0f172a' }}>{alert.descricao}</strong>
                                <span style={{
                                  marginLeft: '8px',
                                  fontSize: '0.72rem',
                                  fontWeight: 700,
                                  padding: '2px 8px',
                                  borderRadius: '999px',
                                  backgroundColor: st.mapFill,
                                  color: alert.level === 'amarelo' ? '#422006' : '#fff'
                                }}>
                                  {alert.severidade}
                                </span>
                                {alert.isFuturo && (
                                  <span style={{
                                    marginLeft: '6px',
                                    fontSize: '0.7rem',
                                    fontWeight: 600,
                                    padding: '2px 6px',
                                    borderRadius: '4px',
                                    backgroundColor: '#e2e8f0',
                                    color: '#334155'
                                  }}>
                                    Previsto / Aproximação
                                  </span>
                                )}
                              </div>
                            </div>
                            <span style={{ fontSize: '0.75rem', color: '#475569', fontWeight: 500 }}>
                              Vigência: {alert.inicio} até {alert.fim}
                            </span>
                          </div>

                          {alert.riscos.length > 0 && (
                            <div style={{ marginTop: '8px', fontSize: '0.82rem', color: '#1e293b' }}>
                              <strong>Riscos Potenciais:</strong>
                              <ul style={{ margin: '4px 0 0 18px', padding: 0 }}>
                                {alert.riscos.map((r, i) => <li key={i}>{r}</li>)}
                              </ul>
                            </div>
                          )}

                          {alert.instrucoes.length > 0 && (
                            <div style={{ marginTop: '8px', fontSize: '0.78rem', color: '#475569' }}>
                              <strong>Instruções (INMET / Defesa Civil):</strong>
                              <ul style={{ margin: '4px 0 0 18px', padding: 0 }}>
                                {alert.instrucoes.map((inst, i) => <li key={i}>{inst}</li>)}
                              </ul>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div style={{
                    padding: '12px 14px',
                    backgroundColor: '#f0fdf4',
                    border: '1px solid #86efac',
                    borderRadius: '8px',
                    fontSize: '0.85rem',
                    color: '#166534'
                  }}>
                    <strong>Sem avisos meteorológicos ativos do INMET</strong> para {municipalityName} neste momento.
                    {report.totalBrazilInmetAlerts > 0 && (
                      <span style={{ display: 'block', fontSize: '0.76rem', color: '#15803d', marginTop: '4px' }}>
                        ({report.totalBrazilInmetAlerts} avisos oficiais ativos em outras regiões do Brasil — ative “Ver Mapa de Calor” para visualizar os polígonos no mapa.)
                      </span>
                    )}
                  </div>
                )}
              </section>

              {/* 2. PONTOS DE ATENÇÃO E APROXIMAÇÃO DE EXTREMOS (OPEN-METEO) */}
              <section>
                <h3 style={{ fontSize: '1rem', fontWeight: 700, color: '#0f172a', display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '0.6rem' }}>
                  <Flame size={18} color="#dc2626" />
                  Pontos de Atenção e Aproximação de Fenômenos (Open-Meteo / OMS / EPA)
                </h3>
                {report.attentionPoints.length > 0 ? (
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '0.65rem' }}>
                    {report.attentionPoints.map(pt => {
                      const st = RISK_LEVEL_STYLES[pt.level];
                      return (
                        <div key={pt.id} style={{
                          padding: '10px 12px',
                          backgroundColor: st.bg,
                          border: `1px solid ${st.border}`,
                          borderLeft: `5px solid ${st.mapFill}`,
                          borderRadius: '8px'
                        }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '6px' }}>
                            <strong style={{ fontSize: '0.85rem', color: st.text }}>{pt.title}</strong>
                            <span style={{
                              fontSize: '0.68rem',
                              fontWeight: 700,
                              padding: '2px 6px',
                              borderRadius: '4px',
                              backgroundColor: st.mapFill,
                              color: pt.level === 'amarelo' ? '#422006' : '#fff',
                              flexShrink: 0
                            }}>
                              {st.label}
                            </span>
                          </div>
                          <p style={{ margin: '5px 0 4px 0', fontSize: '0.8rem', color: '#334155', lineHeight: 1.4 }}>
                            {pt.summary}
                          </p>
                          <span style={{ fontSize: '0.7rem', color: '#64748b' }}>Fonte: {pt.source}</span>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div style={{ padding: '10px 12px', backgroundColor: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '8px', fontSize: '0.83rem', color: '#475569' }}>
                    Nenhum ponto de atenção extremo detectado na previsão dos próximos 7 dias (sem previsão de onda de calor intensa, tempestade severa, umidade crítica ou pico fluvial).
                  </div>
                )}
              </section>

              {/* 3. CONDIÇÕES ATUAIS + VAZÃO FLUVIAL + QUALIDADE DO AR */}
              {report.forecast && (
                <section>
                  <h3 style={{ fontSize: '1rem', fontWeight: 700, color: '#0f172a', display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '0.6rem' }}>
                    <CloudRain size={18} color="#0284c7" />
                    Condições Atuais e Indicadores Ambientais (Open-Meteo)
                  </h3>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '0.65rem' }}>
                    <div style={{ padding: '10px', backgroundColor: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '8px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '5px', fontSize: '0.75rem', color: '#64748b' }}>
                        <Thermometer size={14} color="#ef4444" /> Temperatura
                      </div>
                      <div style={{ fontSize: '1.2rem', fontWeight: 700, color: '#0f172a', marginTop: '3px' }}>
                        {report.forecast.current.temperature.toFixed(1)}°C
                      </div>
                      <div style={{ fontSize: '0.72rem', color: '#64748b' }}>
                        Sensação: {report.forecast.current.apparentTemperature.toFixed(1)}°C • {report.forecast.current.weatherLabel}
                      </div>
                    </div>

                    <div style={{ padding: '10px', backgroundColor: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '8px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '5px', fontSize: '0.75rem', color: '#64748b' }}>
                        <Droplets size={14} color="#0284c7" /> Umidade / Chuva
                      </div>
                      <div style={{ fontSize: '1.2rem', fontWeight: 700, color: '#0f172a', marginTop: '3px' }}>
                        {Math.round(report.forecast.current.humidity)}%
                      </div>
                      <div style={{ fontSize: '0.72rem', color: '#64748b' }}>
                        Chuva atual: {report.forecast.current.precipitation.toFixed(1)} mm
                      </div>
                    </div>

                    <div style={{ padding: '10px', backgroundColor: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '8px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '5px', fontSize: '0.75rem', color: '#64748b' }}>
                        <Wind size={14} color="#0d9488" /> Vento / Rajadas
                      </div>
                      <div style={{ fontSize: '1.2rem', fontWeight: 700, color: '#0f172a', marginTop: '3px' }}>
                        {Math.round(report.forecast.current.windSpeed)} km/h
                      </div>
                      <div style={{ fontSize: '0.72rem', color: '#64748b' }}>
                        Rajadas: {Math.round(report.forecast.current.windGusts)} km/h
                      </div>
                    </div>

                    {report.flood && (
                      <div style={{ padding: '10px', backgroundColor: '#f0f9ff', border: '1px solid #bae6fd', borderRadius: '8px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '5px', fontSize: '0.75rem', color: '#0369a1' }}>
                          <Waves size={14} color="#0284c7" /> Vazão Fluvial (GloFAS)
                        </div>
                        <div style={{ fontSize: '1.15rem', fontWeight: 700, color: '#0f172a', marginTop: '3px' }}>
                          {report.flood.currentDischarge !== null ? `${report.flood.currentDischarge.toFixed(1)} m³/s` : 'N/A'}
                        </div>
                        <div style={{ fontSize: '0.72rem', color: '#0369a1' }}>
                          Pico 7d: {report.flood.maxDischarge7d !== null ? `${report.flood.maxDischarge7d.toFixed(1)} m³/s` : 'N/A'}
                          {report.flood.meanDischarge !== null ? ` • Média: ${report.flood.meanDischarge.toFixed(1)}` : ''}
                        </div>
                      </div>
                    )}

                    {report.airQuality && (
                      <div style={{ padding: '10px', backgroundColor: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '8px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '5px', fontSize: '0.75rem', color: '#64748b' }}>
                          <Activity size={14} color={report.airQuality.color} /> Qualidade do Ar (EPA)
                        </div>
                        <div style={{ fontSize: '1.15rem', fontWeight: 700, color: report.airQuality.color, marginTop: '3px' }}>
                          AQI {report.airQuality.usAqi ?? 'N/A'}
                        </div>
                        <div style={{ fontSize: '0.71rem', color: '#475569' }}>
                          {report.airQuality.category}
                          {report.airQuality.pm25 !== null ? ` • PM2.5: ${report.airQuality.pm25.toFixed(1)}` : ''}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Previsão 7 dias */}
                  <div style={{ marginTop: '0.85rem', overflowX: 'auto' }}>
                    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.78rem' }}>
                      <thead>
                        <tr style={{ backgroundColor: '#f1f5f9', color: '#334155', textAlign: 'left' }}>
                          <th style={{ padding: '7px 8px', borderBottom: '1px solid #cbd5e1' }}>Data</th>
                          <th style={{ padding: '7px 8px', borderBottom: '1px solid #cbd5e1' }}>Condição</th>
                          <th style={{ padding: '7px 8px', borderBottom: '1px solid #cbd5e1' }}>Mín / Máx</th>
                          <th style={{ padding: '7px 8px', borderBottom: '1px solid #cbd5e1' }}>Chuva (Prob.)</th>
                          <th style={{ padding: '7px 8px', borderBottom: '1px solid #cbd5e1' }}>Umid. Mín</th>
                          <th style={{ padding: '7px 8px', borderBottom: '1px solid #cbd5e1' }}>Rajadas</th>
                          <th style={{ padding: '7px 8px', borderBottom: '1px solid #cbd5e1' }}>UV (OMS)</th>
                        </tr>
                      </thead>
                      <tbody>
                        {report.forecast.daily.map(day => {
                          const uv = classifyUvIndex(day.uvIndexMax);
                          return (
                            <tr key={day.date} style={{ borderBottom: '1px solid #e2e8f0' }}>
                              <td style={{ padding: '6px 8px', fontWeight: 600 }}>{day.date.split('-').reverse().join('/')}</td>
                              <td style={{ padding: '6px 8px' }}>{day.weatherLabel}</td>
                              <td style={{ padding: '6px 8px' }}>
                                <span style={{ color: '#0284c7' }}>{day.tempMin.toFixed(0)}°</span> / <strong style={{ color: day.tempMax >= 35 ? '#dc2626' : '#0f172a' }}>{day.tempMax.toFixed(0)}°C</strong>
                              </td>
                              <td style={{ padding: '6px 8px', fontWeight: day.precipSum >= 20 ? 700 : 400, color: day.precipSum >= 30 ? '#ea580c' : 'inherit' }}>
                                {day.precipSum.toFixed(1)} mm ({day.precipProbMax}%)
                              </td>
                              <td style={{ padding: '6px 8px', color: day.humidityMin !== undefined && day.humidityMin < 30 ? '#ea580c' : 'inherit', fontWeight: day.humidityMin !== undefined && day.humidityMin < 30 ? 700 : 400 }}>
                                {day.humidityMin !== undefined ? `${Math.round(day.humidityMin)}%` : '—'}
                              </td>
                              <td style={{ padding: '6px 8px' }}>{Math.round(day.windGustsMax)} km/h</td>
                              <td style={{ padding: '6px 8px' }}>
                                <span style={{ color: uv.color, fontWeight: 600 }}>{day.uvIndexMax.toFixed(1)} ({uv.label})</span>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </section>
              )}

              {/* 4. INDICADORES DE VULNERABILIDADE / INFRAESTRUTURA (IBGE) */}
              {ibgeStats && (
                <section style={{ padding: '12px 14px', backgroundColor: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '8px' }}>
                  <h3 style={{ fontSize: '0.92rem', fontWeight: 700, color: '#0f172a', marginBottom: '0.5rem' }}>
                    Contexto de Vulnerabilidade Ambiental e Urbana (IBGE)
                  </h3>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '8px', fontSize: '0.8rem', color: '#334155' }}>
                    <div><strong>População:</strong> {ibgeStats.populacao ? `${ibgeStats.populacao.valor} hab.` : 'N/A'}</div>
                    <div><strong>Densidade:</strong> {ibgeStats.densidade ? `${ibgeStats.densidade.valor} hab/km²` : 'N/A'}</div>
                    <div><strong>Área Urbanizada:</strong> {ibgeStats.areaUrbanizada?.valor || 'N/A'}</div>
                    <div><strong>Esgotamento Adequado:</strong> {ibgeStats.esgotamentoSanitario?.valor || 'N/A'}</div>
                    <div><strong>Arborização de Vias:</strong> {ibgeStats.arborizacao?.valor || 'N/A'}</div>
                    <div><strong>Urbanização de Vias:</strong> {ibgeStats.urbanizacao?.valor || 'N/A'}</div>
                    <div><strong>Bioma Predominante:</strong> {ibgeStats.bioma?.valor || 'N/A'}</div>
                  </div>
                </section>
              )}

              {/* Legendas de Referência dos Órgãos */}
              <div style={{ fontSize: '0.72rem', color: '#64748b', borderTop: '1px solid #e2e8f0', paddingTop: '10px', lineHeight: 1.5 }}>
                <strong>Fontes e Padrões Oficiais:</strong>{' '}
                Avisos Meteorológicos: <strong>INMET</strong> (Amarelo = Perigo Potencial, Laranja = Perigo, Vermelho = Grande Perigo) •
                Previsão, Vazão Fluvial (GloFAS) e Qualidade do Ar (US EPA AQI): <strong>Open-Meteo</strong> •
                Escalas de Umidade Crítica (&lt;30% Atenção, &lt;20% Alerta, &lt;12% Emergência) e Índice UV: <strong>OMS / Defesa Civil</strong> •
                Indicadores Municipais: <strong>IBGE</strong>.
              </div>
            </>
          )}
        </div>

        <div className="modal-footer">
          <button type="button" className="btn-outline" onClick={onClose}>Fechar</button>
        </div>
      </div>
    </div>
  );
};
