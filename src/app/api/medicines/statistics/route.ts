import { connection } from 'next/server';
import { handleApiError, jsonNoStore } from '@/lib/api/response';
import { getBookCounts } from '@/services/libraryStatistics';

export async function GET() {
  await connection();
  try {
    return jsonNoStore(await getBookCounts());
  } catch (error) {
    return handleApiError('GET /api/medicines/statistics', error);
  }
}
