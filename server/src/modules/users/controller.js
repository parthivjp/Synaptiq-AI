import * as usersService from "./service.js";

export async function getProfile(req, res) {
  const user = await usersService.getProfile(req.user.id);
  if (!user) {
    return res.status(404).json({
      error: { code: "USER_NOT_FOUND", message: "Account was not found." },
    });
  }
  res.json({ user });
}

export async function updatePreferences(req, res) {
  const user = await usersService.updatePreferences(req.user.id, req.validated.body);
  if (!user) {
    return res.status(404).json({
      error: { code: "USER_NOT_FOUND", message: "Account was not found." },
    });
  }
  res.json({ user });
}
