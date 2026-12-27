import { REGISTRATION_SYMPTOMS } from '@/constants/clinical';
import crypto from 'node:crypto';
import { getPool, sql } from '@/db/pool';
import { readPatiently } from '@/db/readPatiently';
import {
  DispensingVehicle,
  FeeStatus,
  Gender,
  PastVisit,
  Patient,
  PatientDues,
  PatientSummary,
  PrescriptionItem,
  ReactionType,
  RegisterVisit,
  RelationType,
} from '@/types';
import {
  formatClinicDisplayDate,
  formatLastVisitLabel,
  getClinicDateString,
} from '@/lib/clinicDate';
import { ApiError } from '@/lib/api/response';
import { REMEDY_ID_FOR_NAME } from '@/services/remedy.service';

interface PatientRow {
  id: number;
  public_id: string;
  mrn: string;
  full_name: string;
  relation_type: RelationType;
  relative_name: string;
  age: number;
  gender: Gender;
  phone: string;
  locality: string;
}

interface VisitRow {
  id: number;
  public_id: string;
  patient_id: number;
  clinic_date: Date;
  visited_at: Date;
  token_no: number;
  reaction: ReactionType;
  symptoms: string;
  duration_days: number | null;
  fee: number;
  fee_status: FeeStatus;
  edited_at: Date | null;
}

interface PrescriptionRow {
  id: number;
  public_id: string;
  visit_id: number;
  remedy: string;
  potency: string;
  vehicle: DispensingVehicle;
  dosage: string;
  is_repeat: boolean;
  sort_order: number;
}

function toIsoDateOnly(date: Date): string {
  return date.toISOString().slice(0, 10);
}

async function getClinicTimezone(executor: sql.ConnectionPool): Promise<string> {
  const res = await executor.request().query<{ timezone: string }>(
    'SELECT TOP 1 timezone FROM dbo.clinic_settings WHERE id = 1'
  );
  return res.recordset[0]?.timezone || 'Asia/Karachi';
}

const VISIT_COLUMNS = `
  v.id, v.public_id, v.patient_id, v.clinic_date, v.visited_at, v.token_no,
  v.reaction, v.symptoms, v.duration_days, v.fee, v.fee_status, v.edited_at`;

const PRESCRIPTION_COLUMNS = `
  rx.id, rx.public_id, rx.visit_id, rx.remedy, rx.potency, rx.vehicle, rx.dosage,
  rx.is_repeat, rx.sort_order`;

function groupPrescriptions(rows: PrescriptionRow[]): Map<number, PrescriptionItem[]> {
  const sorted = [...rows].sort(
    (a, b) => a.visit_id - b.visit_id || a.sort_order - b.sort_order || a.id - b.id
  );
  const byVisitId = new Map<number, PrescriptionItem[]>();
  for (const r of sorted) {
    if (!byVisitId.has(r.visit_id)) byVisitId.set(r.visit_id, []);
    byVisitId.get(r.visit_id)!.push({
      id: r.public_id,
      remedy: r.remedy,
      potency: r.potency,
      vehicle: r.vehicle,
      dosage: r.dosage,
      isRepeat: Boolean(r.is_repeat),
    });
  }
  return byVisitId;
}

function toPastVisit(
  v: VisitRow,
  patientPublicId: string,
  prescriptions: PrescriptionItem[],
  clinicDay: { today: string; timeZone: string }
): PastVisit & { clinicDate: string } {
  const clinicDate = toIsoDateOnly(v.clinic_date);
  return {
    id: v.public_id,
    patientId: patientPublicId,
    clinicDate,
    date: formatClinicDisplayDate(clinicDate, clinicDay.timeZone),
    tokenNo: v.token_no,
    reaction: v.reaction,
    symptoms: v.symptoms,
    prescriptions,
    durationDays: v.duration_days ?? undefined,
    fee: Number(v.fee),
    feeStatus: v.fee_status,
    editedAt: v.edited_at ? v.edited_at.toISOString() : undefined,
    awaitingConsultation:
      clinicDate === clinicDay.today &&
      v.symptoms === REGISTRATION_SYMPTOMS &&
      v.duration_days === null &&
      prescriptions.length === 0,
  };
}

