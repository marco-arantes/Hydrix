/**
 * Script de Arquivamento Automático de Avisos do INMET no Supabase
 *
 * A API pública do INMET (https://apiprevmet3.inmet.gov.br/avisos/ativos) mantém apenas
 * avisos vigentes (hoje) e futuros. Executar este script diariamente (via Agendador de
 * Tarefas do Windows, cron ou GitHub Actions) constrói o histórico completo no Supabase.
 *
 * Uso:
 *   $env:SUPABASE_SERVICE_ROLE_KEY="sua-service-role-key"
 *   node scripts/snapshot_inmet_alerts.mjs
 */

import fs from 'fs';
import path from 'path';
import { createClient } from '@supabase/supabase-js';

function loadEnvFile() {
  const envPath = path.resolve(process.cwd(), '.env');
  if (!fs.existsSync(envPath)) return;
  const content = fs.readFileSync(envPath, 'utf8');
  for (const line of content.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eqIdx = trimmed.indexOf('=');
    if (eqIdx === -1) continue;
    const key = trimmed.slice(0, eqIdx).trim();
    const val = trimmed.slice(eqIdx + 1).trim().replace(/^['"]|['"]$/g, '');
    if (!process.env[key]) process.env[key] = val;
  }
}

function parseTimestamp(str) {
  if (!str) return null;
  const iso = str.includes('T') ? str : `${str.replace(' ', 'T')}:00-03:00`;
  const d = new Date(iso);
  return isNaN(d.getTime()) ? null : d.toISOString();
}

async function main() {
  loadEnvFile();

  const supabaseUrl = process.env.VITE_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!supabaseUrl || !serviceKey) {
    console.error('Defina VITE_SUPABASE_URL (.env) e SUPABASE_SERVICE_ROLE_KEY no ambiente.');
    process.exit(1);
  }

  console.log('Consultando avisos ativos do INMET...');
  const res = await fetch('https://apiprevmet3.inmet.gov.br/avisos/ativos');
  if (!res.ok) {
    throw new Error(`INMET retornou HTTP ${res.status}`);
  }
  const json = await res.json();
  const rawAlerts = [...(json.hoje || []), ...(json.futuro || [])];

  const uniqueMap = new Map();
  for (const raw of rawAlerts) {
    if (!raw?.id || uniqueMap.has(raw.id)) continue;

    let poligono = null;
    if (raw.poligono) {
      try {
        poligono = typeof raw.poligono === 'string' ? JSON.parse(raw.poligono) : raw.poligono;
      } catch {
        poligono = null;
      }
    }

    const geocodes = typeof raw.geocodes === 'string'
      ? raw.geocodes.split(',').map(g => parseInt(g.trim(), 10)).filter(n => Number.isFinite(n))
      : [];

    uniqueMap.set(raw.id, {
      id: raw.id,
      id_aviso: raw.id_aviso,
      codigo: raw.codigo || null,
      descricao: raw.descricao || 'Aviso Meteorológico',
      severidade: raw.severidade || 'Perigo Potencial',
      aviso_cor: raw.aviso_cor || null,
      inicio: parseTimestamp(raw.inicio || raw.data_inicio),
      fim: parseTimestamp(raw.fim || raw.data_fim),
      estados: raw.estados || null,
      municipios: raw.municipios || null,
      geocodes,
      riscos: Array.isArray(raw.riscos) ? raw.riscos : [],
      instrucoes: Array.isArray(raw.instrucoes) ? raw.instrucoes : [],
      poligono,
      captured_at: new Date().toISOString()
    });
  }

  const rows = Array.from(uniqueMap.values());
  console.log(`Avisos únicos coletados: ${rows.length}`);

  if (rows.length === 0) {
    console.log('Nenhum aviso ativo no momento.');
    return;
  }

  const supabase = createClient(supabaseUrl, serviceKey);
  const { error } = await supabase
    .from('inmet_alert_history')
    .upsert(rows, { onConflict: 'id' });

  if (error) {
    console.error('Erro ao salvar histórico no Supabase:', error.message);
    process.exit(1);
  }

  console.log(`Histórico atualizado com sucesso (${rows.length} avisos gravados em public.inmet_alert_history).`);
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
