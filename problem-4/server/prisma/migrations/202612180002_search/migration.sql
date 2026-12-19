CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE INDEX "Client_name_idx" ON "Client" USING GIN (name gin_trgm_ops);
ALTER TABLE "Client" ADD CONSTRAINT client_status CHECK (status IN ('active', 'paused'));
ALTER TABLE "Task" ADD CONSTRAINT task_status CHECK (status IN ('todo', 'in_progress', 'done'));
ALTER TABLE "Dependency" ADD CONSTRAINT no_self_dependency CHECK ("taskId" <> "prerequisiteId");
