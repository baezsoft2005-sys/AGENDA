import express from "express";
import {
  loginPage,
  loginPost,
  registerPage,
  registerPost
} from "../controllers/auth.controller.js";
import { authMiddleware } from "../middlewares/auth.js";

const router = express.Router();

router.get("/login", loginPage);
router.post("/login", loginPost);

router.get("/register", authMiddleware, registerPage);
router.post("/register", authMiddleware, registerPost);

export default router;
