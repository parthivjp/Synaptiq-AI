import * as feedbackService from "./service.js";

export async function rateMessage(req, res) {
  const feedback = await feedbackService.rateMessage(req.user.id, req.validated.body);
  res.status(200).json({ feedback });
}
