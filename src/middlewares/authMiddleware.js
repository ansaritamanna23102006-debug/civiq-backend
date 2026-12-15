import User from "../models/User.js";
import { ApiError } from "../utils/apiResponse.js";
import { isTokenRevoked, verifyAccessToken } from "../utils/tokenUtils.js";

export default async function authMiddleware(req, _res, next) {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      throw new ApiError(401, "Authentication token is required");
    }

    const token = authHeader.slice(7).trim();
    if (!token) {
      throw new ApiError(401, "Authentication token is required");
    }

    let decoded;
    try {
      decoded = verifyAccessToken(token);
    } catch (err) {
      if (err.name === "TokenExpiredError") {
        throw new ApiError(401, "Authentication token has expired");
      }
      throw new ApiError(401, "Invalid authentication token");
    }

    if (!decoded?.sub) {
      throw new ApiError(401, "Invalid authentication token");
    }

    if (await isTokenRevoked(decoded.jti)) {
      throw new ApiError(401, "Authentication token has been revoked");
    }

    const user = await User.findById(decoded.sub);
    if (!user) {
      throw new ApiError(401, "Invalid authentication token");
    }

    if (!user.isActive) {
      throw new ApiError(403, "Account is inactive");
    }

    if (user.passwordChangedAt) {
      const changedAtMs = user.passwordChangedAt.getTime();
      const issuedBeforeChange =
        typeof decoded.issuedAtMs === "number"
          ? decoded.issuedAtMs < changedAtMs
          : typeof decoded.iat === "number" && decoded.iat < Math.floor(changedAtMs / 1000);

      if (issuedBeforeChange) {
        throw new ApiError(401, "Session expired after password change");
      }
    }

    req.user = user.toSafeProfile();
    req.auth = {
      jti: decoded.jti,
      exp: decoded.exp,
      iat: decoded.iat,
    };

    return next();
  } catch (err) {
    return next(err);
  }
}