function toPatientSummary(
  p: PatientRow,
  totalVisits: number,
  lastVisitClinicDate: string | undefined,
  timeZone: string
): PatientSummary {
  return {
    id: p.public_id,
    mrn: p.mrn,
    fullName: p.full_name,
    relationType: p.relation_type,
    relativeName: p.relative_name,
    age: p.age,
    gender: p.gender,
    phone: p.phone,
    locality: p.locality,
    totalVisits,
    lastVisitClinicDate,
    lastVisitDate: lastVisitClinicDate
      ? formatLastVisitLabel(lastVisitClinicDate, timeZone)
      : 'Today',
  };
}

function buildSearchWhereClause(
  searchQuery: string | undefined,
  alias: string
): { clause: string; param?: string } {
  const trimmed = searchQuery?.trim();
  if (!trimmed) {
    return { clause: `${alias}.archived_at IS NULL` };
  }

  return {
    clause: `
      ${alias}.archived_at IS NULL
      AND (
        ${alias}.full_name LIKE @q
        OR ${alias}.relative_name LIKE @q
        OR ${alias}.phone LIKE @q
        OR ${alias}.mrn LIKE @q
        OR ${alias}.locality LIKE @q
      )
    `,
    param: `%${trimmed}%`,
  };
}

function makeScopedRequest(
  pool: sql.ConnectionPool,
  searchParam?: string
): sql.Request {
  const req = pool.request();
  if (searchParam !== undefined) {
    req.input('q', sql.NVarChar(200), searchParam);
  }
  return req;
}

async function allocateNextDailyToken(
  tx: sql.Transaction,
  clinicDate: string
): Promise<number> {
  const tokenRes = await new sql.Request(tx)
    .input('clinicDate', sql.Date, clinicDate)
    .query<{ tokenNo: number }>(`
      MERGE dbo.daily_counters WITH (HOLDLOCK) AS target
      USING (SELECT @clinicDate AS clinic_date) AS src
        ON target.clinic_date = src.clinic_date
      WHEN MATCHED THEN
        UPDATE SET last_token_no = target.last_token_no + 1
      WHEN NOT MATCHED THEN
        INSERT (clinic_date, last_token_no)
        VALUES (src.clinic_date, 1)
      OUTPUT INSERTED.last_token_no AS tokenNo;
    `);
  return tokenRes.recordset[0].tokenNo;
}

/** Everyone, for searching. Their visits are read when a record is opened. */
export async function listPatientsWithMeta(searchQuery?: string): Promise<{
  patients: PatientSummary[];
  todayCount: number;
}> {
  const { clause: patientClause, param: searchParam } = buildSearchWhereClause(
    searchQuery,
    'p'
  );

  return readPatiently(async () => {
    const pool = await getPool();
    const timeZone = await getClinicTimezone(pool);

    const patientsRes = await makeScopedRequest(pool, searchParam).query<
      PatientRow & { total_visits: number; last_clinic_date: Date | null }
    >(`
      SELECT p.id, p.public_id, p.mrn, p.full_name, p.relation_type, p.relative_name,
             p.age, p.gender, p.phone, p.locality,
             COALESCE(seen.total_visits, 0) AS total_visits, seen.last_clinic_date
      FROM dbo.patients p
      LEFT JOIN (
        SELECT patient_id, COUNT(*) AS total_visits, MAX(clinic_date) AS last_clinic_date
        FROM dbo.visits
        GROUP BY patient_id
      ) seen ON seen.patient_id = p.id
      WHERE ${patientClause}
      ORDER BY p.id DESC
    `);

    const todayCounterRes = await pool
      .request()
      .input('todayDate', sql.Date, getClinicDateString(new Date(), timeZone))
      .query<{ last_token_no: number }>(
        'SELECT last_token_no FROM dbo.daily_counters WHERE clinic_date = @todayDate'
      );

    return {
      patients: patientsRes.recordset.map((row) =>
        toPatientSummary(
          row,
          row.total_visits,
          row.last_clinic_date ? toIsoDateOnly(row.last_clinic_date) : undefined,
          timeZone
        )
      ),
      todayCount: todayCounterRes.recordset[0]?.last_token_no ?? 0,
    };
  });
}

