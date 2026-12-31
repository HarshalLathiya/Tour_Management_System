import type { Request } from "express";
import { AppError } from "../middleware/errorHandler";

const MAX_ID = 2147483647;

const parseId = (value: unknown, label: string): number => {
  const id = Number(value);
  if (!Number.isInteger(id) || id < 1 || id > MAX_ID) throw new AppError(400, `Invalid ${label}`);
  return id;
};

export const idParam = (req: Request, name = "id"): number => parseId(req.params[name], name);

export const idQuery = (req: Request, name: string): number | undefined =>
  req.query[name] === undefined ? undefined : parseId(req.query[name], name);

export const textQuery = (req: Request, name: string): string | undefined => {
  const value = req.query[name];
  return typeof value === "string" && value !== "" ? value : undefined;
};

/** Clients may be up to a day ahead of or behind UTC. */
export const isPlausibleToday = (date: string): boolean =>
  Math.abs(Date.parse(date) - Date.now()) < 36 * 60 * 60 * 1000;
