-- Fix: one settlement operation can record multiple accepted transfer items.
-- Review actual live migration state before any production migration approval.
DROP INDEX IF EXISTS "stock_transfer_acceptances_operation_key_key";
CREATE INDEX IF NOT EXISTS "stock_transfer_acceptances_operation_key_idx"
  ON "stock_transfer_acceptances"("operation_key");