/** Visits between two clinic dates, both included; an end left out is open. */
export async function listVisits(range: { from?: string; to?: string }): Promise<RegisterVisit[]> {
  return readPatiently(async () => {
    const pool = await getPool();
    const timeZone = await getClinicTimezone(pool);
    const clinicDay = { today: getClinicDateString(new Date(), timeZone), timeZone };

    const conditions = ['p.archived_at IS NULL'];
    if (range.from) conditions.push('v.clinic_date >= @from');
    if (range.to) conditions.push('v.clinic_date <= @to');
    const where = conditions.join(' AND ');
    const newRequest = () => {
      const request = pool.request();
      if (range.from) request.input('from', sql.Date, range.from);
      if (range.to) request.input('to', sql.Date, range.to);
      return request;
    };

    const [visitsRes, prescriptionsRes] = await Promise.all([
      newRequest().query<
        VisitRow &
          Omit<PatientRow, 'id' | 'public_id'> & { patient_public_id: string }
      >(`
        SELECT ${VISIT_COLUMNS},
               p.public_id AS patient_public_id, p.mrn, p.full_name, p.relation_type, p.relative_name,
               p.age, p.gender, p.phone, p.locality
        FROM dbo.visits v
        INNER JOIN dbo.patients p ON p.id = v.patient_id
        WHERE ${where}
        ORDER BY p.id DESC, v.visited_at DESC, v.id DESC
      `),
      newRequest().query<PrescriptionRow>(`
        SELECT ${PRESCRIPTION_COLUMNS}
        FROM dbo.prescriptions rx
        INNER JOIN dbo.visits v ON v.id = rx.visit_id
        INNER JOIN dbo.patients p ON p.id = v.patient_id
        WHERE ${where}
      `),
    ]);

    const rxByVisitId = groupPrescriptions(prescriptionsRes.recordset);
    return visitsRes.recordset.map((row) => ({
      ...toPastVisit(row, row.patient_public_id, rxByVisitId.get(row.id) ?? [], clinicDay),
      mrn: row.mrn,
      patientName: row.full_name,
      relationType: row.relation_type,
      relativeName: row.relative_name,
      locality: row.locality,
      phone: row.phone,
      age: row.age,
      gender: row.gender,
    }));
  });
}

/** Everyone who owes money, whoever has waited longest first. */
export async function listDues(): Promise<PatientDues[]> {
  return readPatiently(async () => {
    const pool = await getPool();
    const timeZone = await getClinicTimezone(pool);
    const res = await pool.request().query<
      Pick<
        PatientRow,
        'public_id' | 'full_name' | 'relation_type' | 'relative_name' | 'locality' | 'phone'
      > & { visit_count: number; total: number; oldest_clinic_date: Date }
    >(`
      SELECT p.public_id, p.full_name, p.relation_type, p.relative_name, p.locality, p.phone,
             owed.visit_count, owed.total, owed.oldest_clinic_date
      FROM (
        SELECT patient_id, COUNT(*) AS visit_count, SUM(fee) AS total,
               MIN(clinic_date) AS oldest_clinic_date
        FROM dbo.visits
        WHERE fee_status = 'Due' AND fee > 0
        GROUP BY patient_id
      ) owed
      INNER JOIN dbo.patients p ON p.id = owed.patient_id
      WHERE p.archived_at IS NULL
      ORDER BY owed.oldest_clinic_date, p.id
    `);
    return res.recordset.map((row) => ({
      patientId: row.public_id,
      patientName: row.full_name,
      relationType: row.relation_type,
      relativeName: row.relative_name,
      locality: row.locality,
      phone: row.phone,
      visitCount: row.visit_count,
      total: Number(row.total),
      oldestDate: formatLastVisitLabel(toIsoDateOnly(row.oldest_clinic_date), timeZone),
    }));
  });
}

