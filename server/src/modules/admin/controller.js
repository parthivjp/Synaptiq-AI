import { getAnalytics } from "./service.js";

export async function analytics(req, res, next) {
  try {
    res.json(await getAnalytics(req.validated.query.days));
  } catch (error) {
    next(error);
  }
}
