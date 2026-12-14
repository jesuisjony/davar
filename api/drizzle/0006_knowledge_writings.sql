ALTER TABLE knowledge_corpora ADD COLUMN writings integer NOT NULL DEFAULT 0;

ALTER TABLE knowledge_documents
  ADD COLUMN attribution text,
  DROP CONSTRAINT knowledge_documents_kind_check,
  ADD CONSTRAINT knowledge_documents_kind_check CHECK (kind IN ('article', 'transcript', 'writing')),
  ADD CONSTRAINT knowledge_documents_attribution_check CHECK ((kind = 'writing') = (attribution IS NOT NULL));