export async function getPatientByPublicId(publicId: string): Promise<Patient> {
  return readPatiently(async () => {
    const pool = await getPool();
    const timeZone = await getClinicTimezone(pool);
    const clinicDay = { today: getClinicDateString(new Date(), timeZone), timeZone };

    const patientRes = await pool
      .request()
      .input('publicId', sql.NVarChar(50), publicId)
      .query<PatientRow>(`
        SELECT id, public_id, mrn, full_name, relation_type, relative_name,
               age, gender, phone, locality
        FROM dbo.patients
        WHERE public_id = @publicId AND archived_at IS NULL
      `);

    const patientRow = patientRes.recordset[0];
    if (!patientRow) {
      throw new ApiError(404, 'Patient not found.');
    }

    const [visitsRes, prescriptionsRes] = await Promise.all([
      pool
        .request()
        .input('patientId', sql.Int, patientRow.id)
        .query<VisitRow>(`
          SELECT ${VISIT_COLUMNS}
          FROM dbo.visits v
          WHERE v.patient_id = @patientId
          ORDER BY v.visited_at DESC, v.id DESC
        `),
      pool
        .request()
        .input('patientId', sql.Int, patientRow.id)
        .query<PrescriptionRow>(`
          SELECT ${PRESCRIPTION_COLUMNS}
          FROM dbo.prescriptions rx
          INNER JOIN dbo.visits v ON v.id = rx.visit_id
          WHERE v.patient_id = @patientId
          OPTION (LOOP JOIN)
        `),
    ]);

    const rxByVisitId = groupPrescriptions(prescriptionsRes.recordset);
    const pastVisits = visitsRes.recordset.map((row) =>
      toPastVisit(row, patientRow.public_id, rxByVisitId.get(row.id) ?? [], clinicDay)
    );
    const lastVisitClinicDate = pastVisits
      .map(({ clinicDate }) => clinicDate)
      .reduce<string | undefined>((last, date) => (!last || date > last ? date : last), undefined);
    return {
      ...toPatientSummary(patientRow, pastVisits.length, lastVisitClinicDate, timeZone),
      pastVisits,
    };
  });
}

export async function createPatient(input: {
  fullName: string;
  relationType: RelationType;
  relativeName: string;
  age: number;
  gender: Gender;
  phone: string;
  locality: string;
  initialFee?: number;
}): Promise<{ patient: Patient; todayCount: number }> {
  const pool = await getPool();
  const timeZone = await getClinicTimezone(pool);
  const now = new Date();
  const todayClinicDate = getClinicDateString(now, timeZone);
  const publicId = `p-${crypto.randomUUID().slice(0, 8)}`;

  const tx = new sql.Transaction(pool);
  await tx.begin();
  try {
    const seqRes = await new sql.Request(tx).query<{ nextNum: number }>(
      'SELECT NEXT VALUE FOR dbo.seq_patient_mrn AS nextNum'
    );
    const mrn = `NK-${seqRes.recordset[0].nextNum}`;

    const insertRes = await new sql.Request(tx)
      .input('publicId', sql.NVarChar(50), publicId)
      .input('mrn', sql.NVarChar(20), mrn)
      .input('fullName', sql.NVarChar(150), input.fullName)
      .input('relationType', sql.NVarChar(10), input.relationType)
      .input('relativeName', sql.NVarChar(150), input.relativeName)
      .input('age', sql.Int, input.age)
      .input('gender', sql.NVarChar(20), input.gender)
      .input('phone', sql.NVarChar(30), input.phone)
      .input('locality', sql.NVarChar(120), input.locality)
      .query<{ id: number }>(`
        INSERT INTO dbo.patients (
          public_id, mrn, full_name, relation_type, relative_name,
          age, gender, phone, locality
        )
        OUTPUT INSERTED.id
        VALUES (
          @publicId, @mrn, @fullName, @relationType, @relativeName,
          @age, @gender, @phone, @locality
        );
      `);

    const dbPatientId = insertRes.recordset[0].id;

    let todayCount: number;
    if (input.initialFee !== undefined) {
      const tokenNo = await allocateNextDailyToken(tx, todayClinicDate);
      const visitPublicId = `v-${crypto.randomUUID().slice(0, 8)}`;
      const feeStatus = input.initialFee > 0 ? 'Paid' : 'Free';

      await new sql.Request(tx)
        .input('publicId', sql.NVarChar(50), visitPublicId)
        .input('patientId', sql.Int, dbPatientId)
        .input('clinicDate', sql.Date, todayClinicDate)
        .input('visitedAt', sql.DateTimeOffset, now)
        .input('tokenNo', sql.Int, tokenNo)
        .input('reaction', sql.NVarChar(30), 'First Visit')
        .input('symptoms', sql.NVarChar(sql.MAX), REGISTRATION_SYMPTOMS)
        .input('fee', sql.Decimal(10, 2), input.initialFee)
        .input('feeStatus', sql.NVarChar(10), feeStatus)
        .query(`
          INSERT INTO dbo.visits (
            public_id, patient_id, clinic_date, visited_at, token_no,
            reaction, symptoms, fee, fee_status
          )
          VALUES (
            @publicId, @patientId, @clinicDate, @visitedAt, @tokenNo,
            @reaction, @symptoms, @fee, @feeStatus
          );
        `);

      todayCount = tokenNo;
    } else {
      const counterRes = await new sql.Request(tx)
        .input('todayDate', sql.Date, todayClinicDate)
        .query<{ last_token_no: number }>(
          'SELECT last_token_no FROM dbo.daily_counters WHERE clinic_date = @todayDate'
        );
      todayCount = counterRes.recordset[0]?.last_token_no ?? 0;
    }

    await tx.commit();
    const patient = await getPatientByPublicId(publicId);
    return { patient, todayCount };
  } catch (err) {
    await tx.rollback();
    throw err;
  }
}

