import { verifyToken } from "../utils/jwt.js";

export const authMiddleware = (req, res, next) => {
  const token = req.cookies.token; // si lo guardas en cookie
  if (!token) return res.redirect("/auth/login");

  const user = verifyToken(token);
  if (!user) return res.redirect("/auth/login");

  req.user = user; // ahora req.user tiene usuario_id, rol, username
  next();
};
