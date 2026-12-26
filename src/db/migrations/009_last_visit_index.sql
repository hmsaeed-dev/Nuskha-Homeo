-- The patient list shows each patient's last visit. With the date in the index,
-- SQL Server reads it there instead of reading every visit in full.
-- Only the index changes. No visit is touched.

CREATE NONCLUSTERED INDEX IX_visits_patient_visited
  ON dbo.visits (patient_id, visited_at DESC)
  INCLUDE (clinic_date)
  WITH (DROP_EXISTING = ON);
GO
