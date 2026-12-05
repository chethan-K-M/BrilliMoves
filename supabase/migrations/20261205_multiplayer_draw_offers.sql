-- Allow players to make and respond to an in-game draw offer.
ALTER TABLE public.games
ADD COLUMN IF NOT EXISTS draw_offer_by uuid REFERENCES auth.users(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS games_draw_offer_by_idx
ON public.games (draw_offer_by)
WHERE draw_offer_by IS NOT NULL;
