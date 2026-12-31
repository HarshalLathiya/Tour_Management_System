import * as m001 from "./001_add_leader_assignment";
import * as m002 from "./002_add_sos_emergency_fields";
import * as m003 from "./003_add_attendance_immutability_trigger";
import * as m004 from "./004_core_workflow";

export interface Migration {
  name: string;
  up: string;
  down: string;
}

/** Applied in order. Append new migrations; never edit one that has shipped. */
export const migrations: Migration[] = [
  { name: "001_add_leader_assignment", ...m001 },
  { name: "002_add_sos_emergency_fields", ...m002 },
  { name: "003_add_attendance_immutability_trigger", ...m003 },
  { name: "004_core_workflow", ...m004 },
];
