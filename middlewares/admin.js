export const adminOnly = (req, res, next) => {
  if (req.user.rol !== "ADMIN") {
    return res.status(403).json({ message: "Solo ADMIN puede registrar usuarios" });
  }
  next();
};
