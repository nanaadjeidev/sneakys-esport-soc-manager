-- Add banner_image_url to universityevent for event background images
ALTER TABLE universityevent
  ADD COLUMN IF NOT EXISTS banner_image_url TEXT;
