import { NextRequest, connection } from 'next/server';
import { visitRangeSchema } from '@/lib/validations/schemas';
import { handleApiError, jsonNoStore } from '@/lib/api/response';
import { listVisits } from '@/services/patient.service';

/** `?from=` and `?to=` are clinic dates, both included. Without them, every visit. */
export async function GET(request: NextRequest) {
  await connection();
  try {
    const params = request.nextUrl.searchParams;
    const range = visitRangeSchema.parse({
      from: params.get('from') ?? undefined,
      to: params.get('to') ?? undefined,
    });
    return jsonNoStore({ visits: await listVisits(range) });
  } catch (error) {
    return handleApiError('GET /api/visits', error);
  }
}
