-- Session-local rehearsal. Read column definitions only from the installed library.
SET NOCOUNT ON;
SET XACT_ABORT ON;
SELECT TOP (0) id,code,name,abbreviation,common_name INTO #registry FROM ref.remedies;
CREATE UNIQUE INDEX code_idx ON #registry(code);
CREATE UNIQUE INDEX name_idx ON #registry(name);
CREATE UNIQUE INDEX id_idx ON #registry(id);
SELECT TOP (0) remedy_id,sort_order,title,body INTO #sections FROM ref.materia_medica_sections;
SELECT TOP (0) id,parent_id,chapter,name,path,see_also,page,medicine_count INTO #rubrics FROM ref.rubrics;
SELECT TOP (0) rubric_id,remedy_id,grade INTO #grades FROM ref.rubric_remedies;
SELECT TOP (0) rubric_id,linked_rubric_id INTO #links FROM ref.rubric_links;
CREATE UNIQUE CLUSTERED INDEX section_idx ON #sections(remedy_id,sort_order);
CREATE UNIQUE CLUSTERED INDEX rubric_idx ON #rubrics(id);
CREATE UNIQUE CLUSTERED INDEX grade_idx ON #grades(rubric_id,remedy_id);
CREATE UNIQUE CLUSTERED INDEX link_idx ON #links(rubric_id,linked_rubric_id);
ALTER TABLE #grades ADD CHECK (grade BETWEEN 1 AND 3);
CREATE TABLE #prescriptions (remedy_id int NOT NULL, remedy nvarchar(150) NOT NULL);

SELECT * INTO #names FROM OPENJSON(@payload,'$.registry') WITH (
  code nvarchar(30) '$[0]', name nvarchar(150) '$[1]', abbreviation nvarchar(30) '$[2]', common_name nvarchar(400) '$[3]');
DECLARE @commits int=0, @rollbacks int=0, @original int;
WHILE @commits < 2 BEGIN
  BEGIN TRANSACTION;
  TRUNCATE TABLE #links;
  TRUNCATE TABLE #grades;
  TRUNCATE TABLE #sections;
  DELETE FROM #rubrics;
  INSERT #registry(code,name,abbreviation,common_name)
    SELECT n.* FROM #names n WHERE NOT EXISTS (SELECT 1 FROM #registry r WHERE r.code=n.code);
  INSERT #sections
    SELECT r.id,s.ord,s.title,s.body FROM OPENJSON(@payload,'$.sections') WITH (
      code nvarchar(30) '$[0]',ord int '$[1]',title nvarchar(80) '$[2]',body nvarchar(max) '$[3]'
    ) s JOIN #registry r ON r.code=s.code;
  INSERT #rubrics
    SELECT * FROM OPENJSON(@payload,'$.rubrics') WITH (
      id int '$[0]',parent_id int '$[1]',chapter nvarchar(60) '$[2]',name nvarchar(400) '$[3]',
      path nvarchar(1000) '$[4]',see_also nvarchar(400) '$[5]',page int '$[6]',medicine_count smallint '$[7]');
  IF EXISTS (SELECT 1 FROM #rubrics WHERE CHARINDEX(NCHAR(8250),path)=0)
    THROW 51003,'Missing Unicode path separator',1;
  INSERT #grades
    SELECT g.rubric_id,r.id,g.grade FROM OPENJSON(@payload,'$.grades') WITH (
      rubric_id int '$[0]',code nvarchar(30) '$[1]',grade tinyint '$[2]'
    ) g JOIN #registry r ON r.code=g.code;
  INSERT #links
    SELECT * FROM OPENJSON(@payload,'$.links') WITH (a int '$[0]',b int '$[1]');
  IF EXISTS (SELECT 1 FROM #rubrics r LEFT JOIN #rubrics p ON p.id=r.parent_id
             WHERE r.parent_id IS NOT NULL AND p.id IS NULL)
    OR EXISTS (SELECT 1 FROM #links l LEFT JOIN #rubrics a ON a.id=l.rubric_id
               LEFT JOIN #rubrics b ON b.id=l.linked_rubric_id
               WHERE a.id IS NULL OR b.id IS NULL OR a.id=b.id)
    OR EXISTS (SELECT 1 FROM #rubrics r FULL JOIN
               (SELECT rubric_id,COUNT(*) n FROM #grades GROUP BY rubric_id) g ON r.id=g.rubric_id
               WHERE r.id IS NULL OR r.medicine_count<>ISNULL(g.n,0))
    THROW 51000,'Broken rubric relationship',1;
  COMMIT;
  SET @commits+=1;
  IF @commits=1 BEGIN
    SELECT @original=id FROM #registry WHERE code=N'arn';
    INSERT #prescriptions SELECT id,name FROM #registry WHERE id=@original;
    SELECT * INTO #firstRegistry FROM #registry;
    SELECT * INTO #firstSections FROM #sections;
    SELECT * INTO #firstRubrics FROM #rubrics;
    SELECT * INTO #firstGrades FROM #grades;
    SELECT * INTO #firstLinks FROM #links;
  END;
END;

-- A grade outside 1..3 must fail after earlier writes, and restore the second load.
BEGIN TRY
  BEGIN TRANSACTION;
  TRUNCATE TABLE #links;
  TRUNCATE TABLE #grades;
  TRUNCATE TABLE #sections;
  DELETE FROM #rubrics;
  UPDATE #registry SET name=N'Trial change' WHERE id=@original;
  INSERT #grades VALUES (1,@original,4);
  THROW 51001,'Expected grade failure did not occur',1;
END TRY
BEGIN CATCH
  IF XACT_STATE()<>0 ROLLBACK;
  IF ERROR_NUMBER()<>547 THROW;
  SET @rollbacks+=1;
END CATCH;

IF EXISTS (SELECT * FROM #firstRegistry EXCEPT SELECT * FROM #registry)
  OR EXISTS (SELECT * FROM #registry EXCEPT SELECT * FROM #firstRegistry)
  OR EXISTS (SELECT * FROM #firstSections EXCEPT SELECT * FROM #sections)
  OR EXISTS (SELECT * FROM #sections EXCEPT SELECT * FROM #firstSections)
  OR EXISTS (SELECT * FROM #firstRubrics EXCEPT SELECT * FROM #rubrics)
  OR EXISTS (SELECT * FROM #rubrics EXCEPT SELECT * FROM #firstRubrics)
  OR EXISTS (SELECT * FROM #firstGrades EXCEPT SELECT * FROM #grades)
  OR EXISTS (SELECT * FROM #grades EXCEPT SELECT * FROM #firstGrades)
  OR EXISTS (SELECT * FROM #firstLinks EXCEPT SELECT * FROM #links)
  OR EXISTS (SELECT * FROM #links EXCEPT SELECT * FROM #firstLinks)
  THROW 51002,'Trial data changed across reload or rollback',1;

SELECT (SELECT COUNT(*) FROM #registry) registry,(SELECT COUNT(*) FROM #sections) sections,
  (SELECT COUNT(*) FROM #rubrics) rubrics,(SELECT COUNT(*) FROM #grades) grades,
  (SELECT COUNT(*) FROM #links) links,@commits commits,@rollbacks rollbacks,
  (SELECT COUNT(*) FROM #prescriptions p JOIN #registry r ON r.id=p.remedy_id
   WHERE r.code=N'arn' AND r.id=@original AND r.name=p.remedy) prescriptions;
