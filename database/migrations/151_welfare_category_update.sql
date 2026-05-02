-- Update welfare ticket categories to: mental_health, conflict, cheating, rule_breaking
-- Drop constraint first so UPDATEs can write the new category values without violating the old check

ALTER TABLE welfare_ticket
  DROP CONSTRAINT IF EXISTS welfare_ticket_category_check;

-- Remap removed categories to nearest equivalents
UPDATE welfare_ticket SET category = 'conflict'      WHERE category = 'attendance';
UPDATE welfare_ticket SET category = 'rule_breaking' WHERE category = 'academic';
UPDATE welfare_ticket SET category = 'rule_breaking' WHERE category = 'other';

ALTER TABLE welfare_ticket
  ADD CONSTRAINT welfare_ticket_category_check
  CHECK (category IN ('mental_health','conflict','cheating','rule_breaking'));