export async function updatePatient(
  publicId: string,
  input: {
    fullName: string;
    relationType: RelationType;
    relativeName: string;
    age: number;
    gender: Gender;
    phone: string;
    locality: string;
  }
): Promise<Patient> {
  const pool = await getPool();
  const res = await pool
    .request()
    .input('publicId', sql.NVarChar(50), publicId)
    .input('fullName', sql.NVarChar(150), input.fullName)
    .input('relationType', sql.NVarChar(10), input.relationType)
    .input('relativeName', sql.NVarChar(150), input.relativeName)
    .input('age', sql.Int, input.age)
    .input('gender', sql.NVarChar(20), input.gender)
    .input('phone', sql.NVarChar(30), input.phone)
    .input('locality', sql.NVarChar(120), input.locality)
    .query(`
      UPDATE dbo.patients
      SET full_name = @fullName,
          relation_type = @relationType,
          relative_name = @relativeName,
          age = @age,
          gender = @gender,
          phone = @phone,
          locality = @locality,
          updated_at = SYSDATETIMEOFFSET()
      WHERE public_id = @publicId AND archived_at IS NULL;
    `);

  if (res.rowsAffected[0] === 0) {
    throw new ApiError(404, 'Patient not found.');
  }

  return getPatientByPublicId(publicId);
}

export async function archivePatient(publicId: string): Promise<void> {
  const pool = await getPool();
  const res = await pool
    .request()
    .input('publicId', sql.NVarChar(50), publicId)
    .query(`
      UPDATE dbo.patients
      SET archived_at = SYSDATETIMEOFFSET(),
          updated_at = SYSDATETIMEOFFSET()
      WHERE public_id = @publicId AND archived_at IS NULL;
    `);

  if (res.rowsAffected[0] === 0) {
    throw new ApiError(404, 'Patient not found.');
  }
}

