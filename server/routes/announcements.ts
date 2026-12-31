import { tourResourceController } from "../controllers/tourResource.controller";
import { announcementSchemas } from "../middleware/validation";
import { Announcement } from "../models";
import { notificationService } from "../services/notification.service";
import { tourResourceRouter } from "./tourResource";

const controller = tourResourceController(Announcement, {
  table: "announcements",
  entity: "Announcement",
  orderBy: "created_at DESC, id DESC",
  tracksAuthor: true,
  // Nobody can see a draft yet, so there is nobody to notify
  afterCreate: async (row, tour) => {
    if (tour.status === "draft") return;
    await notificationService.notify(await notificationService.participantIds(tour.id), {
      type: "ANNOUNCEMENT",
      title: tour.name,
      message: row.title,
      tourId: tour.id,
    });
  },
});

export default tourResourceRouter(controller, announcementSchemas);
