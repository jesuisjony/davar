CREATE TABLE IF NOT EXISTS "answer_feedback" (
  "id" serial PRIMARY KEY,
  "user_id" uuid NOT NULL REFERENCES "users" ("id") ON DELETE CASCADE,
  "message_id" uuid NOT NULL,
  "rating" text CHECK ("rating" IN ('up', 'down')),
  "text" text NOT NULL,
  "locale" text NOT NULL,
  "platform" text NOT NULL,
  "app_version" text NOT NULL,
  "prompt_version" text,
  "question" text NOT NULL,
  "answer" text NOT NULL,
  "sources" text,
  "created_at" timestamptz NOT NULL DEFAULT now()
);
