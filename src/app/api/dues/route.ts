import { connection } from 'next/server';
import { handleApiError, jsonNoStore } from '@/lib/api/response';
import { listDues } from '@/services/patient.service';

/** Everyone who owes money, whenever the visits were. */
export async function GET() {
  await connection();
  try {
    return jsonNoStore({ dues: await listDues() });
  } catch (error) {
    return handleApiError('GET /api/dues', error);
  }
}
