import type { CookieOptions, Request, Response } from "express";
import { env } from "../../config/env.js";
import { ACCESS_COOKIE } from "../../middleware/auth.middleware.js";
import { AppError } from "../../utils/AppError.js";
import { readCookie } from "../../utils/cookies.js";
import { ACCESS_TOKEN_MINUTES } from "../../utils/jwt.js";
import type { LoginInput, RegisterInput } from "./auth.schema.js";
import * as authService from "./auth.service.js";

const REFRESH_COOKIE = "refresh_token";

// httpOnly: page JavaScript cannot read the cookie.
// secure: sent only over HTTPS (relaxed locally, where there is no HTTPS).
// sameSite strict: never sent with requests started by other websites (CSRF).
const baseCookie: CookieOptions = {
  httpOnly: true,
  secure: env.NODE_ENV === "production",
  sameSite: "strict",
};

const accessCookie: CookieOptions = {
  ...baseCookie,
  path: "/",
  maxAge: ACCESS_TOKEN_MINUTES * 60 * 1000,
};

// Only requests under /api/auth receive this cookie. Refresh and logout use it.
const refreshCookie: CookieOptions = {
  ...baseCookie,
  path: "/api/auth",
  maxAge: authService.REFRESH_TOKEN_DAYS * 24 * 60 * 60 * 1000,
};

export async function register(req: Request, res: Response) {
  const { owner, accessToken, refreshToken } = await authService.register(
    req.body as RegisterInput,
  );
  setAuthCookies(res, accessToken, refreshToken);
  res.status(201).json({ owner });
}

export async function login(req: Request, res: Response) {
  const { owner, accessToken, refreshToken } = await authService.login(req.body as LoginInput);
  setAuthCookies(res, accessToken, refreshToken);
  res.json({ owner });
}

export async function refresh(req: Request, res: Response) {
  const token = readCookie(req, REFRESH_COOKIE);
  if (!token) {
    throw new AppError(401, "Session expired, please log in again");
  }

  const { accessToken, refreshToken } = await authService.refresh(token);
  setAuthCookies(res, accessToken, refreshToken);
  res.status(204).end();
}

export async function logout(req: Request, res: Response) {
  const token = readCookie(req, REFRESH_COOKIE);
  if (token) {
    await authService.logout(token);
  }

  // clearCookie needs the same path the cookie was set with.
  res.clearCookie(ACCESS_COOKIE, { ...baseCookie, path: accessCookie.path });
  res.clearCookie(REFRESH_COOKIE, { ...baseCookie, path: refreshCookie.path });
  res.status(204).end();
}

export async function me(req: Request, res: Response) {
  // requireAuth runs first, so ownerId is always set here.
  const owner = await authService.getOwner(req.ownerId as string);
  res.json({ owner });
}

function setAuthCookies(res: Response, accessToken: string, refreshToken: string) {
  res.cookie(ACCESS_COOKIE, accessToken, accessCookie);
  res.cookie(REFRESH_COOKIE, refreshToken, refreshCookie);
}
