import * as authService from "./service.js";

function sendSession(res, result, status = 200) {
  res.cookie(result.refreshCookie.name, result.refreshCookie.value, result.refreshCookie.options);
  res.status(status).json({ accessToken: result.accessToken, user: result.user });
}

export async function signup(req, res, next) {
  try {
    const result = await authService.signup(req.validated.body);
    sendSession(res, result, 201);
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({
        error: { code: "EMAIL_IN_USE", message: "An account with this email already exists." },
      });
    }
    next(error);
  }
}

export async function login(req, res, next) {
  try {
    sendSession(res, await authService.login(req.validated.body));
  } catch (error) {
    next(error);
  }
}

export async function refresh(req, res, next) {
  try {
    const token = req.cookies.refreshToken;
    if (!token) {
      return res.status(401).json({
        error: { code: "INVALID_REFRESH_TOKEN", message: "Refresh token is required." },
      });
    }
    sendSession(res, await authService.rotateRefreshToken(token));
  } catch (error) {
    if (error.status === 401) {
      res.clearCookie("refreshToken", authService.authCookies.clearSessionCookie().options);
    }
    next(error);
  }
}

export async function logout(req, res, next) {
  try {
    if (req.cookies.refreshToken) await authService.revokeRefreshToken(req.cookies.refreshToken);
    res.clearCookie("refreshToken", authService.authCookies.clearSessionCookie().options);
    res.status(204).end();
  } catch (error) {
    next(error);
  }
}

export async function currentUser(req, res, next) {
  try {
    const user = await authService.getUserById(req.user.id);
    if (!user) {
      return res.status(401).json({
        error: { code: "UNAUTHORIZED", message: "Account is no longer available." },
      });
    }
    res.json({
      user: {
        id: user._id.toString(),
        email: user.email,
        role: user.role,
        preferences: user.preferences,
      },
    });
  } catch (error) {
    next(error);
  }
}
