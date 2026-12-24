-- Announces "something changed in this branch" on commit, so open screens refresh only when
-- there is something new instead of asking every few seconds. The message is "<topic>:<locationId>"
-- and never carries order data. Repeated messages inside one transaction are sent once.
CREATE OR REPLACE FUNCTION dolphin_notify_live() RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  changed jsonb;
  location_id text;
BEGIN
  IF TG_OP = 'DELETE' THEN
    changed := to_jsonb(OLD);
  ELSE
    changed := to_jsonb(NEW);
  END IF;

  location_id := changed ->> 'locationId';
  IF location_id IS NULL AND changed ->> 'orderId' IS NOT NULL THEN
    SELECT "locationId" INTO location_id FROM "PosOrder" WHERE "id" = changed ->> 'orderId';
  END IF;

  IF location_id IS NOT NULL THEN
    PERFORM pg_notify('dolphin_live', TG_ARGV[0] || ':' || location_id);
  END IF;
  RETURN NULL;
END;
$$;

CREATE TRIGGER "PosOrder_live" AFTER INSERT OR UPDATE OR DELETE ON "PosOrder"
  FOR EACH ROW EXECUTE FUNCTION dolphin_notify_live('orders');
CREATE TRIGGER "PosOrderLine_live" AFTER INSERT OR UPDATE OR DELETE ON "PosOrderLine"
  FOR EACH ROW EXECUTE FUNCTION dolphin_notify_live('orders');
CREATE TRIGGER "OrderCourse_live" AFTER INSERT OR UPDATE OR DELETE ON "OrderCourse"
  FOR EACH ROW EXECUTE FUNCTION dolphin_notify_live('orders');
CREATE TRIGGER "PrepOrder_live" AFTER INSERT OR UPDATE OR DELETE ON "PrepOrder"
  FOR EACH ROW EXECUTE FUNCTION dolphin_notify_live('orders');
CREATE TRIGGER "KitchenMessage_live" AFTER INSERT OR UPDATE OR DELETE ON "KitchenMessage"
  FOR EACH ROW EXECUTE FUNCTION dolphin_notify_live('orders');
CREATE TRIGGER "KitchenStation_live" AFTER INSERT OR UPDATE OR DELETE ON "KitchenStation"
  FOR EACH ROW EXECUTE FUNCTION dolphin_notify_live('orders');
CREATE TRIGGER "KitchenStationRoute_live" AFTER INSERT OR UPDATE OR DELETE ON "KitchenStationRoute"
  FOR EACH ROW EXECUTE FUNCTION dolphin_notify_live('orders');
CREATE TRIGGER "RestaurantTable_live" AFTER INSERT OR UPDATE OR DELETE ON "RestaurantTable"
  FOR EACH ROW EXECUTE FUNCTION dolphin_notify_live('orders');
CREATE TRIGGER "PrintJob_live" AFTER INSERT OR UPDATE OR DELETE ON "PrintJob"
  FOR EACH ROW EXECUTE FUNCTION dolphin_notify_live('print');