export async function saveConsultation(
  patientPublicId: string,
  input: {
    reaction: ReactionType;
    symptoms: string;
    prescriptions: Array<{
      remedy: string;
      potency: string;
      vehicle: DispensingVehicle;
      dosage: string;
      isRepeat?: boolean;
    }>;
    durationDays?: number;
    fee: number;
    feeStatus: FeeStatus;
    idempotencyKey?: string;
  }
): Promise<{ visit: PastVisit; todayCount: number }> {
  const pool = await getPool();
  const timeZone = await getClinicTimezone(pool);
  const now = new Date();
  const clinicDate = getClinicDateString(now, timeZone);

  const tx = new sql.Transaction(pool);
  await tx.begin();

  try {
    // 1. Verify active patient
    const patientRes = await new sql.Request(tx)
      .input('publicId', sql.NVarChar(50), patientPublicId)
      .query<{ id: number }>(
        'SELECT id FROM dbo.patients WHERE public_id = @publicId AND archived_at IS NULL'
      );

    const patientRow = patientRes.recordset[0];
    if (!patientRow) {
      throw new ApiError(404, 'Patient not found.');
    }

    // 2. Idempotency guard against double-submits (e.g., rapid Ctrl+Enter)
    if (input.idempotencyKey) {
      const existingRes = await new sql.Request(tx)
        .input('idemKey', sql.NVarChar(64), input.idempotencyKey)
        .query<VisitRow>(`
          SELECT id, public_id, patient_id, clinic_date, visited_at, token_no,
                 reaction, symptoms, duration_days, fee, fee_status, edited_at
          FROM dbo.visits
          WHERE idempotency_key = @idemKey
        `);

      if (existingRes.recordset[0]) {
        const existingVisit = existingRes.recordset[0];
        const rxRes = await new sql.Request(tx)
          .input('visitId', sql.Int, existingVisit.id)
          .query<PrescriptionRow>(
            'SELECT public_id, visit_id, remedy, potency, vehicle, dosage, is_repeat FROM dbo.prescriptions WHERE visit_id = @visitId ORDER BY sort_order ASC'
          );
        const counterRes = await new sql.Request(tx)
          .input('clinicDate', sql.Date, clinicDate)
          .query<{ last_token_no: number }>(
            'SELECT last_token_no FROM dbo.daily_counters WHERE clinic_date = @clinicDate'
          );

        await tx.commit();
        return {
          visit: {
            id: existingVisit.public_id,
            patientId: patientPublicId,
            clinicDate: toIsoDateOnly(existingVisit.clinic_date),
            date: formatClinicDisplayDate(toIsoDateOnly(existingVisit.clinic_date), timeZone),
            tokenNo: existingVisit.token_no,
            reaction: existingVisit.reaction,
            symptoms: existingVisit.symptoms,
            prescriptions: rxRes.recordset.map((r) => ({
              id: r.public_id,
              remedy: r.remedy,
              potency: r.potency,
              vehicle: r.vehicle,
              dosage: r.dosage,
              isRepeat: Boolean(r.is_repeat),
            })),
            durationDays: existingVisit.duration_days ?? undefined,
            fee: Number(existingVisit.fee),
            feeStatus: existingVisit.fee_status,
          },
          todayCount: counterRes.recordset[0]?.last_token_no ?? existingVisit.token_no,
        };
      }
    }

    // 3. A patient registered today already has a visit with a token and fee.
    // Complete that one so the token and fee are not counted twice.
    const openVisitRes = await new sql.Request(tx)
      .input('patientId', sql.Int, patientRow.id)
      .input('clinicDate', sql.Date, clinicDate)
      .input('registrationSymptoms', sql.NVarChar(100), REGISTRATION_SYMPTOMS)
      .query<{ id: number; public_id: string; token_no: number }>(`
        SELECT TOP 1 v.id, v.public_id, v.token_no
        FROM dbo.visits v WITH (UPDLOCK, HOLDLOCK)
        WHERE v.patient_id = @patientId
          AND v.clinic_date = @clinicDate
          AND v.symptoms = @registrationSymptoms
          AND v.duration_days IS NULL
          AND NOT EXISTS (SELECT 1 FROM dbo.prescriptions rx WHERE rx.visit_id = v.id)
        ORDER BY v.id DESC
      `);
    const openVisit = openVisitRes.recordset[0];

    const tokenNo = openVisit
      ? openVisit.token_no
      : await allocateNextDailyToken(tx, clinicDate);
    const visitPublicId =
      openVisit?.public_id ?? `v-${crypto.randomUUID().slice(0, 8)}`;

    // 4. Complete the registration visit, or insert a new one
    const visitRequest = new sql.Request(tx)
      .input('visitedAt', sql.DateTimeOffset, now)
      .input('reaction', sql.NVarChar(30), input.reaction)
      .input('symptoms', sql.NVarChar(sql.MAX), input.symptoms)
      .input('durationDays', sql.Int, input.durationDays ?? null)
      .input('fee', sql.Decimal(10, 2), input.fee)
      .input('feeStatus', sql.NVarChar(10), input.feeStatus)
      .input('idemKey', sql.NVarChar(64), input.idempotencyKey ?? null);

    let dbVisitId: number;
    if (openVisit) {
      await visitRequest.input('visitId', sql.Int, openVisit.id).query(`
        UPDATE dbo.visits
        SET visited_at = @visitedAt,
            reaction = @reaction,
            symptoms = @symptoms,
            duration_days = @durationDays,
            fee = @fee,
            fee_status = @feeStatus,
            idempotency_key = @idemKey
        WHERE id = @visitId;
      `);
      dbVisitId = openVisit.id;
    } else {
      const visitInsertRes = await visitRequest
        .input('publicId', sql.NVarChar(50), visitPublicId)
        .input('patientId', sql.Int, patientRow.id)
        .input('clinicDate', sql.Date, clinicDate)
        .input('tokenNo', sql.Int, tokenNo)
        .query<{ id: number }>(`
          INSERT INTO dbo.visits (
            public_id, patient_id, clinic_date, visited_at, token_no,
            reaction, symptoms, duration_days, fee, fee_status, idempotency_key
          )
          OUTPUT INSERTED.id
          VALUES (
            @publicId, @patientId, @clinicDate, @visitedAt, @tokenNo,
            @reaction, @symptoms, @durationDays, @fee, @feeStatus, @idemKey
          );
        `);
      dbVisitId = visitInsertRes.recordset[0].id;
    }

    // 5. Insert prescriptions
    const insertedRx: PrescriptionItem[] = [];
    for (let i = 0; i < input.prescriptions.length; i++) {
      const rx = input.prescriptions[i];
      const rxPublicId = `rx-${crypto.randomUUID().slice(0, 8)}`;
      await new sql.Request(tx)
        .input('publicId', sql.NVarChar(50), rxPublicId)
        .input('visitId', sql.Int, dbVisitId)
        .input('remedy', sql.NVarChar(150), rx.remedy)
        .input('potency', sql.NVarChar(50), rx.potency)
        .input('vehicle', sql.NVarChar(50), rx.vehicle)
        .input('dosage', sql.NVarChar(250), rx.dosage)
        .input('isRepeat', sql.Bit, rx.isRepeat ? 1 : 0)
        .input('sortOrder', sql.Int, i)
        .query(`
          INSERT INTO dbo.prescriptions (
            public_id, visit_id, remedy, remedy_id, potency, vehicle, dosage, is_repeat, sort_order
          )
          VALUES (
            @publicId, @visitId, @remedy, ${REMEDY_ID_FOR_NAME}, @potency, @vehicle, @dosage, @isRepeat, @sortOrder
          );
        `);

      insertedRx.push({
        id: rxPublicId,
        remedy: rx.remedy,
        potency: rx.potency,
        vehicle: rx.vehicle,
        dosage: rx.dosage,
        isRepeat: Boolean(rx.isRepeat),
      });
    }

    await new sql.Request(tx)
      .input('patientId', sql.Int, patientRow.id)
      .query('UPDATE dbo.patients SET updated_at = SYSDATETIMEOFFSET() WHERE id = @patientId');

    // Completing an earlier token must not lower the day's counter on screen.
    const counterRes = await new sql.Request(tx)
      .input('clinicDate', sql.Date, clinicDate)
      .query<{ last_token_no: number }>(
        'SELECT last_token_no FROM dbo.daily_counters WHERE clinic_date = @clinicDate'
      );

    await tx.commit();

    return {
      visit: {
        id: visitPublicId,
        patientId: patientPublicId,
        clinicDate,
        date: formatClinicDisplayDate(clinicDate, timeZone),
        tokenNo,
        reaction: input.reaction,
        symptoms: input.symptoms,
        prescriptions: insertedRx,
        durationDays: input.durationDays,
        fee: Number(input.fee),
        feeStatus: input.feeStatus,
      },
      todayCount: counterRes.recordset[0]?.last_token_no ?? tokenNo,
    };
  } catch (err) {
    await tx.rollback();
    throw err;
  }
}

