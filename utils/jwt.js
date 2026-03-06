import jwt from "jsonwebtoken";

const JWT_SECRET = process.env.JWT_SECRET || "supersecret";

export const generateToken = (user) => {
  return jwt.sign(
    {
      usuario_id: user.usuario_id,
      username: user.username,
      rol: user.rol,
      empresa_id: user.empresa_id,
      profesional_id: user.profesional_id
    },
    JWT_SECRET,
    { expiresIn: "8h" }
  );
};


export const verifyToken = (token) => {
  return jwt.verify(token, JWT_SECRET);
};
