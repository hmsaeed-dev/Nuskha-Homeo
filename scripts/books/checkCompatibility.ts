import assert from 'node:assert/strict';
import { localDirectory } from './localDirectory';
import { localCounts } from './localCounts';

const {directory} = localDirectory();
const json = JSON.stringify(directory.map(({code,name,abbreviation})=>({code,name,abbreviation})))
  .replaceAll("'","''").replace(/[^ -~]/g,c=>'\\u'+c.charCodeAt(0).toString(16).padStart(4,'0'));

// Only temporary tables receive writes. Compare installed identity pairs in aggregate.
const counts = localCounts(`
SET NOCOUNT ON;
SELECT TOP (0) code,name,abbreviation INTO #registry FROM ref.remedies;
CREATE UNIQUE INDEX ux_code ON #registry(code);
CREATE UNIQUE INDEX ux_name ON #registry(name);
SELECT * INTO #incoming FROM OPENJSON(N'${json}')
WITH (code nvarchar(max), name nvarchar(max), abbreviation nvarchar(max));
DECLARE @pass int = 0;
WHILE @pass < 2 BEGIN
  INSERT INTO #registry SELECT * FROM #incoming i
    WHERE NOT EXISTS (SELECT 1 FROM #registry r WHERE r.code=i.code);
  SET @pass += 1;
END;
BEGIN TRANSACTION;
DELETE FROM #registry;
ROLLBACK TRANSACTION;
SELECT (SELECT COUNT(*) FROM #registry) staged,
 (SELECT COUNT(*) FROM ref.remedies) installed,
 (SELECT COUNT(*) FROM ref.remedies r WHERE NOT EXISTS
   (SELECT 1 FROM #registry t WHERE t.code COLLATE Latin1_General_100_BIN2=r.code
     AND t.name COLLATE Latin1_General_100_BIN2=r.name
     AND DATALENGTH(t.name)=DATALENGTH(r.name) AND DATALENGTH(t.code)=DATALENGTH(r.code))) unmatched,
 (SELECT COUNT(*) FROM dbo.prescriptions p LEFT JOIN ref.remedies r ON r.id=p.remedy_id
   WHERE p.remedy_id IS NOT NULL AND r.id IS NULL) orphaned;
`);
console.log(counts);
assert.equal(counts.staged,directory.length);
assert.equal(counts.unmatched,0);
assert.equal(counts.orphaned,0);
