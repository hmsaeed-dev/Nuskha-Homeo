-- Medicines tab: store the books in fewer pages. The text does not change.
-- When Windows is short of memory, SQL Server waits for every page it has to
-- bring in, so a third of the pages is about a third of the wait. The books are
-- only read, so the extra work of compressing happens once, here.
-- Reference data only. Patients, visits and prescriptions are not touched.

ALTER INDEX ALL ON ref.rubrics REBUILD WITH (DATA_COMPRESSION = PAGE);
GO

ALTER INDEX ALL ON ref.rubric_remedies REBUILD WITH (DATA_COMPRESSION = PAGE);
GO
