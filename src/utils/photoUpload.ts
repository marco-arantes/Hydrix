import { supabase } from '../lib/supabase';

const BUCKET_NAME = 'event-photos';
const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB

export function validateEventPhoto(file: File): string | null {
  if (!file.type.startsWith('image/')) {
    return 'Por favor, selecione um arquivo de imagem válido (JPG, PNG, WEBP, etc.).';
  }
  if (file.size > MAX_FILE_SIZE_BYTES) {
    return 'A imagem selecionada excede o limite máximo de 10 MB.';
  }
  return null;
}

export async function uploadEventPhoto(file: File, eventId: string): Promise<string> {
  const validationError = validateEventPhoto(file);
  if (validationError) {
    throw new Error(validationError);
  }

  const rawExt = file.name.split('.').pop()?.toLowerCase().replace(/[^a-z0-9]/g, '') || 'jpg';
  const filePath = `${eventId}/${Date.now()}.${rawExt}`;

  const { error: uploadError } = await supabase.storage
    .from(BUCKET_NAME)
    .upload(filePath, file, {
      cacheControl: '3600',
      upsert: false,
      contentType: file.type
    });

  if (uploadError) {
    throw new Error(uploadError.message || 'Falha ao enviar foto para o servidor.');
  }

  const { data } = supabase.storage
    .from(BUCKET_NAME)
    .getPublicUrl(filePath);

  if (!data?.publicUrl) {
    throw new Error('Não foi possível obter a URL pública da foto enviada.');
  }

  return data.publicUrl;
}
