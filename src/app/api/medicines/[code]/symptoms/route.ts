import { NextRequest, connection } from 'next/server';
import { ApiError, handleApiError, jsonNoStore } from '@/lib/api/response';
import { getMedicineSymptoms } from '@/services/medicine.service';

export async function GET(request: NextRequest, context: { params: Promise<{ code: string }> }) {
  await connection();
  try {
    const { code } = await context.params;
    const grade = request.nextUrl.searchParams.get('grade');
    if (grade !== null && !['all', '1', '2', '3'].includes(grade)) {
      throw new ApiError(400, 'Invalid repertory grade.');
    }
    return jsonNoStore(await getMedicineSymptoms(code, grade === null ? null : grade === 'all' ? 0 : Number(grade)));
  } catch (error) {
    return handleApiError('GET /api/medicines/[code]/symptoms', error);
  }
}
