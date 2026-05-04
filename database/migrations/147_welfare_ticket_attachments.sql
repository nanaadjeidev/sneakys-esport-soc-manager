-- Welfare ticket attachments
-- Evidence files (images, PDFs) uploaded to welfare tickets by committee members

CREATE TABLE IF NOT EXISTS welfare_ticket_attachment (
  attachment_id  SERIAL PRIMARY KEY,
  ticket_id      INTEGER NOT NULL REFERENCES welfare_ticket(ticket_id) ON DELETE CASCADE,
  uni_id         INTEGER NOT NULL REFERENCES university(uni_id) ON DELETE CASCADE,
  uploaded_by    INTEGER REFERENCES "User"(user_id) ON DELETE SET NULL,
  original_name  VARCHAR(500) NOT NULL,
  stored_name    VARCHAR(500) NOT NULL,
  mime_type      VARCHAR(100) NOT NULL,
  file_size      INTEGER NOT NULL,
  created_at     TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_welfare_attachment_ticket ON welfare_ticket_attachment(ticket_id);
CREATE INDEX IF NOT EXISTS idx_welfare_attachment_uni    ON welfare_ticket_attachment(uni_id);