export async function settlePatientDues(patientPublicId: string): Promise<{
  settledCount: number;
  patient: Patient;
}> {
  const pool = await getPool();
  const tx = new sql.Transaction(pool);
  await tx.begin();

  try {
    const patientRes = await new sql.Request(tx)
      .input('publicId', sql.NVarChar(50), patientPublicId)
      .query<{ id: number }>(
        'SELECT id FROM dbo.patients WHERE public_id = @publicId AND archived_at IS NULL'
      );

    const patientRow = patientRes.recordset[0];
    if (!patientRow) {
      throw new ApiError(404, 'Patient not found.');
    }

    const updateRes = await new sql.Request(tx)
      .input('patientId', sql.Int, patientRow.id)
      .query(`
        UPDATE dbo.visits WITH (HOLDLOCK)
        SET fee_status = 'Paid',
            edited_at = SYSDATETIMEOFFSET()
        WHERE patient_id = @patientId AND fee_status = 'Due';
      `);

    const settledCount = updateRes.rowsAffected[0] ?? 0;
    await tx.commit();

    // Return the canonical patient so the client never has to guess derived
    // values or a server-generated editedAt timestamp.
    const patient = await getPatientByPublicId(patientPublicId);
    return { settledCount, patient };
  } catch (err) {
    await tx.rollback();
    throw err;
  }
}
