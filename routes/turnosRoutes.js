import express from "express";
import * as turnosController from "../controllers/turnosController.js";

const router = express.Router();

router.get("/", turnosController.index);
router.get("/create", turnosController.createForm);
router.post("/", turnosController.store);
router.get("/:id", turnosController.show);
router.post("/:id/estado", turnosController.changeEstado);
export default router;
