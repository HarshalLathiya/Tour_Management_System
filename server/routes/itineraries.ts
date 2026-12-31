import { tourResourceController } from "../controllers/tourResource.controller";
import { AppError } from "../middleware/errorHandler";
import { itinerarySchemas } from "../middleware/validation";
import { Itinerary } from "../models";
import { tourResourceRouter } from "./tourResource";

const controller = tourResourceController(Itinerary, {
  table: "itineraries",
  entity: "Itinerary item",
  orderBy: "date, start_time NULLS FIRST, id",
  check: (row, tour) => {
    const date = String(row.date);
    if ((tour.start_date && date < tour.start_date) || (tour.end_date && date > tour.end_date)) {
      throw new AppError(400, "The date must be within the tour dates");
    }
    // Compare HH:MM only: stored times include seconds, submitted ones may not
    const [start, end] = [row.start_time, row.end_time].map((t) => t && String(t).slice(0, 5));
    if (start && end && end <= start) {
      throw new AppError(400, "End time must be after the start time");
    }
  },
});

export default tourResourceRouter(controller, itinerarySchemas);
