-- Update welfare ticket categories to: mental_health, conflict, cheating, rule_breaking
-- Migrate existing rows to nearest equivalent before altering constraint

-- Remap removed categories to new ones
UPDATE welfare_ticket SET category = 'conflict'      WHERE category = 'attendance';
UPDATE welfare_ticket SET category = 'rule_breaking' WHERE category = 'academic';
UPDATE welfare_ticket SET category = 'rule_breaking' WHERE category = 'other';

-- Replace the CHECK constraint
ALTER TABLE welfare_ticket
  DROP CONSTRAINT IF EXISTS welfare_ticket_category_check;

ALTER TABLE welfare_ticket
  ADD CONSTRAINT welfare_ticket_category_check
  CHECK (category IN ('mental_health','conflict','cheating','rule_breaking'));
