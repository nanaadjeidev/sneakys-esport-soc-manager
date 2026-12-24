-- Ensure every President role is always at role_order = 1.
-- Corrects any university where the President role was inadvertently reordered.
UPDATE committeerole
SET role_order = 1
WHERE is_president = TRUE
  AND role_order != 1;
