-- Provisões passam a guardar a empresa (cod_emp). Antes só tinham código + nome do empregado, e quem existe em
-- duas empresas com o mesmo código e nome (ex.: transferido) ficava "ambíguo" e sumia para usuários com escopo de empresa.
-- Idempotente: só altera se a coluna ainda não existe.
SET @t13 = (SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'provisoes_13' AND column_name = 'cod_emp');
SET @sql = IF(@t13 = 0, 'ALTER TABLE provisoes_13 ADD COLUMN cod_emp INT NULL AFTER competencia, ADD KEY provisoes_13_emp_idx (cod_emp, cod_epr)', 'SELECT 1');
PREPARE s FROM @sql; EXECUTE s; DEALLOCATE PREPARE s;
SET @tfe = (SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'provisoes_ferias' AND column_name = 'cod_emp');
SET @sql = IF(@tfe = 0, 'ALTER TABLE provisoes_ferias ADD COLUMN cod_emp INT NULL AFTER competencia, ADD KEY provisoes_ferias_emp_idx (cod_emp, cod_epr)', 'SELECT 1');
PREPARE s FROM @sql; EXECUTE s; DEALLOCATE PREPARE s;
