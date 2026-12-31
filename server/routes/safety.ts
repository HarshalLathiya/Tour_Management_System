import { tourResourceController } from "../controllers/tourResource.controller";
import { safetyProtocolSchemas } from "../middleware/validation";
import { SafetyProtocol } from "../models";
import { tourResourceRouter } from "./tourResource";

const controller = tourResourceController(SafetyProtocol, {
  table: "safety_protocols",
  entity: "Safety protocol",
  orderBy: "ARRAY_POSITION(ARRAY['critical','high','medium','low'], severity::text), id",
});

export default tourResourceRouter(controller, safetyProtocolSchemas);
