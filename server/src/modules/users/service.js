import { User } from "../auth/model.js";

function toProfile(user) {
  return {
    id: user._id.toString(),
    email: user.email,
    role: user.role,
    preferences: user.preferences,
  };
}

export async function getProfile(userId) {
  const user = await User.findById(userId).lean();
  if (!user) return null;
  return toProfile(user);
}

export async function updatePreferences(userId, updates) {
  const user = await User.findById(userId);
  if (!user) return null;
  Object.assign(user.preferences, updates);
  await user.save();
  return toProfile(user);
}
